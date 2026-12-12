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
 * - Tells "Spotify has no analysis" from "the request failed": only the first is cached as a miss,
 *   and a record resolved while a source was unreachable is marked partial and fetched again.
 */

import { decodeExtendedMetadataResponse } from './decoders.ts';
import {
  CACHE_SCHEMA_VERSION,
  DjTrackInfo,
  getNegativeMiss,
  idb,
  isNegativeExpired,
  isNegativeMiss,
  roundTempo,
  setNegativeMiss,
  trackDb,
} from '../data/trackCache.ts';
import {
  buildRequestSignal,
  getExtendedMetadata,
  getSpotifyAuthHeaders,
  parseRetryAfter,
  resetExtendedMetadataBackoff,
} from './client.ts';
import { EXTENSION_KIND } from './protobuf.ts';
import { recordSourceError, recordSourceOk } from '../data/health.ts';
import { fetchAudioAttributesSingle, getAudioAttributesDetailed } from './audioAttributes.ts';

export { fetchAudioAttributesSingle };

const CHUNK_SIZE = 100;
const AUDIO_FEATURES_TIMEOUT_MS = 15_000;
const RATE_LIMIT_DEFAULT_MS = 5 * 60 * 1000;
const RATE_LIMIT_MIN_MS = 60 * 1000;
// A 401 is a token that expired mid-request; the client renews it within seconds.
const AUTH_RETRY_MS = 60 * 1000;
// How long a partial record is trusted before the missing source is asked again.
export const PARTIAL_RETRY_MS = 10 * 60 * 1000;
const CIRCUIT_TRIP_STATUSES = new Set([401, 403, 404, 429]);

let audioFeaturesBlockedUntil = 0;
const inFlight = new Map();
let warnedPersistFailed = false;

export function isAudioFeaturesCircuitOpen(now: any = Date.now()) {
  return now < audioFeaturesBlockedUntil;
}

export function resetMetadataState() {
  audioFeaturesBlockedUntil = 0;
  inFlight.clear();
  warnedPersistFailed = false;
  resetExtendedMetadataBackoff();
}

/** Write records through to IndexedDB. A failure costs only persistence, so it is said once. */
async function persistRecords(items) {
  if (await idb.setMany(items)) return;
  if (warnedPersistFailed) return;
  warnedPersistFailed = true;
  console.warn(
    'Diaton: could not save track data to IndexedDB; it is kept in memory for this session only',
  );
}

function tripAudioFeaturesCircuit(status, retryAfterMs) {
  if (status === 429) {
    const cooldown = Math.max(retryAfterMs || RATE_LIMIT_DEFAULT_MS, RATE_LIMIT_MIN_MS);
    audioFeaturesBlockedUntil = Math.max(audioFeaturesBlockedUntil, Date.now() + cooldown);
    return;
  }
  if (status === 401) {
    audioFeaturesBlockedUntil = Math.max(audioFeaturesBlockedUntil, Date.now() + AUTH_RETRY_MS);
    return;
  }
  // 403/404 on audio-features indicates client-level deprecation/block; hold open for session.
  audioFeaturesBlockedUntil = Number.POSITIVE_INFINITY;
}

/** The endpoint is gone for this session, so waiting for it would never end. */
function isAudioFeaturesGone() {
  return audioFeaturesBlockedUntil === Number.POSITIVE_INFINITY;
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

/**
 * One chunk of audio-features. `answered` is false when the endpoint could not be asked or did not
 * reply, which is not the same as replying that it has nothing: the caller must not cache that.
 */
async function getFeaturesForChunk(chunk, { signal }: any = {}) {
  if (signal?.aborted) return { features: [], answered: false };
  if (isAudioFeaturesCircuitOpen()) return { features: [], answered: isAudioFeaturesGone() };

  try {
    const response = await authorizedGet(
      `https://spclient.wg.spotify.com/audio-attributes/v1/audio-features?ids=${chunk.join(',')}`,
      { signal },
    );
    recordSourceOk('audioFeatures');
    if (Array.isArray(response?.audio_features)) {
      return {
        features: response.audio_features.map((features, index) =>
          normalizeFeatures(features, chunk[index]),
        ),
        answered: true,
      };
    }
    return { features: [], answered: true };
  } catch (error) {
    if (error?.name === 'AbortError') return { features: [], answered: false };
    if (CIRCUIT_TRIP_STATUSES.has(error?.status)) {
      tripAudioFeaturesCircuit(error.status, error.retryAfterMs);
      recordSourceError('audioFeatures', error, audioFeaturesBlockedUntil);
      console.warn(
        `Diaton: audio-features returned ${error.status}; switching to AUDIO_ATTRIBUTES_V2`,
      );
      return { features: [], answered: isAudioFeaturesGone() };
    }
    recordSourceError('audioFeatures', error);
    console.warn('Diaton: batch audio features request failed:', error);
    return { features: [], answered: false };
  }
}

/** audio-features for `ids`, plus the ids the endpoint never answered for. */
export async function getFeaturesDetailed(ids, { signal }: any = {}) {
  const features = [];
  const unanswered = new Set<string>();
  if (!ids?.length) return { features, unanswered };

  for (const chunk of chunkArray(ids, CHUNK_SIZE)) {
    const result = await getFeaturesForChunk(chunk, { signal });
    features.push(...result.features);
    if (!result.answered) for (const id of chunk) unanswered.add(id);
  }

  return { features, unanswered };
}

export async function getFeatures(ids, { signal }: any = {}) {
  return (await getFeaturesDetailed(ids, { signal })).features;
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
 * A partial record is the exception: it is complete only until `PARTIAL_RETRY_MS` has passed.
 */
export function isInfoComplete(info, now: number = Date.now()) {
  if (!info || isNegativeMiss(info)) return false;
  // Resolved while a source was unreachable: good enough to show, but worth asking again later.
  if (info.partial && !(now - info.fetchedAt < PARTIAL_RETRY_MS)) return false;
  if (info.v >= CACHE_SCHEMA_VERSION) {
    return info.source === 'audio-features' || info.source === 'audio-attributes-v2';
  }
  return false;
}

/**
 * The key `source` gave when `prev` was written, wherever that record keeps it: as the key it
 * shows, or as the reading that lost. Null when the record has none from that source, or cannot
 * say where its key came from.
 *
 * A record written before provenance was kept still has its `source` label, and that label follows
 * the key. `audio-features` there can only mean the key came from audio-features; the other label
 * was also carried forward from older records, so it is not taken as proof of anything.
 */
function previousKeyReading(prev, source) {
  if (!prev) return null;
  const origin = prev.keySource ?? (prev.source === 'audio-features' ? 'features' : null);
  if (!origin) return null;
  const reading =
    origin === source
      ? { key: prev.key, mode: prev.mode }
      : { key: prev.altKey, mode: prev.altMode };
  return hasValidKey(reading) ? reading : null;
}

/** The tempo `source` gave when `prev` was written; see `previousKeyReading`. */
function previousTempoReading(prev, source) {
  if (!prev?.tempoSource) return null;
  const reading = { tempo: prev.tempoSource === source ? prev.tempo : prev.altTempo };
  return hasValidTempo(reading) ? reading.tempo : null;
}

function mergeTrackRecord(id, existing, feature, attr, meta, now) {
  const prev = existing && !isNegativeMiss(existing) ? existing : null;

  let merged;
  if (feature) {
    merged = DjTrackInfo.fromQueries(feature, meta ?? {});
    if (hasValidKey(merged)) merged.keySource = 'features';
    if (hasValidTempo(merged)) merged.tempoSource = 'features';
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

  // What each source says: its answer in this fetch, or the one it gave last time. A source that
  // has nothing now never erases what it said before, so a known key or tempo is not overwritten
  // with a missing or -1 value.
  const fresh = feature ? merged : null;
  const featuresKey = hasValidKey(fresh)
    ? { key: fresh.key, mode: fresh.mode }
    : previousKeyReading(prev, 'features');
  const attributesKey = hasValidKey(attr)
    ? { key: attr.key, mode: attr.mode }
    : previousKeyReading(prev, 'attributes');
  const featuresTempo = hasValidTempo(fresh) ? fresh.tempo : previousTempoReading(prev, 'features');
  const attributesTempo = hasValidTempo(attr)
    ? roundTempo(attr.tempo)
    : previousTempoReading(prev, 'attributes');

  // AUDIO_ATTRIBUTES_V2 is Spotify's current analysis, the key and BPM its own Mix view shows, so it
  // wins wherever it has a value. audio-features (the Echo Nest-era endpoint) disagreed with it on
  // most tracks, and fills in only what it lacks, along with energy and the other descriptors.
  //
  // The reading that lost is kept as `altKey`/`altMode` and `altTempo`. Neither source reports a
  // confidence, so whether the two agree is the only confidence signal there is.
  delete merged.altKey;
  delete merged.altMode;
  if (attributesKey) {
    merged.key = attributesKey.key;
    merged.mode = attributesKey.mode;
    merged.keySource = 'attributes';
    if (featuresKey) {
      merged.altKey = featuresKey.key;
      merged.altMode = featuresKey.mode;
    }
  } else if (featuresKey) {
    merged.key = featuresKey.key;
    merged.mode = featuresKey.mode;
    merged.keySource = 'features';
  } else if (hasValidKey(prev)) {
    // A record written before provenance was kept: the value stands, with no origin of its own.
    merged.key = prev.key;
    merged.mode = prev.mode;
    delete merged.keySource;
  }

  delete merged.altTempo;
  if (attributesTempo) {
    merged.tempo = attributesTempo;
    merged.tempoSource = 'attributes';
    if (featuresTempo) merged.altTempo = featuresTempo;
  } else if (featuresTempo) {
    merged.tempo = featuresTempo;
    merged.tempoSource = 'features';
  } else if (hasValidTempo(prev)) {
    merged.tempo = prev.tempo;
    delete merged.tempoSource;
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

  // Assign final source provenance. `source` labels the key, since that is what the chip and its
  // popover describe; tempo decides only when there is no key. A value carried forward from a record
  // written before these fields existed has no origin of its own, so that record's label stands.
  const keyKnown = hasValidKey(merged);
  const tempoKnown = hasValidTempo(merged);
  if (!keyKnown) delete merged.keySource;
  if (!tempoKnown) delete merged.tempoSource;
  const origin = keyKnown ? merged.keySource : merged.tempoSource;
  if (!keyKnown && !tempoKnown) {
    merged.source = 'none';
  } else if (origin === 'attributes') {
    merged.source = 'audio-attributes-v2';
  } else if (origin === 'features') {
    merged.source = 'audio-features';
  } else {
    merged.source =
      prev?.source === 'audio-attributes-v2' ? 'audio-attributes-v2' : 'audio-features';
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
    getFeaturesDetailed(idsToFetch, { signal }),
    getTrackFeatures(idsToFetch, { signal }),
    getAudioAttributesDetailed(idsToFetch, { signal }),
  ]);

  if (signal?.aborted) return;

  const featuresById = new Map();
  if (featuresOutcome.status === 'fulfilled') {
    for (const track of featuresOutcome.value.features) {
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
  if (attributesOutcome.status === 'fulfilled') {
    for (const entry of attributesOutcome.value.entries) {
      if (entry?.id) attrById.set(entry.id, entry);
    }
  }

  // Which sources actually replied about a track. A request that failed says nothing about whether
  // Spotify has the analysis, so it must never be recorded as "no data".
  const featuresAnswered = (id) =>
    featuresOutcome.status === 'fulfilled' && !featuresOutcome.value.unanswered.has(id);
  const attributesAnswered = (id) =>
    attributesOutcome.status === 'fulfilled' && !attributesOutcome.value.failedIds.has(id);
  const metadataAnswered = metadataOutcome.status === 'fulfilled';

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

    const analysisAnswered = featuresAnswered(id) && attributesAnswered(id);

    if (merged.source === 'none') {
      // Left uncached, so the next render asks again, not in 24 hours.
      if (!analysisAnswered) continue;
      const negative = setNegativeMiss(id, merged);
      idbUpdates.push({ id, val: negative });
    } else {
      if (analysisAnswered && metadataAnswered) delete merged.partial;
      else merged.partial = true;
      trackDb[id] = merged;
      idbUpdates.push({ id, val: merged });
    }
  }

  if (idbUpdates.length > 0) {
    await persistRecords(idbUpdates);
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
    const expired = [];
    for (const item of fromIdb) {
      if (isNegativeMiss(item.val)) {
        if (!isNegativeExpired(item.val, now)) {
          setNegativeMiss(item.id, item.val);
        } else {
          expired.push(item.id);
        }
      } else if (isInfoComplete(item.val) || !trackDb[item.id]) {
        trackDb[item.id] = item.val;
      }
    }
    // An expired miss is never read again; if the track still has no analysis a new one replaces it.
    if (expired.length > 0) await idb.deleteMany(expired);
  }

  // 3. Split remaining work into already-in-flight IDs vs fresh IDs to fetch now.
  const waitingOn = [];
  const idsToFetch = [];
  const joinedIds = [];

  for (const id of uniqueIds) {
    if (isInfoComplete(trackDb[id])) continue;
    if (getNegativeMiss(id, now)) continue;
    const existingFlight = inFlight.get(id);
    if (existingFlight) {
      waitingOn.push(existingFlight);
      joinedIds.push(id);
    } else {
      idsToFetch.push(id);
    }
  }

  // 4. Launch coalesced network fetch for fresh IDs.
  const launch = (batchIds) => {
    const batchPromise = (async () => {
      try {
        await fetchNetworkBatch(batchIds, { signal });
      } catch (error) {
        if (error?.name !== 'AbortError') {
          console.error('Diaton: Error fetching batch track info:', error);
        }
      } finally {
        for (const id of batchIds) inFlight.delete(id);
      }
    })();

    for (const id of batchIds) {
      inFlight.set(id, batchPromise);
    }
    return batchPromise;
  };

  if (idsToFetch.length > 0 && !signal?.aborted) {
    waitingOn.push(launch(idsToFetch));
  }

  if (waitingOn.length > 0) {
    await Promise.allSettled(waitingOn);
  }

  // 5. A batch we joined ran under its starter's signal, so navigation may have aborted it although
  // this caller is still waiting. Ask once more, under our own signal, for what it left unresolved:
  // one pass and no loop, so a request that keeps failing is not hammered.
  if (joinedIds.length > 0 && !signal?.aborted) {
    const retryNow = Date.now();
    const retryWaits = new Set();
    const retryIds = [];
    for (const id of joinedIds) {
      if (isInfoComplete(trackDb[id]) || getNegativeMiss(id, retryNow)) continue;
      // Another waiter of the same batch got here first; its fetch covers this id too.
      if (inFlight.has(id)) retryWaits.add(inFlight.get(id));
      else retryIds.push(id);
    }
    if (retryIds.length > 0) retryWaits.add(launch(retryIds));
    if (retryWaits.size > 0) await Promise.allSettled([...retryWaits]);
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
 * and reports whether it agrees with the cached key/tempo. Only needed for a record that has a
 * single reading; one with both already says whether they agree.
 */
export async function getTrackSourceComparison(id, { signal }: any = {}) {
  if (!id) return null;
  const cached = trackDb[id] ?? null;
  const attributes = await fetchAudioAttributesSingle(id, { signal });
  const keyMatches =
    cached && attributes && hasValidKey(cached) && hasValidKey(attributes)
      ? cached.key === attributes.key && cached.mode === attributes.mode
      : null;
  // In tenths of a BPM, like the tempos themselves: rounding each side first hid a real difference
  // (127.4 against 127.6 read as 1) and invented none where there was one (127.5 against 128.4).
  const tempoDiff =
    cached && attributes && hasValidTempo(cached) && hasValidTempo(attributes)
      ? Math.round(Math.abs(cached.tempo - attributes.tempo) * 10) / 10
      : null;

  // Keep the reading: it is the better source, and dropping it would leave the row showing the older
  // estimate and ask again on every hover. The comparison above is against what was cached before.
  const current = trackDb[id];
  if (attributes && current && !isNegativeMiss(current)) {
    const addsKey = hasValidKey(attributes) && current.keySource !== 'attributes';
    const addsTempo = hasValidTempo(attributes) && current.tempoSource !== 'attributes';
    if (addsKey || addsTempo) {
      const merged = mergeTrackRecord(id, current, null, attributes, null, Date.now());
      // Only mixing data was asked, so the record keeps its age and schema version: whatever was
      // due to be fetched again for the other sources still is.
      merged.fetchedAt = current.fetchedAt;
      merged.v = current.v;
      trackDb[id] = merged;
      await persistRecords([{ id, val: merged }]);
    }
  }

  return {
    id,
    cached,
    attributes,
    keyMatches,
    tempoDiff,
  };
}
