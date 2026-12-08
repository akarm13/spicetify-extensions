import test from 'node:test';
import assert from 'node:assert/strict';

import { idb } from '../src/data/trackCache.ts';
import {
  clearContextCache,
  loadContextTracks,
  loadPlaylistRawSnapshot,
} from '../src/spotify/contextTracks.ts';
import {
  MAX_INPLACE_MOVES,
  buildTargetUids,
  checkReorderEligibility,
  computeMinimalMoves,
  getLatestReorderEntry,
  reorderPlaylistInPlace,
  undoPlaylistReorder,
} from '../src/spotify/playlistReorder.ts';

/** Minimal in-memory IndexedDB fake matching `crate/test/cache.test.ts`. */
function createFakeIndexedDB({ databases = {}, failOpensRemaining = 0, failSetMeta = false } = {}) {
  let failuresLeft = failOpensRemaining;

  function makeReq(executor) {
    const req = {
      result: null,
      error: null,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
    };
    queueMicrotask(() => executor(req));
    return req;
  }

  function wrapDb(name) {
    const stores = databases[name];
    return {
      name,
      objectStoreNames: {
        contains: (storeName) => Object.prototype.hasOwnProperty.call(stores, storeName),
      },
      createObjectStore: (storeName, { keyPath }) => {
        if (!stores[storeName]) stores[storeName] = { keyPath, rows: new Map() };
        return stores[storeName];
      },
      transaction: (storeNames, mode) => {
        const shouldFailWrite = failSetMeta && mode === 'readwrite' && storeNames.includes('meta');
        const tx = {
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore: (storeName) => {
            const store = stores[storeName];
            if (!store) throw new Error(`Missing store ${storeName}`);
            return {
              get: (key) =>
                makeReq((r) => {
                  r.result = store.rows.get(key);
                  r.onsuccess?.({ target: r });
                }),
              put: (val) => {
                if (!shouldFailWrite) {
                  store.rows.set(val[store.keyPath], structuredClone(val));
                }
                return makeReq((r) => {
                  r.result = val[store.keyPath];
                  r.onsuccess?.({ target: r });
                });
              },
              clear: () =>
                makeReq((r) => {
                  store.rows.clear();
                  r.onsuccess?.({ target: r });
                }),
            };
          },
        };
        queueMicrotask(() => {
          if (shouldFailWrite) tx.onerror?.({ target: tx });
          else tx.oncomplete?.({ target: tx });
        });
        return tx;
      },
      close: () => {},
    };
  }

  return {
    databases: async () => Object.keys(databases).map((name) => ({ name })),
    deleteDatabase: (name) => {
      delete databases[name];
    },
    open: (name) =>
      makeReq((req) => {
        if (failuresLeft > 0) {
          failuresLeft -= 1;
          req.error = new Error('IDB unavailable');
          req.onerror?.({ target: req });
          return;
        }
        const isNew = !databases[name];
        if (isNew) databases[name] = {};
        const db = wrapDb(name);
        req.result = db;
        if (isNew && req.onupgradeneeded) {
          req.onupgradeneeded({ target: req });
        }
        req.onsuccess?.({ target: req });
      }),
  };
}

/** Exact Spotify Web API `PUT /v1/playlists/{id}/items` pre-removal move semantics. */
function applySpotifyMove<T>(
  list: T[],
  move: { range_start: number; range_length: number; insert_before: number },
): T[] {
  const { range_start, range_length, insert_before } = move;
  assert.ok(range_start >= 0 && range_start < list.length, 'range_start in bounds');
  assert.ok(
    range_length >= 1 && range_start + range_length <= list.length,
    'range_length in bounds',
  );
  assert.ok(insert_before >= 0 && insert_before <= list.length, 'insert_before in bounds');

  const block = list.slice(range_start, range_start + range_length);
  const rest = [...list.slice(0, range_start), ...list.slice(range_start + range_length)];
  const dest = insert_before > range_start ? insert_before - range_length : insert_before;
  rest.splice(dest, 0, ...block);
  return rest;
}

function makeSnapshot(items, overrides: any = {}) {
  const mapped = items.map((item, index) => ({
    index,
    uid: item.uid ?? `u${index}`,
    uri: item.uri ?? `spotify:track:t${index}`,
    kind:
      item.kind ??
      (String(item.uri ?? `spotify:track:t${index}`).startsWith('spotify:track:')
        ? 'track'
        : String(item.uri).startsWith('spotify:episode:')
          ? 'episode'
          : String(item.uri).startsWith('spotify:local:')
            ? 'local'
            : 'other'),
  }));
  return {
    name: 'Test Playlist',
    items: mapped,
    totalLength: mapped.length,
    loadedCount: mapped.length,
    renderedOnly: false,
    canEdit: true,
    collaborative: false,
    snapshotId: 'snap-0',
    hasDuplicateTrackUris: false,
    ...overrides,
  };
}

test('idb.isAvailable reflects IndexedDB availability', async (t) => {
  const prevIdb = globalThis.indexedDB;
  t.after(() => {
    idb.reset();
    globalThis.indexedDB = prevIdb;
  });

  idb.reset();
  globalThis.indexedDB = undefined;
  assert.equal(await idb.isAvailable(), false);

  idb.reset();
  globalThis.indexedDB = createFakeIndexedDB({ failOpensRemaining: 1 }) as any;
  assert.equal(await idb.isAvailable(), false);

  // Subsequent call succeeds after transient failure cleared initPromise.
  assert.equal(await idb.isAvailable(), true);
});

test('loadPlaylistRawSnapshot paginates without deduplication, classifies kinds, and supports getPlaylist fallback', async (t) => {
  const prevSpicetify = globalThis.Spicetify;
  t.after(() => {
    globalThis.Spicetify = prevSpicetify;
  });

  // Non-playlist URI returns null.
  assert.equal(await loadPlaylistRawSnapshot('spotify:album:abc'), null);

  // Missing PlaylistAPI returns null.
  globalThis.Spicetify = { Platform: {} } as any;
  assert.equal(await loadPlaylistRawSnapshot('spotify:playlist:pl1'), null);

  const rawItems = [
    { uid: 'u1', uri: 'spotify:track:t1' },
    { uid: 'u2', track: { uri: 'spotify:episode:ep1' } },
    { uid: 'u3', uri: 'spotify:local:artist:album:title:180' },
    { uid: 'u4', uri: 'spotify:unknown:x1' },
    { uid: 'u5', uri: 'spotify:track:t1' }, // duplicate track URI preserved
  ];

  globalThis.Spicetify = {
    Platform: {
      PlaylistAPI: {
        getMetadata: async () => ({
          name: 'Bawkaro',
          isOwnedBySelf: true,
          collaborative: false,
          canAdd: true,
          canRemove: true,
          snapshotId: 'meta-snap-1',
        }),
        getContents: async (_uri, { offset, limit }) => ({
          items: rawItems.slice(offset, offset + limit),
          totalLength: rawItems.length,
          snapshotId: 'contents-snap-1',
        }),
      },
    },
  } as any;

  const snap = await loadPlaylistRawSnapshot('spotify:playlist:pl1');
  assert.ok(snap);
  assert.equal(snap.name, 'Bawkaro');
  assert.equal(snap.totalLength, 5);
  assert.equal(snap.loadedCount, 5);
  assert.equal(snap.renderedOnly, false);
  assert.equal(snap.canEdit, true);
  assert.equal(snap.collaborative, false);
  assert.equal(snap.snapshotId, 'meta-snap-1');
  assert.equal(snap.hasDuplicateTrackUris, true);
  assert.deepEqual(
    snap.items.map((x) => ({ index: x.index, uid: x.uid, kind: x.kind })),
    [
      { index: 0, uid: 'u1', kind: 'track' },
      { index: 1, uid: 'u2', kind: 'episode' },
      { index: 2, uid: 'u3', kind: 'local' },
      { index: 3, uid: 'u4', kind: 'other' },
      { index: 4, uid: 'u5', kind: 'track' },
    ],
  );

  // Fallback to getPlaylist when getMetadata/getContents are absent.
  globalThis.Spicetify = {
    Platform: {
      PlaylistAPI: {
        getPlaylist: async (_uri, { offset, limit }) => ({
          metadata: {
            name: 'Collab List',
            isOwnedBySelf: false,
            collaborative: true,
            canAdd: true,
            canRemove: false,
          },
          contents: {
            items: rawItems.slice(0, 3).slice(offset, offset + limit),
            totalLength: 3,
            snapshotId: 'fallback-snap-2',
          },
        }),
      },
    },
  } as any;

  const fallback = await loadPlaylistRawSnapshot('spotify:playlist:pl2');
  assert.ok(fallback);
  assert.equal(fallback.name, 'Collab List');
  assert.equal(fallback.collaborative, true);
  assert.equal(fallback.canEdit, false); // canRemove is false
  assert.equal(fallback.snapshotId, 'fallback-snap-2');
  assert.equal(fallback.hasDuplicateTrackUris, false);
});

test('computeMinimalMoves emits contiguous LIS block moves with Spotify pre-removal insert_before', () => {
  // Already ordered -> 0 moves.
  assert.deepEqual(computeMinimalMoves(['a', 'b', 'c'], ['a', 'b', 'c']), []);

  // Backward contiguous block move: [C, D, E, A, B] -> [A, B, C, D, E] in 1 move.
  const backMoves = computeMinimalMoves(['C', 'D', 'E', 'A', 'B'], ['A', 'B', 'C', 'D', 'E']);
  assert.equal(backMoves.length, 1);
  assert.deepEqual(backMoves[0], {
    uids: ['A', 'B'],
    range_start: 3,
    range_length: 2,
    insert_before: 0,
  });
  assert.deepEqual(applySpotifyMove(['C', 'D', 'E', 'A', 'B'], backMoves[0]), [
    'A',
    'B',
    'C',
    'D',
    'E',
  ]);

  // Forward contiguous block move: [A, B, C, D, E] -> [C, D, E, A, B] in 1 move.
  // Post-move start t = 3, s = 0, L = 2 -> pre-removal insert_before = t + L = 5.
  const fwdMoves = computeMinimalMoves(['A', 'B', 'C', 'D', 'E'], ['C', 'D', 'E', 'A', 'B']);
  assert.equal(fwdMoves.length, 1);
  assert.deepEqual(fwdMoves[0], {
    uids: ['A', 'B'],
    range_start: 0,
    range_length: 2,
    insert_before: 5,
  });
  assert.deepEqual(applySpotifyMove(['A', 'B', 'C', 'D', 'E'], fwdMoves[0]), [
    'C',
    'D',
    'E',
    'A',
    'B',
  ]);

  // Deterministic pseudo-random permutations across multiple sizes.
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  for (const n of [5, 20, 60]) {
    const current = Array.from({ length: n }, (_, i) => `u${i}`);
    const target = current.slice();
    for (let i = n - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      [target[i], target[j]] = [target[j], target[i]];
    }
    const moves = computeMinimalMoves(current, target);
    let working = current.slice();
    for (const m of moves) {
      working = applySpotifyMove(working, m);
    }
    assert.deepEqual(working, target);
  }
});

test('buildTargetUids puts sequenced tracks first and preserves non-sequenced items in original relative order', () => {
  const rawItems = [
    { index: 0, uid: 'u0', uri: 'spotify:track:a', kind: 'track' },
    { index: 1, uid: 'u1', uri: 'spotify:episode:ep1', kind: 'episode' },
    { index: 2, uid: 'u2', uri: 'spotify:track:unanalysed', kind: 'track' },
    { index: 3, uid: 'u3', uri: 'spotify:local:x:y:z:120', kind: 'local' },
    { index: 4, uid: 'u4', uri: 'spotify:track:b', kind: 'track' },
  ];

  const result = buildTargetUids(rawItems, ['spotify:track:b', 'spotify:track:a']);
  assert.deepEqual(result, {
    targetUids: ['u4', 'u0', 'u1', 'u2', 'u3'],
    sequencedCount: 2,
    trailingUnsequencedCount: 3,
  });
});

test('all 9 eligibility gates block unsafe reorders and setMeta failure aborts before move 1', async (t) => {
  const prevIdb = globalThis.indexedDB;
  t.after(() => {
    idb.reset();
    globalThis.indexedDB = prevIdb;
  });

  const baseSnap = makeSnapshot([
    { uid: 'u0', uri: 'spotify:track:t0' },
    { uid: 'u1', uri: 'spotify:track:t1' },
  ]);

  // 1. isPlaylist === false
  assert.equal(checkReorderEligibility({ isPlaylist: false, snapshot: baseSnap }).ok, false);
  // 2. canEdit === false
  assert.equal(
    checkReorderEligibility({ isPlaylist: true, snapshot: { ...baseSnap, canEdit: false } }).ok,
    false,
  );
  // 3. renderedOnly === true or loadedCount !== totalLength
  assert.equal(
    checkReorderEligibility({ isPlaylist: true, snapshot: { ...baseSnap, renderedOnly: true } }).ok,
    false,
  );
  assert.equal(
    checkReorderEligibility({ isPlaylist: true, snapshot: { ...baseSnap, totalLength: 5 } }).ok,
    false,
  );
  // 4. missing uid
  assert.equal(
    checkReorderEligibility({
      isPlaylist: true,
      snapshot: makeSnapshot([{ uid: '', uri: 'spotify:track:t0' }]),
    }).ok,
    false,
  );
  // 5. hasDuplicateTrackUris
  assert.equal(
    checkReorderEligibility({
      isPlaylist: true,
      snapshot: { ...baseSnap, hasDuplicateTrackUris: true },
    }).ok,
    false,
  );
  // 6. setLength !== 'all'
  assert.equal(
    checkReorderEligibility({ isPlaylist: true, snapshot: baseSnap, setLength: '60m' }).ok,
    false,
  );
  // 7. excludeOutliers === true
  assert.equal(
    checkReorderEligibility({ isPlaylist: true, snapshot: baseSnap, excludeOutliers: true }).ok,
    false,
  );
  // 8. moveCount > MAX_INPLACE_MOVES
  assert.equal(
    checkReorderEligibility({
      isPlaylist: true,
      snapshot: baseSnap,
      moveCount: MAX_INPLACE_MOVES + 1,
    }).ok,
    false,
  );
  // 9. idbAvailable === false
  assert.equal(
    checkReorderEligibility({ isPlaylist: true, snapshot: baseSnap, idbAvailable: false }).ok,
    false,
  );
  // All 9 satisfied -> ok: true
  assert.equal(checkReorderEligibility({ isPlaylist: true, snapshot: baseSnap }).ok, true);

  // reorderPlaylistInPlace rejects when IDB is unavailable.
  idb.reset();
  globalThis.indexedDB = undefined;
  let transportCalled = false;
  await assert.rejects(
    reorderPlaylistInPlace('spotify:playlist:p1', ['u1', 'u0'], {
      loadSnapshotFn: async () => baseSnap,
      moveTransport: async () => {
        transportCalled = true;
        return { snapshot_id: 's1' };
      },
    }),
    /IndexedDB/i,
  );
  assert.equal(transportCalled, false);

  // reorderPlaylistInPlace aborts before move 1 when idb.setMeta returns false.
  idb.reset();
  globalThis.indexedDB = createFakeIndexedDB({ failSetMeta: true }) as any;
  await assert.rejects(
    reorderPlaylistInPlace('spotify:playlist:p1', ['u1', 'u0'], {
      loadSnapshotFn: async () => baseSnap,
      moveTransport: async () => {
        transportCalled = true;
        return { snapshot_id: 's1' };
      },
    }),
    /journal/i,
  );
  assert.equal(transportCalled, false);

  // reorderPlaylistInPlace rejects > MAX_INPLACE_MOVES (251+ moves).
  idb.reset();
  globalThis.indexedDB = createFakeIndexedDB() as any;
  const bigCount = MAX_INPLACE_MOVES + 5;
  const bigItems = Array.from({ length: bigCount }, (_, i) => ({
    uid: `u${i}`,
    uri: `spotify:track:t${i}`,
  }));
  const bigSnap = makeSnapshot(bigItems);
  const reversed = bigItems.map((x) => x.uid).reverse();
  await assert.rejects(
    reorderPlaylistInPlace('spotify:playlist:big', reversed, {
      loadSnapshotFn: async () => bigSnap,
      moveTransport: async () => {
        transportCalled = true;
        return { snapshot_id: 's1' };
      },
    }),
    /max 250/i,
  );
  assert.equal(transportCalled, false);
});

test('reorderPlaylistInPlace chains snapshot_id via CosmosAsync.put, handles 429 Retry-After, clears context cache, and caps journal at 10 entries', async (t) => {
  const prevIdb = globalThis.indexedDB;
  const prevSpicetify = globalThis.Spicetify;
  t.after(() => {
    idb.reset();
    clearContextCache();
    globalThis.indexedDB = prevIdb;
    globalThis.Spicetify = prevSpicetify;
  });

  idb.reset();
  globalThis.indexedDB = createFakeIndexedDB() as any;

  const playlistUri = 'spotify:playlist:plchain';
  let liveItems = [
    { uid: 'u0', uri: 'spotify:track:t0', kind: 'track' },
    { uid: 'u1', uri: 'spotify:track:t1', kind: 'track' },
    { uid: 'u2', uri: 'spotify:track:t2', kind: 'track' },
    { uid: 'u3', uri: 'spotify:track:t3', kind: 'track' },
    { uid: 'u4', uri: 'spotify:episode:ep0', kind: 'episode' },
  ];
  let snapCounter = 0;
  const putCalls: any[] = [];
  let retriesLeft = 2;

  globalThis.Spicetify = {
    CosmosAsync: {
      put: async (url, body) => {
        if (retriesLeft > 0) {
          retriesLeft -= 1;
          const err: any = new Error('Too Many Requests');
          err.status = 429;
          err.headers = { 'retry-after': '0.01' };
          throw err;
        }
        putCalls.push({ url, body });
        liveItems = applySpotifyMove(liveItems, body);
        snapCounter += 1;
        return { snapshot_id: `snap-${snapCounter}` };
      },
    },
    Platform: {
      History: { location: { pathname: '/playlist/plchain' } },
      PlaylistAPI: {
        getContents: async () => ({ items: [], totalLength: 0 }),
      },
    },
  } as any;

  const progressEvents: any[] = [];
  const res = await reorderPlaylistInPlace(playlistUri, ['u3', 'u1', 'u0', 'u2'], {
    loadSnapshotFn: async () => makeSnapshot(liveItems, { snapshotId: `snap-${snapCounter}` }),
    onProgress: (p) => progressEvents.push(p),
  });

  assert.equal(res.status, 'applied');
  assert.ok(putCalls.length >= 1);
  assert.equal(putCalls[0].url, 'https://api.spotify.com/v1/playlists/plchain/items');
  assert.equal(putCalls[0].body.snapshot_id, 'snap-0');
  if (putCalls.length > 1) {
    assert.equal(putCalls[1].body.snapshot_id, 'snap-1');
  }
  assert.equal(res.finalSnapshotId, `snap-${snapCounter}`);
  assert.deepEqual(
    liveItems.map((x) => x.uid),
    ['u3', 'u1', 'u0', 'u2', 'u4'],
  );
  assert.equal(progressEvents[progressEvents.length - 1].done, putCalls.length);

  // Verify journal cap at 10 entries across 12 reorders.
  for (let run = 0; run < 11; run += 1) {
    const reversedTracks = liveItems
      .filter((x) => x.kind === 'track')
      .map((x) => x.uid)
      .reverse();
    await reorderPlaylistInPlace(playlistUri, reversedTracks, {
      loadSnapshotFn: async () => makeSnapshot(liveItems, { snapshotId: `snap-${snapCounter}` }),
    });
  }

  const meta: any = await idb.getMeta(`reorder-history:${playlistUri}`);
  assert.equal(meta.entries.length, 10);
  assert.equal(meta.entries[0].status, 'applied');

  // Verify clearContextCache() was invoked (subsequent loadContextTracks re-queries PlaylistAPI).
  let contextCalls = 0;
  globalThis.Spicetify.Platform.PlaylistAPI.getContents = async () => {
    contextCalls += 1;
    return { items: [], totalLength: 0 };
  };
  await loadContextTracks();
  assert.equal(contextCalls, 1);
});

test('interrupted-run recovery, live-diff Undo, and external-edit conflict fallback', async (t) => {
  const prevIdb = globalThis.indexedDB;
  t.after(() => {
    idb.reset();
    clearContextCache();
    globalThis.indexedDB = prevIdb;
  });

  idb.reset();
  globalThis.indexedDB = createFakeIndexedDB() as any;

  const playlistUri = 'spotify:playlist:plundo';

  // No history -> undo returns { status: 'none' }.
  assert.deepEqual(await undoPlaylistReorder(playlistUri), { status: 'none' });

  const originalItems = [
    { uid: 'u0', uri: 'spotify:track:t0', kind: 'track' },
    { uid: 'u1', uri: 'spotify:track:t1', kind: 'track' },
    { uid: 'u2', uri: 'spotify:track:t2', kind: 'track' },
    { uid: 'u3', uri: 'spotify:track:t3', kind: 'track' },
    { uid: 'u4', uri: 'spotify:track:t4', kind: 'track' },
  ];
  let liveItems = originalItems.map((x) => ({ ...x }));
  let snapCounter = 0;

  // Simulate an interrupted run that fails on move 2 after applying move 1.
  let callIndex = 0;
  await assert.rejects(
    reorderPlaylistInPlace(playlistUri, ['u4', 'u3', 'u2', 'u1', 'u0'], {
      loadSnapshotFn: async () => makeSnapshot(liveItems, { snapshotId: `snap-${snapCounter}` }),
      moveTransport: async (_id, body) => {
        callIndex += 1;
        if (callIndex === 2) throw new Error('Network dropped');
        liveItems = applySpotifyMove(liveItems, body);
        snapCounter += 1;
        return { snapshot_id: `snap-${snapCounter}` };
      },
    }),
    /Network dropped/,
  );

  const interrupted = await getLatestReorderEntry(playlistUri);
  assert.ok(interrupted);
  assert.equal(interrupted.status, 'interrupted');

  // Undo recovers from the partially-mutated live snapshot back to originalItems.
  const undoRes = await undoPlaylistReorder(playlistUri, {
    loadSnapshotFn: async () => makeSnapshot(liveItems, { snapshotId: `snap-${snapCounter}` }),
    moveTransport: async (_id, body) => {
      liveItems = applySpotifyMove(liveItems, body);
      snapCounter += 1;
      return { snapshot_id: `snap-${snapCounter}` };
    },
  });
  assert.equal(undoRes.status, 'undone');
  assert.deepEqual(
    liveItems.map((x) => x.uid),
    originalItems.map((x) => x.uid),
  );
  assert.equal(await getLatestReorderEntry(playlistUri), null);

  // Complete a full reorder, then simulate an external track addition -> conflict fallback.
  await reorderPlaylistInPlace(playlistUri, ['u4', 'u0', 'u1', 'u2', 'u3'], {
    loadSnapshotFn: async () => makeSnapshot(liveItems, { snapshotId: `snap-${snapCounter}` }),
    moveTransport: async (_id, body) => {
      liveItems = applySpotifyMove(liveItems, body);
      snapCounter += 1;
      return { snapshot_id: `snap-${snapCounter}` };
    },
  });

  const withExternalAdd = [
    ...liveItems,
    { uid: 'u99', uri: 'spotify:track:external', kind: 'track' },
  ];
  let undoTransportCalls = 0;
  const conflictRes = await undoPlaylistReorder(playlistUri, {
    loadSnapshotFn: async () =>
      makeSnapshot(withExternalAdd, { snapshotId: `snap-${snapCounter}` }),
    moveTransport: async () => {
      undoTransportCalls += 1;
      return { snapshot_id: 'nope' };
    },
  });

  assert.equal(undoTransportCalls, 0);
  assert.deepEqual(conflictRes, {
    status: 'conflict',
    originalUris: originalItems.map((x) => x.uri),
  });

  // Undo on the unmodified reordered playlist restores original order and marks 'undone'.
  const normalUndo = await undoPlaylistReorder(playlistUri, {
    loadSnapshotFn: async () => makeSnapshot(liveItems, { snapshotId: `snap-${snapCounter}` }),
    moveTransport: async (_id, body) => {
      liveItems = applySpotifyMove(liveItems, body);
      snapCounter += 1;
      return { snapshot_id: `snap-${snapCounter}` };
    },
  });
  assert.equal(normalUndo.status, 'undone');
  assert.deepEqual(
    liveItems.map((x) => x.uid),
    originalItems.map((x) => x.uid),
  );
});

test('429 retry exhaustion and AbortSignal cancellation during retry sleep mark interrupted', async (t) => {
  const prevIdb = globalThis.indexedDB;
  t.after(() => {
    idb.reset();
    clearContextCache();
    globalThis.indexedDB = prevIdb;
  });

  idb.reset();
  globalThis.indexedDB = createFakeIndexedDB() as any;

  const snap = makeSnapshot([
    { uid: 'u0', uri: 'spotify:track:t0' },
    { uid: 'u1', uri: 'spotify:track:t1' },
  ]);

  // 4 consecutive 429s exceed the 3-retry limit.
  let attempts = 0;
  await assert.rejects(
    reorderPlaylistInPlace('spotify:playlist:pl429', ['u1', 'u0'], {
      loadSnapshotFn: async () => snap,
      moveTransport: async () => {
        attempts += 1;
        const err: any = new Error('Rate limited');
        err.status = 429;
        err.retryAfter = 0.005;
        throw err;
      },
    }),
    /Rate limited/,
  );
  assert.equal(attempts, 4);
  const entry429 = await getLatestReorderEntry('spotify:playlist:pl429');
  assert.equal(entry429?.status, 'interrupted');

  // Aborting during a long 429 sleep rejects immediately with AbortError.
  const controller = new AbortController();
  await assert.rejects(
    reorderPlaylistInPlace('spotify:playlist:plabort', ['u1', 'u0'], {
      signal: controller.signal,
      loadSnapshotFn: async () => snap,
      moveTransport: async () => {
        setTimeout(() => controller.abort(), 10);
        const err: any = new Error('Rate limited');
        err.status = 429;
        err.retryAfter = 60;
        throw err;
      },
    }),
    (err: any) => err?.name === 'AbortError',
  );
  const entryAbort = await getLatestReorderEntry('spotify:playlist:plabort');
  assert.equal(entryAbort?.status, 'interrupted');
});

test('loadPlaylistRawSnapshot detects modern xpui canEditItems and collaborative permissions', async (t) => {
  const prevSpicetify = globalThis.Spicetify;
  t.after(() => {
    globalThis.Spicetify = prevSpicetify;
  });

  const rawItems = [{ uid: 'u1', uri: 'spotify:track:t1' }];

  // Modern Spotify Desktop collaborative playlist (no meta.collaborative boolean).
  globalThis.Spicetify = {
    Platform: {
      PlaylistAPI: {
        getMetadata: async () => ({
          name: 'Shared Techno',
          isOwnedBySelf: false,
          canEditItems: true,
          canAdd: true,
          canRemove: true,
          permissions: { canCancelMembership: true },
          collaborators: { count: 2, items: [] },
          snapshotId: 'xpui-snap-1',
        }),
        getContents: async () => ({ items: rawItems, totalLength: 1 }),
      },
    },
  } as any;

  const collabSnap = await loadPlaylistRawSnapshot('spotify:playlist:plcollab');
  assert.ok(collabSnap);
  assert.equal(collabSnap.canEdit, true);
  assert.equal(collabSnap.collaborative, true);

  // Public non-editable playlist.
  globalThis.Spicetify.Platform.PlaylistAPI.getMetadata = async () => ({
    name: 'Public Read Only',
    isOwnedBySelf: false,
    canEditItems: false,
    canAdd: false,
    canRemove: false,
    collaborators: { count: 0, items: [] },
  });

  const readOnlySnap = await loadPlaylistRawSnapshot('spotify:playlist:plro');
  assert.ok(readOnlySnap);
  assert.equal(readOnlySnap.canEdit, false);
  assert.equal(readOnlySnap.collaborative, false);
});

test('defaultMoveTransport prefers native PlaylistAPI.move and falls back to CosmosAsync /tracks + resync', async (t) => {
  const prevIdb = globalThis.indexedDB;
  const prevSpicetify = globalThis.Spicetify;
  t.after(() => {
    idb.reset();
    clearContextCache();
    globalThis.indexedDB = prevIdb;
    globalThis.Spicetify = prevSpicetify;
  });

  idb.reset();
  globalThis.indexedDB = createFakeIndexedDB() as any;

  // 1. Native PlaylistAPI.move path covering { before: 'start' }, { after: 'end' }, and { before: { uid } }.
  const playlistUri = 'spotify:playlist:plnative';
  let liveItems = [
    { uid: 'u0', uri: 'spotify:track:t0', kind: 'track' },
    { uid: 'u1', uri: 'spotify:track:t1', kind: 'track' },
    { uid: 'u2', uri: 'spotify:track:t2', kind: 'track' },
    { uid: 'u3', uri: 'spotify:track:t3', kind: 'track' },
    { uid: 'u4', uri: 'spotify:track:t4', kind: 'track' },
  ];
  const nativeCalls: any[] = [];
  let cosmosPutCalls = 0;

  globalThis.Spicetify = {
    CosmosAsync: {
      put: async () => {
        cosmosPutCalls += 1;
        return { snapshot_id: 'unused' };
      },
    },
    Platform: {
      PlaylistAPI: {
        move: async (uri, rows, location) => {
          nativeCalls.push({ uri, rows, location });
          const movingSet = new Set(rows.map((r) => r.uid));
          const moved = rows.map((r) => liveItems.find((x) => x.uid === r.uid)!);
          const rest = liveItems.filter((x) => !movingSet.has(x.uid));
          if (location?.before === 'start') {
            rest.unshift(...moved);
          } else if (location?.after === 'end') {
            rest.push(...moved);
          } else if (location?.before?.uid) {
            const idx = rest.findIndex((x) => x.uid === location.before.uid);
            assert.ok(idx >= 0, `anchor uid ${location.before.uid} must exist`);
            rest.splice(idx, 0, ...moved);
          } else {
            throw new Error('Unexpected location');
          }
          liveItems = rest;
        },
      },
    },
  } as any;

  const targetOrder = ['u4', 'u2', 'u0', 'u3', 'u1'];
  const applied = await reorderPlaylistInPlace(playlistUri, targetOrder, {
    loadSnapshotFn: async () => makeSnapshot(liveItems),
  });
  assert.equal(applied.status, 'applied');
  assert.equal(cosmosPutCalls, 0);
  assert.ok(nativeCalls.length >= 2);
  assert.equal(nativeCalls[0].uri, playlistUri);
  assert.deepEqual(
    liveItems.map((x) => x.uid),
    targetOrder,
  );

  const undone = await undoPlaylistReorder(playlistUri, {
    loadSnapshotFn: async () => makeSnapshot(liveItems),
  });
  assert.equal(undone.status, 'undone');
  assert.deepEqual(
    liveItems.map((x) => x.uid),
    ['u0', 'u1', 'u2', 'u3', 'u4'],
  );

  // 2. Fallback to CosmosAsync.put /tracks on 404 + PlaylistAPI.resync when PlaylistAPI.move is absent.
  const urls: string[] = [];
  let resyncedUri = '';
  globalThis.Spicetify = {
    CosmosAsync: {
      put: async (url, body) => {
        urls.push(url);
        if (url.endsWith('/items')) {
          const err: any = new Error('Not Found');
          err.status = 404;
          throw err;
        }
        liveItems = applySpotifyMove(liveItems, body);
        return { snapshot_id: 'snap-tracks-1' };
      },
    },
    Platform: {
      PlaylistAPI: {
        resync: async (uri) => {
          resyncedUri = uri;
        },
      },
    },
  } as any;

  const fallbackRes = await reorderPlaylistInPlace(
    'spotify:playlist:plfallback',
    ['u4', 'u0', 'u1', 'u2', 'u3'],
    {
      loadSnapshotFn: async () => makeSnapshot(liveItems),
    },
  );
  assert.equal(fallbackRes.status, 'applied');
  assert.equal(urls[0], 'https://api.spotify.com/v1/playlists/plfallback/items');
  assert.equal(urls[1], 'https://api.spotify.com/v1/playlists/plfallback/tracks');
  assert.equal(resyncedUri, 'spotify:playlist:plfallback');
});
