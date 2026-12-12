/**
 * Track metadata cache (v3): bounded LRU memory cache, 24h negative-miss cache, and resilient
 * IndexedDB persistence (`crate-tracks`) with one-time migration from legacy `dj-info-idb` and
 * `dj-info-tracks` LocalStorage.
 */

// 4: key and tempo now come from AUDIO_ATTRIBUTES_V2 first, so v3 records re-resolve once.
// 5: the reading that lost is kept (`altKey`, `altMode`, `altTempo`) and tempo is stored to one
// decimal, so v4 records re-resolve once. Until they have, an old record is still shown as it is.
// 6: AUDIO_ATTRIBUTES_V2 protobuf `MODE_MINOR` (1) / `MODE_MAJOR` (2) decoding fixed so minor
// keys cached as parallel major in v5 re-resolve cleanly once.
export const CACHE_SCHEMA_VERSION = 6;
export const NEGATIVE_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_MEMORY_ENTRIES = 5000;
export const DB_NAME = 'crate-tracks';
export const LEGACY_DB_NAME = 'dj-info-idb';

const TRACKS_STORE = 'tracks';
const META_STORE = 'meta';
const MIGRATED_IDB_KEY = 'migrated-dj-info-idb';

function scalePercent(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(100 * value) : null;
}

function roundOneDecimal(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(10 * n) / 10 : null;
}

/**
 * Tempo as it is stored: one decimal place, or null when there is none. 127.6 and 128 are different
 * places on a pitch fader, so the whole number is a display choice and not what is kept.
 */
export function roundTempo(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  const rounded = Math.round(value * 10) / 10;
  return rounded > 0 ? rounded : null;
}

function extractYear(releaseDate) {
  if (releaseDate == null) return '';
  const year = String(releaseDate).trim().split('-')[0];
  return /^\d{4}$/.test(year) ? year : '';
}

export class DjTrackInfo {
  static fromQueries(res, resTrack: any = {}) {
    return {
      v: CACHE_SCHEMA_VERSION,
      source: 'audio-features',
      fetchedAt: Date.now(),
      key: Number.isInteger(res.key) ? res.key : -1,
      mode: res.mode === 0 || res.mode === 1 ? res.mode : -1,
      tempo: roundTempo(res.tempo),
      energy: scalePercent(res.energy),
      danceability: scalePercent(res.danceability),
      acousticness: scalePercent(res.acousticness),
      instrumentalness: scalePercent(res.instrumentalness),
      liveness: scalePercent(res.liveness),
      loudness: roundOneDecimal(res.loudness),
      speechiness: scalePercent(res.speechiness),
      valence: scalePercent(res.valence),
      time_signature:
        Number.isInteger(res.time_signature) && res.time_signature > 0 ? res.time_signature : null,
      popularity: Number.isFinite(resTrack?.popularity) ? resTrack.popularity : undefined,
      release_date: extractYear(resTrack?.release_date),
      isrc: resTrack?.isrc ?? null,
      duration_ms:
        Number.isFinite(resTrack?.duration_ms) && resTrack.duration_ms > 0
          ? resTrack.duration_ms
          : null,
    };
  }
}

export function isNegativeMiss(info) {
  return Boolean(info && info.source === 'none');
}

export function isNegativeExpired(info, now: any = Date.now()) {
  if (!isNegativeMiss(info)) return false;
  return !Number.isFinite(info.fetchedAt) || now - info.fetchedAt >= NEGATIVE_TTL_MS;
}

// --- Bounded LRU in-memory caches ---

let maxMemoryEntries = MAX_MEMORY_ENTRIES;
const memoryMap = new Map();
const negativeMap = new Map();
const cacheClearHooks = new Set<() => void>();

function touchLru(map, key, value) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > maxMemoryEntries) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function readLru(map, key) {
  if (!map.has(key)) return undefined;
  const value = map.get(key);
  // Skip delete+reinsert churn while well under the memory cap (keep exact LRU for small caps).
  if (maxMemoryEntries <= 32 || map.size >= Math.floor(maxMemoryEntries * 0.75)) {
    map.delete(key);
    map.set(key, value);
  }
  return value;
}

export function getMemoryCacheSize() {
  return memoryMap.size;
}

export function setMemoryCacheLimit(limit) {
  const n = Math.max(1, Math.floor(Number(limit) || MAX_MEMORY_ENTRIES));
  maxMemoryEntries = n;
  while (memoryMap.size > maxMemoryEntries) {
    const oldest = memoryMap.keys().next().value;
    if (oldest === undefined) break;
    memoryMap.delete(oldest);
  }
  while (negativeMap.size > maxMemoryEntries) {
    const oldest = negativeMap.keys().next().value;
    if (oldest === undefined) break;
    negativeMap.delete(oldest);
  }
}

export function setNegativeMiss(id, entry: any = {}) {
  if (!id) return;
  const record = {
    v: CACHE_SCHEMA_VERSION,
    source: 'none',
    fetchedAt: Number.isFinite(entry.fetchedAt) ? entry.fetchedAt : Date.now(),
    popularity: entry.popularity,
    release_date: entry.release_date ?? '',
    isrc: entry.isrc ?? null,
    duration_ms: entry.duration_ms ?? null,
  };
  touchLru(negativeMap, id, record);
  return record;
}

export function getNegativeMiss(id, now: any = Date.now()) {
  const entry = readLru(negativeMap, id);
  if (!entry) return null;
  if (isNegativeExpired(entry, now)) {
    negativeMap.delete(id);
    return null;
  }
  return entry;
}

export function hasActiveNegativeMiss(id, now: any = Date.now()) {
  return getNegativeMiss(id, now) !== null;
}

export function clearNegativeMiss(id) {
  negativeMap.delete(id);
}

/**
 * Backwards-compatible `trackDb[id]` object backed by a bounded LRU Map.
 * Existing UI/tracklist/setbuilder code reads and writes `trackDb[id]` directly.
 */
export const trackDb = new Proxy(Object.create(null), {
  get(_target, prop) {
    if (typeof prop !== 'string') return undefined;
    return readLru(memoryMap, prop);
  },
  set(_target, prop, value) {
    if (typeof prop !== 'string') return true;
    if (value == null) {
      memoryMap.delete(prop);
      return true;
    }
    negativeMap.delete(prop);
    touchLru(memoryMap, prop, value);
    return true;
  },
  deleteProperty(_target, prop) {
    if (typeof prop === 'string') memoryMap.delete(prop);
    return true;
  },
  has(_target, prop) {
    return typeof prop === 'string' && memoryMap.has(prop);
  },
  ownKeys() {
    return Array.from(memoryMap.keys());
  },
  getOwnPropertyDescriptor(_target, prop) {
    if (typeof prop !== 'string' || !memoryMap.has(prop)) return undefined;
    return {
      enumerable: true,
      configurable: true,
      writable: true,
      value: memoryMap.get(prop),
    };
  },
});

export function onCacheCleared(fn) {
  if (typeof fn === 'function') cacheClearHooks.add(fn);
  return () => cacheClearHooks.delete(fn);
}

// --- Resilient IndexedDB wrapper ---

function openDatabase(name, version, onUpgrade?) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    let request;
    try {
      request = version == null ? indexedDB.open(name) : indexedDB.open(name, version);
    } catch (error) {
      reject(error);
      return;
    }

    if (onUpgrade) {
      request.onupgradeneeded = (event) => {
        try {
          onUpgrade(event.target.result, event);
        } catch (error) {
          reject(error);
        }
      };
    }

    request.onsuccess = (event) => resolve(event.target.result);
    request.onerror = (event) => reject(event?.target?.error || event);
    request.onblocked = () => reject(new Error(`IndexedDB open blocked for ${name}`));
  });
}

async function ensureDb() {
  if (typeof indexedDB === 'undefined') return null;
  if (idb.db) return idb.db;
  try {
    await idb.init();
    return idb.db;
  } catch {
    return null;
  }
}

export const idb = {
  db: null,
  initPromise: null,
  reset: () => {
    try {
      idb.db?.close?.();
    } catch {
      // Ignore close errors during reset.
    }
    idb.db = null;
    idb.initPromise = null;
  },
  isAvailable: async () => (await ensureDb()) !== null,
  init: () => {
    if (idb.db) return Promise.resolve();
    if (idb.initPromise) return idb.initPromise;

    idb.initPromise = openDatabase(DB_NAME, 1, (db) => {
      if (!db.objectStoreNames.contains(TRACKS_STORE)) {
        db.createObjectStore(TRACKS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
    })
      .then((db) => {
        idb.db = db;
        db.onversionchange = () => {
          try {
            db.close();
          } catch {
            // Ignore close errors.
          }
          idb.db = null;
          idb.initPromise = null;
        };
        db.onclose = () => {
          idb.db = null;
          idb.initPromise = null;
        };
      })
      .catch((error) => {
        // Clear initPromise so a transient failure never permanently bricks future reads/writes.
        idb.db = null;
        idb.initPromise = null;
        console.warn('Diaton: IndexedDB init failed, falling back to memory cache', error);
        throw error;
      });

    return idb.initPromise;
  },
  clear: async () => {
    const db = await ensureDb();
    if (!db) return;
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction([TRACKS_STORE], 'readwrite');
        const store = transaction.objectStore(TRACKS_STORE);
        const request = store.clear();
        request.onsuccess = () => resolve();
        request.onerror = (e) => reject(e?.target?.error || e);
        transaction.onabort = (e) => reject(e?.target?.error || new Error('IDB clear aborted'));
      });
    } catch (error) {
      console.warn('Diaton: IndexedDB clear failed', error);
      idb.reset();
    }
  },
  get: async (id) => {
    const db = await ensureDb();
    if (!db) return null;
    try {
      return await new Promise((resolve) => {
        const transaction = db.transaction([TRACKS_STORE], 'readonly');
        const store = transaction.objectStore(TRACKS_STORE);
        const request = store.get(id);
        request.onsuccess = () => resolve(request.result?.val || null);
        request.onerror = () => resolve(null);
        transaction.onabort = () => resolve(null);
      });
    } catch (error) {
      console.warn('Diaton: IndexedDB get failed', error);
      idb.reset();
      return null;
    }
  },
  getMany: async (ids) => {
    if (!ids?.length) return [];
    const db = await ensureDb();
    if (!db) return [];
    try {
      return await new Promise((resolve) => {
        const transaction = db.transaction([TRACKS_STORE], 'readonly');
        const store = transaction.objectStore(TRACKS_STORE);
        const results = [];
        let completed = 0;
        let settled = false;

        const finish = () => {
          if (settled) return;
          settled = true;
          resolve(results);
        };

        transaction.onabort = finish;
        transaction.onerror = finish;

        ids.forEach((id) => {
          const request = store.get(id);
          request.onsuccess = () => {
            if (request.result?.val) results.push({ id, val: request.result.val });
            completed += 1;
            if (completed === ids.length) finish();
          };
          request.onerror = () => {
            completed += 1;
            if (completed === ids.length) finish();
          };
        });
      });
    } catch (error) {
      console.warn('Diaton: IndexedDB getMany failed', error);
      idb.reset();
      return [];
    }
  },
  setMany: async (items) => {
    if (!items?.length) return true;
    const db = await ensureDb();
    if (!db) return false;
    try {
      return await new Promise((resolve) => {
        const transaction = db.transaction([TRACKS_STORE], 'readwrite');
        const store = transaction.objectStore(TRACKS_STORE);
        items.forEach((item) => store.put({ id: item.id, val: item.val }));
        transaction.oncomplete = () => resolve(true);
        transaction.onerror = () => resolve(false);
        transaction.onabort = () => resolve(false);
      });
    } catch (error) {
      console.warn('Diaton: IndexedDB setMany failed', error);
      idb.reset();
      return false;
    }
  },
  deleteMany: async (ids) => {
    if (!ids?.length) return true;
    const db = await ensureDb();
    if (!db) return false;
    try {
      return await new Promise((resolve) => {
        const transaction = db.transaction([TRACKS_STORE], 'readwrite');
        const store = transaction.objectStore(TRACKS_STORE);
        ids.forEach((id) => store.delete(id));
        transaction.oncomplete = () => resolve(true);
        transaction.onerror = () => resolve(false);
        transaction.onabort = () => resolve(false);
      });
    } catch (error) {
      console.warn('Diaton: IndexedDB deleteMany failed', error);
      idb.reset();
      return false;
    }
  },
  getMeta: async (key) => {
    const db = await ensureDb();
    if (!db || !db.objectStoreNames.contains(META_STORE)) return null;
    try {
      return await new Promise((resolve) => {
        const transaction = db.transaction([META_STORE], 'readonly');
        const request = transaction.objectStore(META_STORE).get(key);
        request.onsuccess = () => resolve(request.result ?? null);
        request.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  },
  setMeta: async (key, value) => {
    const db = await ensureDb();
    if (!db || !db.objectStoreNames.contains(META_STORE)) return false;
    try {
      return await new Promise((resolve) => {
        const transaction = db.transaction([META_STORE], 'readwrite');
        transaction.objectStore(META_STORE).put({ key, ...value });
        transaction.oncomplete = () => resolve(true);
        transaction.onerror = () => resolve(false);
        transaction.onabort = () => resolve(false);
      });
    } catch {
      return false;
    }
  },
  preload: async () => {
    const db = await ensureDb();
    if (!db || !db.objectStoreNames.contains(TRACKS_STORE)) return 0;
    try {
      const records: any[] = await new Promise((resolve) => {
        const transaction = db.transaction([TRACKS_STORE], 'readonly');
        const store = transaction.objectStore(TRACKS_STORE);
        if (typeof store.getAll !== 'function') {
          resolve([]);
          return;
        }
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => resolve([]);
        transaction.onabort = () => resolve([]);
      });
      const now = Date.now();
      let loaded = 0;
      for (const item of records) {
        const id = item?.id;
        const val = item?.val;
        if (!id || !val || typeof val !== 'object') continue;
        if (isNegativeMiss(val)) {
          if (
            !isNegativeExpired(val, now) &&
            negativeMap.size < maxMemoryEntries &&
            !negativeMap.has(id) &&
            !memoryMap.has(id)
          ) {
            touchLru(negativeMap, id, val);
          }
          continue;
        }
        if (memoryMap.size < maxMemoryEntries && !memoryMap.has(id)) {
          negativeMap.delete(id);
          touchLru(memoryMap, id, val);
          loaded += 1;
        }
      }
      return loaded;
    } catch (error) {
      console.warn('Diaton: IndexedDB preload failed', error);
      return 0;
    }
  },
};

/** One-time migration from legacy `'dj-info-idb'` into `'crate-tracks'`. */
export async function migrateLegacyIdb() {
  if (typeof indexedDB === 'undefined') return 0;
  const db = await ensureDb();
  if (!db) return 0;

  const marker: any = await idb.getMeta(MIGRATED_IDB_KEY);
  if (marker?.done) return 0;

  if (typeof indexedDB.databases === 'function') {
    try {
      const existingDbs = await indexedDB.databases();
      const hasLegacy = existingDbs.some((entry) => entry?.name === LEGACY_DB_NAME);
      if (!hasLegacy) {
        await idb.setMeta(MIGRATED_IDB_KEY, { done: true, migratedAt: Date.now(), count: 0 });
        return 0;
      }
    } catch {
      // Proceed with direct open check below.
    }
  }

  let legacyDb = null;
  try {
    legacyDb = await openDatabase(LEGACY_DB_NAME, undefined);
    if (!legacyDb.objectStoreNames.contains(TRACKS_STORE)) {
      legacyDb.close();
      legacyDb = null;
      try {
        indexedDB.deleteDatabase?.(LEGACY_DB_NAME);
      } catch {
        // Ignore deletion failure.
      }
      await idb.setMeta(MIGRATED_IDB_KEY, { done: true, migratedAt: Date.now(), count: 0 });
      return 0;
    }

    const records: any[] = await new Promise((resolve, reject) => {
      const tx = legacyDb.transaction([TRACKS_STORE], 'readonly');
      const store = tx.objectStore(TRACKS_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = (e) => reject(e?.target?.error || e);
    });

    const itemsToCopy = records
      .filter((record) => record && record.id && record.val)
      .map((record) => ({ id: record.id, val: record.val }));

    if (itemsToCopy.length > 0) {
      const written = await idb.setMany(itemsToCopy);
      if (!written) return 0;
    }

    await idb.setMeta(MIGRATED_IDB_KEY, {
      done: true,
      migratedAt: Date.now(),
      count: itemsToCopy.length,
    });
    return itemsToCopy.length;
  } catch (error) {
    console.warn('Diaton: legacy IndexedDB migration failed', error);
    return 0;
  } finally {
    try {
      legacyDb?.close?.();
    } catch {
      // Ignore close error.
    }
  }
}

function parseLegacyLocalEntry(entry: unknown) {
  if (typeof entry === 'string') {
    const cols = entry.split(',');
    const toNum = (idx: number) =>
      cols[idx] === '' || cols[idx] == null ? null : Number(cols[idx]);
    return {
      key: toNum(0),
      mode: toNum(1),
      tempo: toNum(2),
      energy: toNum(3),
      danceability: toNum(4),
      popularity: toNum(5),
      release_date: extractYear(cols[6]),
    };
  }
  if (entry && typeof entry === 'object') {
    const record = entry as Record<string, any>;
    return { ...record, release_date: extractYear(record.release_date) };
  }
  return null;
}

export async function migrateLocalStorage() {
  const legacyKey = 'dj-info-tracks';
  const payload = Spicetify?.LocalStorage?.get?.(legacyKey);
  if (!payload) return 0;

  try {
    const parsed = JSON.parse(payload) as Record<string, unknown>;
    const batch = Object.entries(parsed)
      .map(([id, raw]) => ({ id, val: parseLegacyLocalEntry(raw) }))
      .filter((row): row is { id: string; val: NonNullable<typeof row.val> } => row.val !== null);

    if (batch.length > 0 && !(await idb.setMany(batch))) return 0;

    Spicetify?.LocalStorage?.remove?.(legacyKey);
    return batch.length;
  } catch (err) {
    console.error('Diaton: local storage migration failed', err);
    return 0;
  }
}

export function cleanupOldStorage() {
  // Known pre-Diaton keys can always be removed directly through Spicetify.LocalStorage.
  const explicitLegacy = ['dj-info-config', 'tiddl-dl-config'];
  for (const key of explicitLegacy) {
    try {
      if (Spicetify?.LocalStorage?.get?.(key) != null) {
        Spicetify.LocalStorage.remove(key);
      }
    } catch {
      // Ignore removal errors.
    }
  }

  // Spicetify.LocalStorage does not expose `.length`/`.key(i)`; inspect standard
  // `localStorage` when available to clean up old `djinfo-*` per-track keys.
  const storage: any =
    typeof globalThis.localStorage !== 'undefined' &&
    typeof globalThis.localStorage.key === 'function'
      ? globalThis.localStorage
      : typeof (Spicetify?.LocalStorage as any)?.key === 'function'
        ? (Spicetify.LocalStorage as any)
        : null;

  if (!storage || !Number.isFinite(storage.length)) return;

  const keysToRemove = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (typeof key === 'string' && key.startsWith('djinfo-') && key !== 'dj-info-tracks') {
      keysToRemove.push(key);
    }
  }
  keysToRemove.forEach((key) => {
    try {
      Spicetify?.LocalStorage?.remove?.(key);
      storage.removeItem?.(key);
    } catch {
      // Ignore removal errors.
    }
  });
}

export function initTrackDb() {
  cleanupOldStorage();
  return idb
    .init()
    .then(() => idb.preload())
    .then(() => migrateLegacyIdb())
    .then(() => migrateLocalStorage())
    .catch((error) => {
      console.warn('Diaton: track DB initialization completed in memory-only mode', error);
    });
}

export async function clearAllCache() {
  memoryMap.clear();
  negativeMap.clear();
  await idb.clear();
  for (const hook of cacheClearHooks) {
    try {
      hook();
    } catch (error) {
      console.warn('Diaton: cache clear hook failed', error);
    }
  }
}
