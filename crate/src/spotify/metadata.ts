/**
 * Track metadata fetcher: audio-features + extended-metadata (kind 10) + AUDIO_ATTRIBUTES_V2 (kind 222).
 *
 * Key resilience guarantees:
 * - Session circuit breaker on `audio-features` (401/403/404/429): skips straight to
 *   `AUDIO_ATTRIBUTES_V2` + kind-10 metadata and never fires 100 individual fallback fetches.
 * - Preserves kind-10 metadata (`popularity`, `release_date`, `isrc`, `duration_ms`) even when
 *   `audio-features` fails, and never overwrites a known valid key/tempo with `-1`/`null`.
 * - Coalesces concurrent in-flight requests per track ID across tracklist, Now Playing, and
 *   set builder.
 * - Stores v3 cache records with source provenance and 24-hour negative-miss TTL.
 */

import { decodeExtendedMetadataResponse } from './decoders.ts';
import {
  CACHE_SCHEMA_VERSION,
  DjTrackInfo,
  getNegativeMiss,
  idb,
  isNegativeExpired,
  isNegativeMiss,
  setNegativeMiss,
  trackDb,
} from '../data/trackCache.ts';
import {
  buildRequestSignal,
  getExtendedMetadata,
  getSpotifyAuthHeaders,
  parseRetryAfter,
} from './client.ts';
import { EXTENSION_KIND } from './protobuf.ts';
import { fetchAudioAttributesSingle, getAudioAttributes } from './audioAttributes.ts';

export { fetchAudioAttributesSingle };

const CHUNK_SIZE = 100;
const AUDIO_FEATURES_TIMEOUT_MS = 15_000;
const RATE_LIMIT_DEFAULT_MS = 5 * 60 * 1000;
const RATE_LIMIT_MIN_MS = 60 * 1000;
const CIRCUIT_TRIP_STATUSES = new Set([401, 403, 404, 429]);

let audioFeaturesBlockedUntil = 0;
const inFlight = new Map();

export function isAudioFeaturesCircuitOpen(now: any = Date.now()) {
  return now < audioFeaturesBlockedUntil;
}

export function resetMetadataState() {
  audioFeaturesBlockedUntil = 0;
  inFlight.clear();
}

function tripAudioFeaturesCircuit(status, retryAfterMs) {
  if (status === 429) {
    const cooldown = Math.max(retryAfterMs || RATE_LIMIT_DEFAULT_MS, RATE_LIMIT_MIN_MS);
    audioFeaturesBlockedUntil = Math.max(audioFeaturesBlockedUntil, Date.now() + cooldown);
    return;
  }
  // 401/403/404 on audio-features indicates client-level deprecation/block; hold open for session.
  audioFeaturesBlockedUntil = Number.POSITIVE_INFINITY;
}

const chunkArray = (array, size) => {
  const chunks = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
};

function hasValidKey(info) {
  return Boolean(
    info &&
    Number.isInteger(info.key) &&
    info.key >= 0 &&
    info.key <= 11 &&
    (info.mode === 0 || info.mode === 1),
  );
}

function hasValidTempo(info) {
  return Boolean(
    info && typeof info.tempo === 'number' && Number.isFinite(info.tempo) && info.tempo > 0,
  );
}

function extractYear(releaseDate) {
  if (!releaseDate) return '';
  const year = String(releaseDate).trim().split('-')[0];
  return /^\d{4}$/.test(year) ? year : '';
}

const AUDIO_FEATURE_KEYS = [
  'tempo',
  'key',
  'mode',
  'danceability',
  'energy',
  'acousticness',
  'instrumentalness',
  'liveness',
  'loudness',
  'speechiness',
  'valence',
  'time_signature',
] as const;

function normalizeFeatures(raw: any, fallbackId: string) {
  if (!raw || raw.error) return null;
  const src = raw.audio_features?.[0] ?? raw;
  if (!src || src.error) return null;

  const hasTempo = typeof src.tempo === 'number' && Number.isFinite(src.tempo) && src.tempo > 0;
  const hasKey = Number.isInteger(src.key) && src.key >= 0 && (src.mode === 0 || src.mode === 1);
  if (!hasTempo && !hasKey && src.tempo == null) return null;

  const normalized: Record<string, any> = { id: src.id ?? fallbackId };
  for (const field of AUDIO_FEATURE_KEYS) normalized[field] = src[field];
  return normalized;
}

// Spotify 1.3 fails to load remote-config-resolver, so CosmosAsync has no
// resolver for these URLs and rejects them before the request is sent.
async function authorizedGet(url, { signal }: any = {}) {
  const { signal: reqSignal, cleanup } = buildRequestSignal(signal, AUDIO_FEATURES_TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      headers: getSpotifyAuthHeaders({ Accept: 'application/json' }),
      signal: reqSignal,
    });
    if (!resp.ok) {
      const error: any = new Error(`GET ${url} failed with ${resp.status}`);
      error.status = resp.status;
      error.retryAfterMs = parseRetryAfter(resp.headers?.get?.('retry-after'));
      throw error;
    }
    return resp.json();
  } finally {
    cleanup();
  }
}

async function getFeaturesForChunk(chunk, { signal }: any = {}) {
  if (signal?.aborted || isAudioFeaturesCircuitOpen()) return [];

  try {
    const response = await authorizedGet(
      `https://spclient.wg.spotify.com/audio-attributes/v1/audio-features?ids=${chunk.join(',')}`,
      { signal },
    );
    if (Array.isArray(response?.audio_features)) {
      return response.audio_features.map((features, index) =>
        normalizeFeatures(features, chunk[index]),
      );
    }
    return [];
  } catch (error) {
    if (error?.name === 'AbortError') return [];
    if (CIRCUIT_TRIP_STATUSES.has(error?.status)) {
      tripAudioFeaturesCircuit(error.status, error.retryAfterMs);
      console.warn(
        `Diaton: audio-features returned ${error.status}; switching to AUDIO_ATTRIBUTES_V2`,
      );
      return [];
    }
    console.warn('Diaton: batch audio features request failed:', error);
    return [];
  }
}

export async function getFeatures(ids, { signal }: any = {}) {
  if (!ids?.length || isAudioFeaturesCircuitOpen()) return [];
  const chunks = chunkArray(ids, CHUNK_SIZE);
  const allFeatures = [];

  for (const chunk of chunks) {
    if (signal?.aborted || isAudioFeaturesCircuitOpen()) break;
    allFeatures.push(...(await getFeaturesForChunk(chunk, { signal })));
  }

  return allFeatures;
}

export async function getTrackFeatures(ids, { signal }: any = {}) {
  if (!ids?.length) return [];
  const chunks = chunkArray(ids, CHUNK_SIZE);
  const allMeta = [];

  for (const chunk of chunks) {
    if (signal?.aborted) break;
    const buf = await getExtendedMetadata(
      chunk.map((id) => `spotify:track:${id}`),
      EXTENSION_KIND.TRACK_V4,
      { signal },
    );
    allMeta.push(...decodeExtendedMetadataResponse(buf));
  }

  return allMeta;
}

/**
 * Schema completeness: once a track has been resolved under the current schema (from either
 * `audio-features` or `audio-attributes-v2`), it does not need to be re-fetched on every render.
 */
export function isInfoComplete(info) {
  if (!info || isNegativeMiss(info)) return false;
  if (info.v >= CACHE_SCHEMA_VERSION) {
    return info.source === 'audio-features' || info.source === 'audio-attributes-v2';
  }
  return false;
}

function mergeTrackRecord(id, existing, feature, attr, meta, now) {
  const prev = existing && !isNegativeMiss(existing) ? existing : null;

  let merged;
  if (feature) {
    merged = DjTrackInfo.fromQueries(feature, meta ?? {});
  } else if (prev) {
    merged = {
      ...prev,
      v: CACHE_SCHEMA_VERSION,
      fetchedAt: now,
    };
  } else {
    merged = {
      v: CACHE_SCHEMA_VERSION,
      source: 'none',
      fetchedAt: now,
      key: -1,
      mode: -1,
      tempo: null,
      energy: null,
      danceability: null,
      acousticness: null,
      instrumentalness: null,
      liveness: null,
      loudness: null,
      speechiness: null,
      valence: null,
      time_signature: null,
      popularity: undefined,
      release_date: '',
      isrc: null,
      duration_ms: null,
    };
  }

  // Never overwrite a previously known valid key or tempo with missing/-1 values.
  if (!hasValidKey(merged) && hasValidKey(prev)) {
    merged.key = prev.key;
    merged.mode = prev.mode;
    if (prev.keySource) merged.keySource = prev.keySource;
  }
  if (!hasValidTempo(merged) && hasValidTempo(prev)) {
    merged.tempo = prev.tempo;
    if (prev.tempoSource) merged.tempoSource = prev.tempoSource;
  }

  // AUDIO_ATTRIBUTES_V2 is Spotify's current analysis, the key and BPM its own Mix view shows, so it
  // wins wherever it has a value. audio-features (the Echo Nest-era endpoint) disagreed with it on
  // most tracks, and fills in only what it lacks, along with energy and the other descriptors.
  let usedAttributes = false;
  if (attr) {
    if (hasValidKey(attr)) {
      merged.key = attr.key;
      merged.mode = attr.mode;
      merged.keySource = 'attributes';
      usedAttributes = true;
    }
    if (hasValidTempo(attr)) {
      merged.tempo = Math.round(attr.tempo);
      merged.tempoSource = 'attributes';
      usedAttributes = true;
    }
  }

  // Always preserve kind-10 metadata even when audio-features failed.
  if (meta) {
    if (Number.isFinite(meta.popularity)) merged.popularity = meta.popularity;
    const year = extractYear(meta.release_date);
    if (year) merged.release_date = year;
    if (meta.isrc) merged.isrc = meta.isrc;
    if (Number.isFinite(meta.duration_ms) && meta.duration_ms > 0) {
      merged.duration_ms = meta.duration_ms;
    }
  }

  // Assign final source provenance.
  const hasAnalysis = hasValidKey(merged) || hasValidTempo(merged);
  if (usedAttributes || (!feature && prev?.source === 'audio-attributes-v2' && hasAnalysis)) {
    merged.source = 'audio-attributes-v2';
  } else if (feature && hasAnalysis) {
    merged.source = 'audio-features';
  } else if (prev?.source === 'audio-features' && hasAnalysis) {
    merged.source = 'audio-features';
  } else if (hasAnalysis) {
    merged.source = prev?.source || 'audio-features';
  } else {
    merged.source = 'none';
  }

  merged.v = CACHE_SCHEMA_VERSION;
  merged.fetchedAt = now;
  return merged;
}

async function fetchNetworkBatch(idsToFetch, { signal }: any = {}) {
  if (!idsToFetch.length || signal?.aborted) return;

  // All three at once: Spotify's mixing data for key and tempo, audio-features for the descriptors
  // (energy, danceability...) and as a fallback, kind-10 metadata for ISRC, year and popularity.
  const [featuresOutcome, metadataOutcome, attributesOutcome] = await Promise.allSettled([
    getFeatures(idsToFetch, { signal }),
    getTrackFeatures(idsToFetch, { signal }),
    getAudioAttributes(idsToFetch, { signal }),
  ]);

  if (signal?.aborted) return;

  const featuresById = new Map();
  if (featuresOutcome.status === 'fulfilled' && Array.isArray(featuresOutcome.value)) {
    for (const track of featuresOutcome.value) {
      if (track?.id) featuresById.set(track.id, track);
    }
  }

  const metaById = new Map();
  if (metadataOutcome.status === 'fulfilled' && Array.isArray(metadataOutcome.value)) {
    for (const detail of metadataOutcome.value) {
      if (detail?.id) metaById.set(detail.id, detail);
    }
  }

  const attrById = new Map();
  if (attributesOutcome.status === 'fulfilled' && Array.isArray(attributesOutcome.value)) {
    for (const entry of attributesOutcome.value) {
      if (entry?.id) attrById.set(entry.id, entry);
    }
  }

  if (signal?.aborted) return;

  const now = Date.now();
  const idbUpdates = [];

  for (const id of idsToFetch) {
    const merged = mergeTrackRecord(
      id,
      trackDb[id],
      featuresById.get(id) ?? null,
      attrById.get(id) ?? null,
      metaById.get(id) ?? null,
      now,
    );

    if (merged.source === 'none') {
      const negative = setNegativeMiss(id, merged);
      idbUpdates.push({ id, val: negative });
    } else {
      trackDb[id] = merged;
      idbUpdates.push({ id, val: merged });
    }
  }

  if (idbUpdates.length > 0) {
    await idb.setMany(idbUpdates);
  }
}

export async function getTrackInfoBatch(ids, { signal }: any = {}) {
  if (!ids?.length) return [];

  const uniqueIds: any[] = Array.from(new Set(ids.filter(Boolean)));
  const now = Date.now();

  // 1. Identify IDs not satisfied in memory (neither complete in trackDb nor active negative miss).
  const needsIdb = uniqueIds.filter((id) => {
    if (isInfoComplete(trackDb[id])) return false;
    if (getNegativeMiss(id, now)) return false;
    if (inFlight.has(id)) return false;
    return true;
  });

  // 2. Hydrate from IndexedDB.
  if (needsIdb.length > 0 && !signal?.aborted) {
    const fromIdb: any = await idb.getMany(needsIdb);
    for (const item of fromIdb) {
      if (isNegativeMiss(item.val)) {
        if (!isNegativeExpired(item.val, now)) {
          setNegativeMiss(item.id, item.val);
        }
      } else if (isInfoComplete(item.val) || !trackDb[item.id]) {
        trackDb[item.id] = item.val;
      }
    }
  }

  // 3. Split remaining work into already-in-flight IDs vs fresh IDs to fetch now.
  const waitingOn = [];
  const idsToFetch = [];

  for (const id of uniqueIds) {
    if (isInfoComplete(trackDb[id])) continue;
    if (getNegativeMiss(id, now)) continue;
    const existingFlight = inFlight.get(id);
    if (existingFlight) {
      waitingOn.push(existingFlight);
    } else {
      idsToFetch.push(id);
    }
  }

  // 4. Launch coalesced network fetch for fresh IDs.
  if (idsToFetch.length > 0 && !signal?.aborted) {
    const batchPromise = (async () => {
      try {
        await fetchNetworkBatch(idsToFetch, { signal });
      } catch (error) {
        if (error?.name !== 'AbortError') {
          console.error('Diaton: Error fetching batch track info:', error);
        }
      } finally {
        for (const id of idsToFetch) inFlight.delete(id);
      }
    })();

    for (const id of idsToFetch) {
      inFlight.set(id, batchPromise);
    }
    waitingOn.push(batchPromise);
  }

  if (waitingOn.length > 0) {
    await Promise.allSettled(waitingOn);
  }

  return ids.map((id) => trackDb[id] ?? null);
}

export async function getTrackInfo(id, { signal }: any = {}) {
  if (!id) return null;
  if (isInfoComplete(trackDb[id])) return trackDb[id];
  if (getNegativeMiss(id)) return null;

  const [info] = await getTrackInfoBatch([id], { signal });
  return info ?? null;
}

/**
 * Lazy single-track source comparison for the key popover: checks `AUDIO_ATTRIBUTES_V2` on demand
 * and reports whether it agrees with the cached key/tempo.
 */
export async function getTrackSourceComparison(id, { signal }: any = {}) {
  if (!id) return null;
  const cached = trackDb[id] ?? null;
  const attributes = await fetchAudioAttributesSingle(id, { signal });
  const keyMatches =
    cached && attributes && hasValidKey(cached) && hasValidKey(attributes)
      ? cached.key === attributes.key && cached.mode === attributes.mode
      : null;
  const tempoDiff =
    cached && attributes && hasValidTempo(cached) && hasValidTempo(attributes)
      ? Math.abs(Math.round(cached.tempo) - Math.round(attributes.tempo))
      : null;

  return {
    id,
    cached,
    attributes,
    keyMatches,
    tempoDiff,
  };
}
