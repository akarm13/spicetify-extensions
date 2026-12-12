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

const SCRIPT_SOURCE: 'local' | 'remote' =
  typeof document !== 'undefined' &&
  /^https?:\/\//i.test(String((document.currentScript as HTMLScriptElement | null)?.src || ''))
    ? 'remote'
    : 'local';

/**
 * Skip startup if a newer version of Diaton is already active, or if a remote Marketplace copy
 * matches an already-running local install (preventing a redundant dispose/remount flash).
 */
export function shouldSkipStartup(
  incomingVersion: string,
  activeVersion?: string,
  {
    incomingSource = 'local',
    activeSource = 'local',
  }: { incomingSource?: 'local' | 'remote'; activeSource?: 'local' | 'remote' } = {},
): boolean {
  if (!activeVersion) return false;
  const cmp = compareVersions(incomingVersion, activeVersion);
  if (cmp < 0) return true;
  if (cmp === 0 && activeSource === 'local' && incomingSource === 'remote') return true;
  return false;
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
  if (
    shouldSkipStartup(VERSION, window.__crateVersion, {
      incomingSource: SCRIPT_SOURCE,
      activeSource: window.__crateSource,
    })
  ) {
    return;
  }

  // Clean up any prior instance on hot-reload so observers and listeners never stack.
  if (typeof window.__crateDispose === 'function') {
    try {
      window.__crateDispose();
    } catch {}
  }
  window.__crateVersion = VERSION;
  window.__crateSource = SCRIPT_SOURCE;

  const disposers = [];
  const registerDispose = (fn) => {
    if (typeof fn === 'function') disposers.push(fn);
  };

  loadConfig();
  initStyles();
  registerDispose(tryOptional('key filter', () => initKeyFilter()));
  registerDispose(tryOptional('key popover', () => initKeyPopover()));

  // Navigation aborts stale queue fetches, clears context cache, and resets manual key filters.
  // Keep stylesheet rule lookup cache warm across routes; only clear per-container group layouts.
  const unlistenHistory = Spicetify.Platform.History.listen(() => {
    cancelTrackInfoQueue();
    clearContextCache();
    clearFilter({ keepMatchNowPlaying: true });
    GridCoordinator.clearGroupCache();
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
  const watchedRoots = new WeakSet<Element>();

  const isCrateNode = (node: Node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    const elNode = node as Element;
    return (
      elNode.classList.contains('crateCell') ||
      elNode.classList.contains('crateHeaderCol') ||
      elNode.classList.contains('crate-info') ||
      elNode.classList.contains('crate-header-grip') ||
      elNode.classList.contains('crate-chip') ||
      elNode.classList.contains('crate-top') ||
      elNode.classList.contains('crate-meta')
    );
  };

  const isOnlyCrateMutation = (records: MutationRecord[]) => {
    for (let i = 0; i < records.length; i += 1) {
      const rec = records[i];
      if (rec.target instanceof Element && rec.target.closest('.crateCell, .crateHeaderCol')) {
        continue;
      }
      let sawElement = false;
      for (let j = 0; j < rec.addedNodes.length; j += 1) {
        const n = rec.addedNodes[j];
        if (n.nodeType !== Node.ELEMENT_NODE) continue;
        sawElement = true;
        if (!isCrateNode(n)) return false;
      }
      for (let j = 0; j < rec.removedNodes.length; j += 1) {
        const n = rec.removedNodes[j];
        if (n.nodeType !== Node.ELEMENT_NODE) continue;
        sawElement = true;
        if (!isCrateNode(n)) return false;
      }
      if (!sawElement) return false;
    }
    return true;
  };

  function createTracklistWatcher(render) {
    const updates = new WeakMap();
    return (tracklist, refresh) => {
      let update = updates.get(tracklist);
      if (!update) {
        let pending = false;
        const flush = () => {
          pending = false;
          if (!tracklist.isConnected) return;
          render(tracklist, rowObserver);
        };
        update = () => {
          if (pending) return;
          pending = true;
          queueMicrotask(flush);
        };
        const obs = new MutationObserver((records) => {
          if (isOnlyCrateMutation(records)) return;
          update();
        });
        obs.observe(tracklist, { childList: true, subtree: true });
        watchedRoots.add(tracklist);
        listWatches.add({
          root: tracklist,
          stop: () => {
            obs.disconnect();
            watchedRoots.delete(tracklist);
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

  // The column is hidden in narrow windows (< 550 px); only re-run full tracklist setup when
  // crossing that threshold (GridCoordinator's ResizeObserver handles width refits otherwise).
  let wasNarrow = typeof window !== 'undefined' && window.innerWidth < 550;
  const onResize = debounce(() => {
    const narrowNow = typeof window !== 'undefined' && window.innerWidth < 550;
    if (narrowNow !== wasNarrow) {
      wasNarrow = narrowNow;
      main(true);
    }
  }, 150);
  window.addEventListener('resize', onResize);
  registerDispose(() => window.removeEventListener('resize', onResize));

  main();

  // Existing lists observe their own rows. Only structural changes outside watched tracklists
  // and Diaton's own overlays can introduce a new list or widget.
  const isInsideWatchedRoot = (node: Node) => {
    let cursor: Node | null = node;
    while (cursor && cursor !== document.body) {
      if (cursor instanceof Element && watchedRoots.has(cursor)) return true;
      cursor = cursor.parentNode;
    }
    return false;
  };
  const hasNonCrateElement = (list: NodeList) => {
    for (let i = 0; i < list.length; i += 1) {
      const node = list[i];
      if (node.nodeType === Node.ELEMENT_NODE && !isCrateNode(node)) return true;
    }
    return false;
  };
  const bodyObserver = new MutationObserver((records) => {
    for (let i = 0; i < records.length; i += 1) {
      const { target, addedNodes, removedNodes } = records[i];
      if (addedNodes.length === 0 && removedNodes.length === 0) continue;
      if (
        target instanceof Element &&
        target.closest('.crate-drawer, .crate-popover, .crate-dl-pill, .crate-np')
      ) {
        continue;
      }
      if (isInsideWatchedRoot(target)) continue;
      if (hasNonCrateElement(addedNodes) || hasNonCrateElement(removedNodes)) {
        discover();
        return;
      }
    }
  });
  bodyObserver.observe(document.body, { childList: true, subtree: true });
  registerDispose(() => bodyObserver.disconnect());

  window.__crateDispose = () => {
    delete window.__crateVersion;
    delete window.__crateSource;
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
