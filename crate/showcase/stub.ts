/**
 * Just enough of `Spicetify` for Diaton's real modules to run in a plain page. Imported before
 * anything from `src/`, so it is in place when those modules first read it.
 */
import { PLAYLIST, TRACKS, uriOf } from './demo.ts';

const storage = new Map<string, string>();

const contents = TRACKS.map((track) => ({
  uri: uriOf(track),
  name: track.title,
  artists: [{ name: track.artist }],
  album: { name: track.album },
}));

(globalThis as any).Spicetify = {
  LocalStorage: {
    get: (key: string) => storage.get(key) ?? null,
    set: (key: string, value: string) => storage.set(key, value),
    remove: (key: string) => storage.delete(key),
  },
  Platform: {
    History: { location: { pathname: `/playlist/${PLAYLIST.id}` }, listen: () => () => {} },
    PlaylistAPI: {
      getContents: async () => ({ items: contents, totalLength: contents.length }),
    },
    // Enough of a library for the set builder's "Suggest from" list to offer more than this page.
    LibraryAPI: {
      getTracks: async () => ({ items: contents, totalLength: contents.length }),
    },
    RootlistAPI: {
      getContents: async () => ({
        items: [
          { uri: `spotify:playlist:${PLAYLIST.id}`, name: PLAYLIST.title },
          { uri: 'spotify:playlist:warmup', name: 'Warm-up crate' },
        ],
      }),
    },
    PlayerAPI: {},
  },
  Player: {
    data: { item: { uri: uriOf(TRACKS[0]) } },
    addEventListener: () => {},
    removeEventListener: () => {},
  },
  Queue: { nextTracks: [{ contextTrack: { uri: uriOf(TRACKS[1]) } }] },
  showNotification: () => {},
  // A plain stand-in for the client's modal, so the settings dialog can be rendered.
  PopupModal: {
    display: ({ title, content }: { title: string; content: HTMLElement }) => {
      document.querySelector('.sc-modal')?.remove();
      const modal = document.createElement('div');
      modal.className = 'sc-modal';
      const card = document.createElement('div');
      card.className = 'sc-modal__card';
      const heading = document.createElement('h2');
      heading.className = 'sc-modal__title';
      heading.textContent = title;
      card.append(heading, content);
      modal.appendChild(card);
      document.body.appendChild(modal);
    },
    hide: () => document.querySelector('.sc-modal')?.remove(),
  },
};

// The showcase never talks to Spotify: every track it shows is already in the cache. A scene can
// set `showcaseHelper` to stand in for the download helper's answers.
(globalThis as any).showcaseHelper = null;
globalThis.fetch = async (input: any) => {
  const helper = (globalThis as any).showcaseHelper;
  const url = String(input);
  if (helper && url.startsWith('http://127.0.0.1:8787/')) {
    const body = url.endsWith('/health') ? helper.health : { jobs: helper.jobs ?? [], queue: 0 };
    return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
  }
  throw new Error('showcase is offline');
};
