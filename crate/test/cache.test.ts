import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CACHE_SCHEMA_VERSION,
  DB_NAME,
  DjTrackInfo,
  LEGACY_DB_NAME,
  MAX_MEMORY_ENTRIES,
  NEGATIVE_TTL_MS,
  clearAllCache,
  getMemoryCacheSize,
  getNegativeMiss,
  hasActiveNegativeMiss,
  idb,
  initTrackDb,
  isNegativeExpired,
  migrateLegacyIdb,
  migrateLocalStorage,
  onCacheCleared,
  roundTempo,
  setMemoryCacheLimit,
  setNegativeMiss,
  trackDb,
} from '../src/data/trackCache.ts';
import {
  CONFIG,
  DEFAULTS,
  getConfigVersion,
  loadConfig,
  resetConfig,
  saveConfig,
} from '../src/config.ts';
import { el } from '../src/utils/dom.ts';
import {
  PARTIAL_RETRY_MS,
  getTrackInfoBatch,
  isInfoComplete,
  resetMetadataState,
} from '../src/spotify/metadata.ts';

/** Minimal in-memory IndexedDB fake for unit testing migration and error recovery. */
function createFakeIndexedDB({ databases = {}, failOpensRemaining = 0 } = {}) {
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
      transaction: (storeNames) => {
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
              getAll: () =>
                makeReq((r) => {
                  r.result = Array.from(store.rows.values());
                  r.onsuccess?.({ target: r });
                }),
              put: (val) => {
                store.rows.set(val[store.keyPath], val);
                return makeReq((r) => {
                  r.result = val[store.keyPath];
                  r.onsuccess?.({ target: r });
                });
              },
              delete: (key) =>
                makeReq((r) => {
                  store.rows.delete(key);
                  r.onsuccess?.({ target: r });
                }),
              clear: () =>
                makeReq((r) => {
                  store.rows.clear();
                  r.onsuccess?.({ target: r });
                }),
            };
          },
        };
        queueMicrotask(() => tx.oncomplete?.({ target: tx }));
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
          req.error = new Error('Transient IDB open error');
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

test('DjTrackInfo.fromQueries avoids NaN/null-as-zero coercion and sets the current schema fields', () => {
  const info = DjTrackInfo.fromQueries(
    {
      key: 9,
      mode: 0,
      tempo: 127.6,
      energy: 0.82,
      danceability: null,
      acousticness: undefined,
      loudness: -6.24,
      time_signature: 4,
    },
    { popularity: 66, release_date: '2022-08-15', isrc: 'GBAYE0601498', duration_ms: 201000 },
  );

  assert.equal(info.v, CACHE_SCHEMA_VERSION);
  assert.equal(info.source, 'audio-features');
  assert.equal(info.tempo, 127.6, 'stored to one decimal, not rounded to a whole BPM');
  assert.equal(info.energy, 82);
  assert.equal(info.danceability, null);
  assert.equal(info.acousticness, null);
  assert.equal(info.loudness, -6.2);
  assert.equal(info.popularity, 66);
  assert.equal(info.release_date, '2022');
  assert.equal(info.isrc, 'GBAYE0601498');
  assert.equal(info.duration_ms, 201000);
  assert.ok(Number.isFinite(info.fetchedAt));
});

test('a stored tempo keeps one decimal place and is never zero or NaN', () => {
  assert.equal(roundTempo(127.6), 127.6);
  assert.equal(roundTempo(127.64), 127.6);
  assert.equal(roundTempo(127.65), 127.7);
  assert.equal(roundTempo(128), 128);
  assert.equal(roundTempo(127.96), 128);
  assert.equal(roundTempo(0.04), null, 'rounds to nothing, so it is nothing');
  for (const bad of [null, undefined, NaN, Infinity, -Infinity, 0, -120, '128']) {
    assert.equal(roundTempo(bad), null, `roundTempo(${String(bad)})`);
  }
});

test('a record cached under the previous schema is still shown until it has been resolved again', async (t) => {
  const prevIdb = globalThis.indexedDB;
  const prevFetch = globalThis.fetch;
  const prevSpicetify = globalThis.Spicetify;
  t.after(async () => {
    resetMetadataState();
    await clearAllCache();
    idb.reset();
    globalThis.indexedDB = prevIdb;
    globalThis.fetch = prevFetch;
    globalThis.Spicetify = prevSpicetify;
  });

  idb.reset();
  resetMetadataState();
  await clearAllCache();
  t.mock.method(console, 'warn', () => {});

  // Schema 6 fixes AUDIO_ATTRIBUTES_V2 minor/major mode decoding; v5 records re-resolve once.
  assert.equal(CACHE_SCHEMA_VERSION, 6);
  const old = {
    v: CACHE_SCHEMA_VERSION - 1,
    source: 'audio-attributes-v2',
    fetchedAt: Date.now(),
    key: 9,
    mode: 0,
    tempo: 128,
    keySource: 'attributes',
    tempoSource: 'attributes',
    energy: 80,
  };
  assert.equal(isInfoComplete(old), false, 'due to be resolved again');
  assert.equal(isInfoComplete({ ...old, v: CACHE_SCHEMA_VERSION }), true);

  const rows = new Map([['old1', { id: 'old1', val: old }]]);
  globalThis.indexedDB = createFakeIndexedDB({
    databases: {
      [DB_NAME]: { tracks: { keyPath: 'id', rows }, meta: { keyPath: 'key', rows: new Map() } },
    },
  });
  // No token, so the refetch fails before anything is sent or written.
  globalThis.Spicetify = { Platform: {} };
  globalThis.fetch = async () => {
    throw new Error('offline');
  };

  // The refresh could not happen, and the row keeps what it had instead of going blank.
  const [shown] = await getTrackInfoBatch(['old1']);
  for (const field of ['key', 'mode', 'tempo', 'keySource', 'tempoSource', 'energy', 'source']) {
    assert.equal(shown[field], old[field], field);
  }
  assert.equal(trackDb.old1, shown);
  // It is marked as owing a retry, so the second reading is asked for again and not forgotten.
  assert.equal(shown.partial, true);
  assert.equal(isInfoComplete(shown, Date.now() + PARTIAL_RETRY_MS + 1), false);
});

test('negative-miss TTL expires cleanly after 24 hours', async () => {
  await clearAllCache();
  const base = 1_700_000_000_000;
  const entry = setNegativeMiss('neg1', { fetchedAt: base });

  assert.equal(isNegativeExpired(entry, base + NEGATIVE_TTL_MS - 1), false);
  assert.equal(hasActiveNegativeMiss('neg1', base + NEGATIVE_TTL_MS - 1), true);
  assert.equal(isNegativeExpired(entry, base + NEGATIVE_TTL_MS), true);
  assert.equal(getNegativeMiss('neg1', base + NEGATIVE_TTL_MS), null);
});

test('an expired negative miss read from IndexedDB is deleted from the store', async (t) => {
  const prevIdb = globalThis.indexedDB;
  const prevFetch = globalThis.fetch;
  const prevSpicetify = globalThis.Spicetify;
  t.after(async () => {
    resetMetadataState();
    await clearAllCache();
    idb.reset();
    globalThis.indexedDB = prevIdb;
    globalThis.fetch = prevFetch;
    globalThis.Spicetify = prevSpicetify;
  });

  idb.reset();
  resetMetadataState();
  await clearAllCache();
  t.mock.method(console, 'warn', () => {});

  const miss = (fetchedAt) => ({ v: CACHE_SCHEMA_VERSION, source: 'none', fetchedAt });
  const rows = new Map([
    ['stale', { id: 'stale', val: miss(Date.now() - NEGATIVE_TTL_MS - 1) }],
    ['fresh', { id: 'fresh', val: miss(Date.now()) }],
  ]);
  globalThis.indexedDB = createFakeIndexedDB({
    databases: {
      [DB_NAME]: { tracks: { keyPath: 'id', rows }, meta: { keyPath: 'key', rows: new Map() } },
    },
  });
  // No token, so the refetch of the stale id fails before anything is sent or written.
  globalThis.Spicetify = { Platform: {} };
  globalThis.fetch = async () => {
    throw new Error('offline');
  };

  await getTrackInfoBatch(['stale', 'fresh']);
  assert.equal(rows.has('stale'), false, 'the expired miss is gone');
  assert.equal(rows.has('fresh'), true, 'a live miss stays');
  assert.equal(hasActiveNegativeMiss('fresh'), true);
  assert.equal(await idb.deleteMany([]), true);
});

test('trackDb enforces bounded LRU eviction', async (t) => {
  await clearAllCache();
  t.after(() => setMemoryCacheLimit(MAX_MEMORY_ENTRIES));

  setMemoryCacheLimit(3);
  trackDb.a = { v: 3, tempo: 120 };
  trackDb.b = { v: 3, tempo: 121 };
  trackDb.c = { v: 3, tempo: 122 };
  // Touch `a` so `b` becomes least recently used.
  assert.equal(trackDb.a.tempo, 120);

  trackDb.d = { v: 3, tempo: 123 };
  assert.equal(getMemoryCacheSize(), 3);
  assert.equal(trackDb.b, undefined);
  assert.equal(trackDb.a.tempo, 120);
  assert.equal(trackDb.c.tempo, 122);
  assert.equal(trackDb.d.tempo, 123);
});

test('idb recovers after a transient open failure instead of staying permanently rejected', async (t) => {
  const prevIdb = globalThis.indexedDB;
  t.after(() => {
    idb.reset();
    globalThis.indexedDB = prevIdb;
  });

  idb.reset();
  globalThis.indexedDB = createFakeIndexedDB({ failOpensRemaining: 1 });

  // First call degrades gracefully to null instead of throwing.
  assert.equal(await idb.get('t1'), null);
  assert.equal(idb.initPromise, null);

  // Subsequent write and read succeed once IndexedDB becomes available.
  const ok = await idb.setMany([{ id: 't1', val: { v: 3, tempo: 125 } }]);
  assert.equal(ok, true);
  assert.deepEqual(await idb.get('t1'), { v: 3, tempo: 125 });
});

test('migrateLegacyIdb copies cached records from dj-info-idb into crate-tracks once', async (t) => {
  const prevIdb = globalThis.indexedDB;
  t.after(() => {
    idb.reset();
    globalThis.indexedDB = prevIdb;
  });

  idb.reset();
  const databases = {
    [LEGACY_DB_NAME]: {
      tracks: {
        keyPath: 'id',
        rows: new Map([
          ['old1', { id: 'old1', val: { v: 2, key: 5, mode: 1, tempo: 126 } }],
          ['old2', { id: 'old2', val: { v: 2, key: 2, mode: 0, tempo: 132 } }],
        ]),
      },
    },
  };
  globalThis.indexedDB = createFakeIndexedDB({ databases });

  const countFirst = await migrateLegacyIdb();
  assert.equal(countFirst, 2);
  assert.equal(databases[DB_NAME].tracks.rows.size, 2);
  assert.deepEqual(await idb.get('old1'), { v: 2, key: 5, mode: 1, tempo: 126 });

  // Second run is a no-op because migration marker is persisted.
  const countSecond = await migrateLegacyIdb();
  assert.equal(countSecond, 0);
});

test('migrateLocalStorage preserves release year as string and cleans key after successful IDB write', async (t) => {
  const prevIdb = globalThis.indexedDB;
  const prevSpicetify = globalThis.Spicetify;
  t.after(() => {
    idb.reset();
    globalThis.indexedDB = prevIdb;
    globalThis.Spicetify = prevSpicetify;
  });

  idb.reset();
  globalThis.indexedDB = createFakeIndexedDB();

  const store = new Map([
    ['dj-info-tracks', JSON.stringify({ leg1: '4,1,124,70,65,55,2021-03-14' })],
  ]);
  globalThis.Spicetify = {
    LocalStorage: {
      get: (k) => store.get(k) ?? null,
      set: (k, v) => store.set(k, v),
      remove: (k) => store.delete(k),
    },
  };

  const migrated = await migrateLocalStorage();
  assert.equal(migrated, 1);
  assert.equal(store.has('dj-info-tracks'), false);
  const loaded = await idb.get('leg1');
  assert.equal(loaded.release_date, '2021');
  assert.equal(loaded.tempo, 124);
});

test('clearAllCache empties memory, negative cache, IDB, and invokes registered clear hooks', async (t) => {
  const prevIdb = globalThis.indexedDB;
  t.after(() => {
    idb.reset();
    globalThis.indexedDB = prevIdb;
  });

  idb.reset();
  globalThis.indexedDB = createFakeIndexedDB();

  let hookCalls = 0;
  const unhook = onCacheCleared(() => {
    hookCalls += 1;
  });
  t.after(unhook);

  trackDb.x1 = { v: 3, tempo: 128 };
  setNegativeMiss('negX');
  await idb.setMany([{ id: 'x1', val: { v: 3, tempo: 128 } }]);

  await clearAllCache();
  assert.equal(trackDb.x1, undefined);
  assert.equal(hasActiveNegativeMiss('negX'), false);
  assert.equal(await idb.get('x1'), null);
  assert.equal(hookCalls, 1);
});

test('config bumps monotonic version, validates downloadFormat, and preserves bridge on default reset', (t) => {
  const prevSpicetify = globalThis.Spicetify;
  t.after(() => {
    globalThis.Spicetify = prevSpicetify;
  });

  const store = new Map();
  globalThis.Spicetify = {
    LocalStorage: {
      get: (k) => store.get(k) ?? null,
      set: (k, v) => store.set(k, v),
      remove: (k) => store.delete(k),
    },
  };

  store.set(
    'crate-config',
    JSON.stringify({
      endpoint: 'https://host.ts.net:8446///',
      token: 'secret-token',
      downloadFormat: 'aiff',
      columnWidth: 999,
      playlist: 'not-a-bool',
    }),
  );

  const v0 = getConfigVersion();
  loadConfig();
  const v1 = getConfigVersion();
  assert.ok(v1 > v0);
  assert.equal(CONFIG.endpoint, 'https://host.ts.net:8446');
  assert.equal(CONFIG.token, 'secret-token');
  assert.equal(CONFIG.downloadFormat, 'aiff');
  assert.equal(CONFIG.columnWidth, 400);
  assert.equal(CONFIG.playlist, DEFAULTS.playlist);

  CONFIG.bpm = false;
  saveConfig();
  const v2 = getConfigVersion();
  assert.ok(v2 > v1);

  // Default reset restores display preferences and keeps the whole Downloads section.
  resetConfig();
  const v3 = getConfigVersion();
  assert.ok(v3 > v2);
  assert.equal(CONFIG.bpm, true);
  assert.equal(CONFIG.downloadFormat, 'aiff');
  assert.equal(CONFIG.endpoint, 'https://host.ts.net:8446');
  assert.equal(CONFIG.token, 'secret-token');

  // Explicit full reset clears the Downloads section too.
  resetConfig({ keepBridge: false });
  assert.equal(CONFIG.downloadFormat, 'flac');
  assert.equal(CONFIG.endpoint, '');
  assert.equal(CONFIG.token, '');
});

test('dom el() helper builds element with className and textContent', (t) => {
  const prevDoc = globalThis.document;
  t.after(() => {
    globalThis.document = prevDoc;
  });

  globalThis.document = {
    createElement: (tag) => ({ tagName: tag.toUpperCase(), className: '', textContent: '' }),
  };

  const node = el('span', 'crate-pill', '8A');
  assert.deepEqual(node, { tagName: 'SPAN', className: 'crate-pill', textContent: '8A' });
});

test('initTrackDb preloads cached IndexedDB tracks and unexpired misses into memory on startup', async (t) => {
  const prevIdb = globalThis.indexedDB;
  const prevSpicetify = globalThis.Spicetify;
  t.after(async () => {
    await clearAllCache();
    idb.reset();
    globalThis.indexedDB = prevIdb;
    globalThis.Spicetify = prevSpicetify;
  });

  idb.reset();
  await clearAllCache();
  globalThis.Spicetify = { LocalStorage: { get: () => null, remove: () => {} } };

  const now = Date.now();
  const rows = new Map([
    [
      'pre1',
      {
        id: 'pre1',
        val: {
          v: CACHE_SCHEMA_VERSION,
          source: 'audio-attributes-v2',
          key: 2,
          mode: 0,
          tempo: 128,
        },
      },
    ],
    ['negPre', { id: 'negPre', val: { v: CACHE_SCHEMA_VERSION, source: 'none', fetchedAt: now } }],
  ]);
  globalThis.indexedDB = createFakeIndexedDB({
    databases: {
      [DB_NAME]: {
        tracks: { keyPath: 'id', rows },
        meta: {
          keyPath: 'key',
          rows: new Map([['migrated-dj-info-idb', { key: 'migrated-dj-info-idb', done: true }]]),
        },
      },
    },
  });

  await initTrackDb();
  assert.equal(trackDb.pre1?.key, 2);
  assert.equal(trackDb.pre1?.mode, 0);
  assert.equal(trackDb.pre1?.tempo, 128);
  assert.equal(hasActiveNegativeMiss('negPre', now + 1000), true);
});
