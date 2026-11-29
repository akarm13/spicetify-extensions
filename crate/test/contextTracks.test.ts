import test from 'node:test';
import assert from 'node:assert/strict';

import { clearContextCache, loadContextTracks } from '../src/spotify/contextTracks.ts';
import {
  clearAllCache,
  getMemoryCacheSize,
  idb,
  MAX_MEMORY_ENTRIES,
  setMemoryCacheLimit,
  trackDb,
} from '../src/data/trackCache.ts';
import { hydrateCandidate, tracksLeftOut } from '../src/setbuilder/setlist.ts';
import { resetMetadataState } from '../src/spotify/metadata.ts';

function makeTrackItems(start, count) {
  return Array.from({ length: count }, (_, idx) => {
    const n = start + idx;
    return {
      uri: `spotify:track:tr${n}`,
      name: `Track ${n}`,
      artists: [{ name: `Artist ${n}` }],
      album: { name: `Album ${n}` },
      duration: { milliseconds: 200_000 + n },
    };
  });
}

test('loadContextTracks paginates PlaylistAPI beyond 50 tracks and clearAllCache invalidates it', async (t) => {
  const prevSpicetify = globalThis.Spicetify;
  const prevIdb = globalThis.indexedDB;
  t.after(async () => {
    clearContextCache();
    resetMetadataState();
    await clearAllCache();
    idb.reset();
    globalThis.Spicetify = prevSpicetify;
    globalThis.indexedDB = prevIdb;
  });

  idb.reset();
  globalThis.indexedDB = undefined;
  clearContextCache();
  await clearAllCache();

  const total = 450;
  const allItems = makeTrackItems(0, total);
  // Pre-seed cache so metadata fetch is instant.
  for (let i = 0; i < total; i += 1) {
    trackDb[`tr${i}`] = { v: 3, source: 'audio-features', key: i % 12, mode: 1, tempo: 124 };
  }

  const pageCalls = [];
  globalThis.Spicetify = {
    Platform: {
      History: { location: { pathname: '/playlist/bigpl' } },
      PlaylistAPI: {
        getContents: async (_uri, { offset, limit }) => {
          pageCalls.push({ offset, limit });
          return {
            items: allItems.slice(offset, offset + limit),
            totalLength: total,
          };
        },
      },
    },
  };

  const tracks = await loadContextTracks();
  assert.equal(tracks.length, total);
  assert.equal(pageCalls.length, 3); // 0..200, 200..400, 400..450
  assert.equal(tracks[449].id, 'tr449');
  assert.equal(tracks[449].album, 'Album 449');

  // Second call hits context cache (no new PlaylistAPI calls).
  const cached = await loadContextTracks();
  assert.equal(cached.length, total);
  assert.equal(pageCalls.length, 3);

  // clearAllCache() must also clear context cache so stale list is not returned.
  await clearAllCache();
  for (let i = 0; i < total; i += 1) {
    trackDb[`tr${i}`] = { v: 3, source: 'audio-features', key: 1, mode: 0, tempo: 126 };
  }
  await loadContextTracks();
  assert.equal(pageCalls.length, 6);
});

test('loadContextTracks paginates LibraryAPI.getTracks and supports AbortSignal cancellation', async (t) => {
  const prevSpicetify = globalThis.Spicetify;
  const prevIdb = globalThis.indexedDB;
  t.after(async () => {
    clearContextCache();
    resetMetadataState();
    await clearAllCache();
    idb.reset();
    globalThis.Spicetify = prevSpicetify;
    globalThis.indexedDB = prevIdb;
  });

  idb.reset();
  globalThis.indexedDB = undefined;
  clearContextCache();
  await clearAllCache();

  const total = 260;
  const allItems = makeTrackItems(0, total);
  for (let i = 0; i < total; i += 1) {
    trackDb[`tr${i}`] = { v: 3, source: 'audio-features', key: 4, mode: 1, tempo: 128 };
  }

  let calls = 0;
  const controller = new AbortController();

  globalThis.Spicetify = {
    Platform: {
      History: { location: { pathname: '/collection/tracks' } },
      LibraryAPI: {
        getTracks: async ({ offset, limit }) => {
          calls += 1;
          if (calls === 2) controller.abort();
          return {
            items: allItems.slice(offset, offset + limit),
            totalLength: total,
          };
        },
      },
    },
  };

  // Aborted mid-pagination throws AbortError and does not poison cache.
  await assert.rejects(
    () => loadContextTracks({ signal: controller.signal }),
    (err) => err?.name === 'AbortError',
  );

  // Subsequent non-aborted load succeeds with all 260 Liked Songs.
  calls = 0;
  globalThis.Spicetify.Platform.LibraryAPI.getTracks = async ({ offset, limit }) => {
    calls += 1;
    return {
      items: allItems.slice(offset, offset + limit),
      totalLength: total,
    };
  };

  const tracks = await loadContextTracks();
  assert.equal(tracks.length, 260);
  assert.equal(calls, 2);
});

test('a list longer than the memory cache keeps every track, and unanalysed ones are reported', async (t) => {
  const prevSpicetify = globalThis.Spicetify;
  const prevIdb = globalThis.indexedDB;
  const prevFetch = globalThis.fetch;
  t.after(async () => {
    setMemoryCacheLimit(MAX_MEMORY_ENTRIES);
    clearContextCache();
    resetMetadataState();
    await clearAllCache();
    idb.reset();
    globalThis.Spicetify = prevSpicetify;
    globalThis.indexedDB = prevIdb;
    globalThis.fetch = prevFetch;
  });

  idb.reset();
  globalThis.indexedDB = undefined;
  clearContextCache();
  resetMetadataState();
  await clearAllCache();
  setMemoryCacheLimit(150);

  const total = 400;
  const allItems = makeTrackItems(0, total);
  // tr7 and tr300 have no analysis anywhere.
  const unanalysed = new Set(['tr7', 'tr300']);

  globalThis.Spicetify = {
    Platform: {
      History: { location: { pathname: '/playlist/huge' } },
      AuthorizationAPI: { getState: () => ({ token: { accessToken: 'test-token' } }) },
      PlaylistAPI: {
        getContents: async (_uri, { offset, limit }) => ({
          items: allItems.slice(offset, offset + limit),
          totalLength: total,
        }),
      },
    },
  };
  globalThis.fetch = async (url) => {
    if (url.includes('/audio-features')) {
      const ids = new URL(url).searchParams.get('ids').split(',');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          audio_features: ids.map((id) =>
            unanalysed.has(id) ? null : { id, key: 5, mode: 1, tempo: 124 },
          ),
        }),
      };
    }
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(0).buffer };
  };

  const tracks = await loadContextTracks();
  assert.equal(tracks.length, total, 'every track comes back, analysed or not');
  assert.ok(getMemoryCacheSize() <= 150, 'the memory cache really did evict');

  // The first tracks left the memory cache long ago, and still carry their record.
  assert.equal(trackDb.tr0, undefined);
  assert.equal(tracks[0].info.tempo, 124);

  const candidates = tracks.map(hydrateCandidate).filter(Boolean);
  assert.equal(candidates.length, total - 2);
  assert.deepEqual(
    tracksLeftOut(tracks, candidates).map((track) => track.id),
    ['tr7', 'tr300'],
  );
});

function playlistEnv(t, getContents) {
  const prevSpicetify = globalThis.Spicetify;
  const prevIdb = globalThis.indexedDB;
  t.after(async () => {
    clearContextCache();
    resetMetadataState();
    await clearAllCache();
    idb.reset();
    globalThis.Spicetify = prevSpicetify;
    globalThis.indexedDB = prevIdb;
  });

  idb.reset();
  globalThis.indexedDB = undefined;
  clearContextCache();
  globalThis.Spicetify = {
    Platform: {
      History: { location: { pathname: '/playlist/guardpl' } },
      PlaylistAPI: { getContents },
    },
  };
}

test('a playlist whose track at a page boundary repeats its first track is not cut short', async (t) => {
  const total = 450;
  const allItems = makeTrackItems(0, total);
  // The opener is in the playlist twice, and its second place is exactly where page two starts.
  allItems[200] = { ...allItems[0] };

  playlistEnv(t, async (_uri, { offset, limit }) => ({
    items: allItems.slice(offset, offset + limit),
    totalLength: total,
  }));
  await clearAllCache();
  for (let i = 0; i < total; i += 1) {
    trackDb[`tr${i}`] = { v: 3, source: 'audio-features', key: i % 12, mode: 1, tempo: 124 };
  }

  // The repeat itself is dropped as a duplicate; everything after it used to be lost with it.
  const tracks = await loadContextTracks();
  assert.equal(tracks.length, total - 1);
  assert.equal(tracks[200].id, 'tr201');
  assert.equal(tracks.at(-1).id, 'tr449');
});

test('an API that ignores offset and returns the first page again still stops', async (t) => {
  const firstPage = makeTrackItems(0, 200);
  let calls = 0;
  playlistEnv(t, async () => {
    calls += 1;
    return { items: firstPage, totalLength: 450 };
  });
  await clearAllCache();
  for (let i = 0; i < 200; i += 1) {
    trackDb[`tr${i}`] = { v: 3, source: 'audio-features', key: i % 12, mode: 1, tempo: 124 };
  }

  const tracks = await loadContextTracks();
  assert.equal(tracks.length, 200);
  assert.equal(calls, 2);
});
