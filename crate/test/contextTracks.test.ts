import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clearContextCache,
  LIKED_SONGS_URI,
  listTrackSources,
  loadContextTracks,
  loadSourceTracks,
  SOURCE_TRACK_CAP,
} from '../src/spotify/contextTracks.ts';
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

// --- sources other than the page ----------------------------------------------

/** A client with the given Platform APIs, every track already analysed unless `seed` is false. */
async function sourceEnv(t, platform, { seed = 0 } = {}) {
  const prevSpicetify = globalThis.Spicetify;
  const prevIdb = globalThis.indexedDB;
  const prevFetch = globalThis.fetch;
  t.after(async () => {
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
  for (let i = 0; i < seed; i += 1) {
    trackDb[`tr${i}`] = { v: 3, source: 'audio-features', key: i % 12, mode: 1, tempo: 124.5 };
  }
  globalThis.Spicetify = {
    Platform: {
      History: { location: { pathname: '/playlist/elsewhere' } },
      AuthorizationAPI: { getState: () => ({ token: { accessToken: 'test-token' } }) },
      ...platform,
    },
  };
  // Whatever the cache lacks is "fetched": every track analysed, each batch counted.
  const network = { batches: 0 };
  globalThis.fetch = async (url) => {
    if (String(url).includes('/audio-features')) {
      network.batches += 1;
      const ids = new URL(url).searchParams.get('ids').split(',');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          audio_features: ids.map((id) => ({ id, key: 5, mode: 1, tempo: 124 })),
        }),
      };
    }
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(0).buffer };
  };
  return network;
}

test('loadSourceTracks pages through a playlist by URI, caches it per source, and leaves the page cache alone', async (t) => {
  const total = 450;
  const items = makeTrackItems(0, total);
  items[300] = { ...items[10] }; // the same track twice
  const calls = [];
  await sourceEnv(
    t,
    {
      PlaylistAPI: {
        getContents: async (uri, { offset, limit }) => {
          calls.push({ uri, offset, limit });
          return { items: items.slice(offset, offset + limit), totalLength: total };
        },
      },
    },
    { seed: total },
  );

  const progress = [];
  const tracks = await loadSourceTracks('spotify:playlist:other', {
    onProgress: (p) => progress.push(p),
  });
  assert.deepEqual(
    calls.map((call) => [call.uri, call.offset]),
    [
      ['spotify:playlist:other', 0],
      ['spotify:playlist:other', 200],
      ['spotify:playlist:other', 400],
    ],
  );
  assert.equal(tracks.length, total - 1, 'the repeat is dropped');
  assert.equal(tracks[0].info.tempo, 124.5, 'each track carries its record');
  assert.equal(tracks.total, total);
  assert.equal(tracks.capped, false);
  assert.deepEqual(Object.keys(tracks).length, tracks.length, 'the flags are not enumerable');
  assert.deepEqual(progress.at(-1), { done: 0, total: 0 });

  // The same source again is served from its own cache; another source is fetched.
  assert.equal(await loadSourceTracks('spotify:playlist:other'), tracks);
  assert.equal(calls.length, 3);
  await loadSourceTracks('spotify:playlist:second');
  assert.equal(calls.length, 6);
  assert.equal(await loadSourceTracks('spotify:playlist:other'), tracks);

  // The page's own list is a different cache entry, and clearing drops both.
  const page = await loadContextTracks();
  assert.equal(calls.at(-1).uri, 'spotify:playlist:elsewhere');
  assert.notEqual(page, tracks);
  clearContextCache();
  await loadSourceTracks('spotify:playlist:other');
  assert.equal(calls.at(-1).uri, 'spotify:playlist:other');
});

test('loadSourceTracks caps a big source at the most recent tracks and says so', async (t) => {
  assert.equal(SOURCE_TRACK_CAP, 2000);
  const total = 5300;
  const items = makeTrackItems(0, total);
  const likedOffsets = [];
  const playlistOffsets = [];
  await sourceEnv(t, {
    // Liked Songs comes newest first, so its most recent are its first.
    LibraryAPI: {
      getTracks: async ({ offset, limit }) => {
        likedOffsets.push(offset);
        return { items: items.slice(offset, offset + limit), totalLength: total };
      },
    },
    // A playlist comes oldest first, so its most recent are its last.
    PlaylistAPI: {
      getContents: async (_uri, { offset, limit }) => {
        playlistOffsets.push(offset);
        return { items: items.slice(offset, offset + limit), totalLength: total };
      },
    },
  });
  const liked = await loadSourceTracks(LIKED_SONGS_URI, { cap: 500 });
  assert.equal(liked.length, 500);
  assert.equal(liked[0].id, 'tr0');
  assert.equal(liked.at(-1).id, 'tr499');
  assert.equal(liked.total, total);
  assert.equal(liked.capped, true);
  assert.deepEqual(likedOffsets, [0, 200, 400], 'it stops asking once the cap is reached');

  const playlist = await loadSourceTracks('spotify:playlist:huge', { cap: 500 });
  assert.equal(playlist.length, 500);
  assert.equal(playlist[0].id, 'tr4800', 'the last 500, in playlist order');
  assert.equal(playlist.at(-1).id, 'tr5299');
  assert.equal(playlist.capped, true);
  assert.deepEqual(
    playlistOffsets,
    [0, 4800, 5000, 5200],
    'one page to learn the length, then the tail',
  );

  // Under the cap nothing is cut and nothing is claimed.
  const whole = await loadSourceTracks('spotify:playlist:huge2', { cap: 6000 });
  assert.equal(whole.length, total);
  assert.equal(whole.capped, false);
});

test('a playlist API that ignores offset still yields its first page when the tail is asked for', async (t) => {
  const firstPage = makeTrackItems(0, 200);
  let calls = 0;
  await sourceEnv(
    t,
    {
      PlaylistAPI: {
        getContents: async () => {
          calls += 1;
          return { items: firstPage, totalLength: 900 };
        },
      },
    },
    { seed: 200 },
  );
  const tracks = await loadSourceTracks('spotify:playlist:stubborn', { cap: 300 });
  assert.equal(tracks.length, 200);
  assert.equal(calls, 2);
  assert.equal(tracks.capped, true);
});

test('loadSourceTracks aborts while listing and while fetching key data, and caches neither', async (t) => {
  const total = 450;
  const items = makeTrackItems(0, total);
  let pages = 0;
  const controller = new AbortController();
  const network = await sourceEnv(t, {
    LibraryAPI: {
      getTracks: async ({ offset, limit }) => {
        pages += 1;
        if (pages === 2) controller.abort();
        return { items: items.slice(offset, offset + limit), totalLength: total };
      },
    },
  });
  // Aborted between two pages of the listing.
  await assert.rejects(
    () => loadSourceTracks(LIKED_SONGS_URI, { signal: controller.signal }),
    (err) => err?.name === 'AbortError',
  );
  assert.equal(pages, 2);
  assert.equal(network.batches, 0, 'no key data was asked for');

  // Aborted from the progress callback, part-way through the key data.
  const second = new AbortController();
  const seen = [];
  await assert.rejects(
    () =>
      loadSourceTracks(LIKED_SONGS_URI, {
        signal: second.signal,
        onProgress: (p) => {
          seen.push(p);
          if (p.done >= 100) second.abort();
        },
      }),
    (err) => err?.name === 'AbortError',
  );
  assert.deepEqual(seen[0], { done: 0, total });
  assert.ok(!seen.some((p) => p.done === total), 'it never reported finishing');

  // An already-aborted signal does nothing at all, and a clean run afterwards gets everything.
  const before = pages;
  await assert.rejects(
    () => loadSourceTracks(LIKED_SONGS_URI, { signal: second.signal }),
    (err) => err?.name === 'AbortError',
  );
  assert.equal(pages, before);
  const tracks = await loadSourceTracks(LIKED_SONGS_URI);
  assert.equal(tracks.length, total);
  assert.ok(tracks.every((track) => track.info?.tempo === 124));
});

test('a source the client cannot list throws a plain error, and listTrackSources never does', async (t) => {
  await sourceEnv(t, {});
  await assert.rejects(() => loadSourceTracks(LIKED_SONGS_URI), /cannot list that source/);
  await assert.rejects(() => loadSourceTracks('spotify:playlist:x'), /cannot list that source/);
  await assert.rejects(() => loadSourceTracks('spotify:album:x'), /cannot list that source/);
  assert.deepEqual(await listTrackSources(), { sources: [], liked: false, playlists: false });

  // No Spicetify at all (a test page, a broken client): still an answer, not a throw.
  globalThis.Spicetify = undefined;
  assert.deepEqual(await listTrackSources(), { sources: [], liked: false, playlists: false });

  // Liked Songs but a rootlist that throws: Liked Songs is offered, playlists are reported missing.
  const warn = console.warn;
  console.warn = () => {};
  t.after(() => {
    console.warn = warn;
  });
  globalThis.Spicetify = {
    Platform: {
      LibraryAPI: { getTracks: async () => ({ items: [] }) },
      PlaylistAPI: { getContents: async () => ({ items: [] }) },
      RootlistAPI: {
        getContents: async () => {
          throw new Error('rootlist unavailable');
        },
      },
    },
  };
  assert.deepEqual(await listTrackSources(), {
    sources: [{ uri: LIKED_SONGS_URI, name: 'Liked Songs' }],
    liked: true,
    playlists: false,
  });

  // A rootlist with folders: playlists come out flat, in order, once each, folders opened.
  globalThis.Spicetify.Platform.RootlistAPI.getContents = async () => ({
    items: [
      { type: 'playlist', uri: 'spotify:playlist:p1', name: 'Warm-up' },
      {
        type: 'folder',
        uri: 'spotify:user:me:folder:f1',
        name: 'Gigs',
        items: [
          { type: 'playlist', uri: 'spotify:playlist:p2', name: 'Friday' },
          { type: 'folder', name: 'Old', items: [{ uri: 'spotify:playlist:p3', name: '' }] },
        ],
      },
      { type: 'playlist', uri: 'spotify:playlist:p1', name: 'Warm-up' },
      { type: 'something-else', uri: 'spotify:show:s1', name: 'A podcast' },
    ],
  });
  assert.deepEqual(await listTrackSources(), {
    sources: [
      { uri: LIKED_SONGS_URI, name: 'Liked Songs' },
      { uri: 'spotify:playlist:p1', name: 'Warm-up' },
      { uri: 'spotify:playlist:p2', name: 'Friday' },
      { uri: 'spotify:playlist:p3', name: 'Untitled playlist' },
    ],
    liked: true,
    playlists: true,
  });
});
