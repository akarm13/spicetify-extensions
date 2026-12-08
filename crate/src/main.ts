import { debounce } from './utils/dom.ts';
import { initStyles } from './ui/styles.ts';
import { disposeKeyPopover, initKeyPopover } from './ui/popover.ts';
import { CONFIG, loadConfig } from './config.ts';
import { openSettings } from './ui/settings.ts';
import { initTrackDb } from './data/trackCache.ts';
import { initProductState } from './spotify/client.ts';
import { cancelTrackInfoQueue, queueTrackInfo, setAddInfoToTrack } from './spotify/queue.ts';
import {
  addInfoToTrack,
  updateTracklist,
  updateRecommendations,
  setQueueTrackInfo,
  findTracklistRoots,
  resetColumnState,
} from './tracklist/column.ts';
import { GridCoordinator } from './tracklist/grid.ts';
import {
  updateNowPlayingWidget,
  initNowPlayingListener,
  mountNowPlaying,
  unmountNowPlaying,
  findNowPlayingWidget,
} from './player/nowPlaying.ts';
import { registerDownloadMenu } from './download/menu.ts';
import { disposeDownloadProgress } from './download/progress.ts';
import { clearFilter, initKeyFilter } from './tracklist/filter.ts';
import { registerSetBuilderMenu } from './setbuilder/builder.ts';
import { registerSetlistMenu } from './setbuilder/setlist.ts';
import { clearContextCache } from './spotify/contextTracks.ts';
import { compareVersions } from './spotify/bridge.ts';
import { MENU_ICON } from './ui/icon.ts';
import { VERSION } from './version.ts';

/**
 * Everything startup dereferences. Spicetify fills its globals in one at a time, so `Platform`
 * existing does not mean `Platform.History` or `Menu` do yet.
 */
export function startupApisReady(spicetify: any = (globalThis as any).Spicetify) {
  return Boolean(
    spicetify?.showNotification &&
    spicetify?.Platform?.History?.listen &&
    spicetify?.Menu?.Item &&
    spicetify?.ContextMenu?.Item,
  );
}

/** Run one optional piece of startup; a failure is logged and the rest carries on without it. */
export function tryOptional(label, fn) {
  try {
    return fn();
  } catch (error) {
    console.error(`Diaton: ${label} failed to start:`, error);
    return undefined;
  }
}

/** Skip startup if a newer version of Diaton is already active in this window. */
export function shouldSkipStartup(incomingVersion: string, activeVersion?: string): boolean {
  return Boolean(activeVersion && compareVersions(incomingVersion, activeVersion) < 0);
}

export default async function crate() {
  while (!startupApisReady()) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  // Without this a throw is an unhandled rejection: nothing appears and nothing says why.
  try {
    await start();
  } catch (error) {
    console.error('Diaton: failed to start:', error);
    try {
      Spicetify?.showNotification?.('Diaton failed to start. See the console for details.', true);
    } catch {}
  }
}

async function start() {
  if (shouldSkipStartup(VERSION, window.__crateVersion)) {
    return;
  }

  // Clean up any prior instance on hot-reload so observers and listeners never stack.
  if (typeof window.__crateDispose === 'function') {
    try {
      window.__crateDispose();
    } catch {}
  }
  window.__crateVersion = VERSION;

  const disposers = [];
  const registerDispose = (fn) => {
    if (typeof fn === 'function') disposers.push(fn);
  };

  loadConfig();
  initStyles();
  registerDispose(tryOptional('key filter', () => initKeyFilter()));
  registerDispose(tryOptional('key popover', () => initKeyPopover()));

  // Navigation aborts stale queue fetches, clears context cache, and resets manual key filters.
  const unlistenHistory = Spicetify.Platform.History.listen(() => {
    cancelTrackInfoQueue();
    clearContextCache();
    clearFilter({ keepMatchNowPlaying: true });
    GridCoordinator.clearSpecCache();
  });
  registerDispose(unlistenHistory);

  initTrackDb();
  await initProductState();

  // The menus and the Now Playing widget are extras: none of them may stop the column from loading.
  tryOptional('settings menu', () => {
    const settingsMenu = new Spicetify.Menu.Item('Diaton settings', false, openSettings, MENU_ICON);
    settingsMenu.register();
    registerDispose(() => settingsMenu.deregister?.());
  });
  registerDispose(tryOptional('download menu', () => registerDownloadMenu()));
  registerDispose(tryOptional('set builder menu', () => registerSetBuilderMenu()));
  registerDispose(tryOptional('setlist menu', () => registerSetlistMenu()));

  setQueueTrackInfo(queueTrackInfo);
  setAddInfoToTrack(addInfoToTrack);
  registerDispose(tryOptional('Now Playing listener', () => initNowPlayingListener()));

  const rowObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const row = entry.target;
        const recommended = row.closest('[data-testid="recommended-track"]') !== null;
        addInfoToTrack(row, recommended);
        rowObserver.unobserve(row);
      }
    },
    { rootMargin: '200px' },
  );
  registerDispose(() => rowObserver.disconnect());

  // One entry per watched list. Each holds its root, so entries for lists that have left the page
  // are dropped in `main`, or every playlist visited would stay in memory with its rows.
  const listWatches = new Set<{ root: Element; stop: () => void }>();

  function createTracklistWatcher(render) {
    const updates = new WeakMap();
    return (tracklist, refresh) => {
      let update = updates.get(tracklist);
      if (!update) {
        update = debounce(() => render(tracklist, rowObserver), 50);
        const obs = new MutationObserver(update);
        obs.observe(tracklist, { childList: true, subtree: true });
        listWatches.add({
          root: tracklist,
          stop: () => {
            obs.disconnect();
            // Forgotten too, so a root that is attached again gets a fresh observer.
            updates.delete(tracklist);
          },
        });
        updates.set(tracklist, update);
      } else if (!refresh) {
        return;
      }
      update();
    };
  }

  const watchTracklist = createTracklistWatcher(updateTracklist);
  const watchRecommendations = createTracklistWatcher(updateRecommendations);

  function main(refresh: any = false) {
    for (const watch of listWatches) {
      if (watch.root.isConnected) continue;
      watch.stop();
      listWatches.delete(watch);
    }

    findTracklistRoots().forEach((tracklist) => watchTracklist(tracklist, refresh));

    document
      .querySelectorAll('[data-testid="recommended-track"]')
      .forEach((container) => watchRecommendations(container, refresh));

    const nowPlayingWidget = findNowPlayingWidget();
    if (!CONFIG.nowPlaying) {
      unmountNowPlaying();
    } else if (nowPlayingWidget && (!nowPlayingWidget.querySelector('.crate-np') || refresh)) {
      if (mountNowPlaying(nowPlayingWidget)) updateNowPlayingWidget();
    }
  }

  const discover = debounce(() => main(), 10);

  // Settings apply immediately without clobbering mixing-mode 96px or docked widths.
  const onConfigChanged = () => {
    main(true);
    updateNowPlayingWidget();
  };
  document.addEventListener('crate-config-changed', onConfigChanged);
  registerDispose(() => document.removeEventListener('crate-config-changed', onConfigChanged));

  // The column is hidden in narrow windows, so re-evaluate on resize.
  const onResize = debounce(() => main(true), 150);
  window.addEventListener('resize', onResize);
  registerDispose(() => window.removeEventListener('resize', onResize));

  main();

  // Existing lists observe their own rows. Only structural changes can introduce a new list or widget.
  const bodyObserver = new MutationObserver((records) => {
    const structural = records.some(({ addedNodes, removedNodes }: any) =>
      [...addedNodes, ...removedNodes].some((node) => node.nodeType === Node.ELEMENT_NODE),
    );
    if (structural) discover();
  });
  bodyObserver.observe(document.body, { childList: true, subtree: true });
  registerDispose(() => bodyObserver.disconnect());

  window.__crateDispose = () => {
    delete window.__crateVersion;
    cancelTrackInfoQueue();
    disposeDownloadProgress();
    disposeKeyPopover();
    unmountNowPlaying();
    resetColumnState();
    listWatches.forEach((watch) => watch.stop());
    listWatches.clear();
    GridCoordinator.cleanup();
    while (disposers.length > 0) {
      const fn = disposers.pop();
      try {
        fn();
      } catch {}
    }
  };
}
