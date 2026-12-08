import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getTrackInfo,
  getTrackInfoBatch,
  getTrackSourceComparison,
  isAudioFeaturesCircuitOpen,
  isInfoComplete,
  PARTIAL_RETRY_MS,
  resetMetadataState,
} from '../src/spotify/metadata.ts';
import {
  CACHE_SCHEMA_VERSION,
  clearAllCache,
  hasActiveNegativeMiss,
  idb,
  trackDb,
} from '../src/data/trackCache.ts';
import {
  toUint8Array,
  writeDoubleField,
  writeInt32Field,
  writeMessageField,
  writeSint32Field,
  writeStringField,
  writeUint32Field,
} from '../src/spotify/wire.ts';
import { isExtendedMetadataBlocked } from '../src/spotify/client.ts';

function makeKind10Response(tracks) {
  const out = [];
  writeMessageField(
    2,
    (arr) => {
      writeUint32Field(2, 10, arr);
      for (const t of tracks) {
        writeMessageField(
          3,
          (entry) => {
            writeStringField(2, `spotify:track:${t.id}`, entry);
            writeMessageField(
              3,
              (anyMsg) => {
                writeStringField(1, 'type.googleapis.com/spotify.metadata.Track', anyMsg);
                writeMessageField(
                  2,
                  (meta) => {
                    if (t.year) {
                      writeMessageField(
                        3,
                        (album) => {
                          writeMessageField(
                            6,
                            (date) => {
                              writeSint32Field(1, t.year, date);
                              writeSint32Field(2, 4, date);
                              writeSint32Field(3, 1, date);
                            },
                            album,
                          );
                        },
                        meta,
                      );
                    }
                    if (t.durationMs) writeSint32Field(7, t.durationMs, meta);
                    if (t.popularity != null) writeSint32Field(8, t.popularity, meta);
                    if (t.isrc) {
                      writeMessageField(
                        10,
                        (ext) => {
                          writeStringField(1, 'isrc', ext);
                          writeStringField(2, t.isrc, ext);
                        },
                        meta,
                      );
                    }
                  },
                  anyMsg,
                );
              },
              entry,
            );
          },
          arr,
        );
      }
    },
    out,
  );
  return toUint8Array(out);
}

function makeKind222Response(tracks) {
  const out = [];
  writeMessageField(
    2,
    (arr) => {
      writeUint32Field(2, 222, arr);
      for (const t of tracks) {
        writeMessageField(
          3,
          (entry) => {
            writeStringField(2, `spotify:track:${t.id}`, entry);
            writeMessageField(
              3,
              (anyMsg) => {
                writeStringField(
                  1,
                  'type.googleapis.com/spotify.audioattributes.v2.AudioAttributes',
                  anyMsg,
                );
                writeMessageField(
                  2,
                  (attrs) => {
                    if (t.bpm != null) writeDoubleField(1, t.bpm, attrs);
                    if (t.keyName != null || t.camelot != null) {
                      writeMessageField(
                        2,
                        (k) => {
                          if (t.keyName != null) writeStringField(1, t.keyName, k);
                          if (t.mode != null) writeInt32Field(2, t.mode, k);
                          if (t.camelot != null) {
                            writeMessageField(3, (c) => writeStringField(1, t.camelot, c), k);
                          }
                        },
                        attrs,
                      );
                    }
                  },
                  anyMsg,
                );
              },
              entry,
            );
          },
          arr,
        );
      }
    },
    out,
  );
  return toUint8Array(out);
}

function setupSpotifyEnv(t) {
  const prevFetch = globalThis.fetch;
  const prevSpicetify = globalThis.Spicetify;
  const prevIdb = globalThis.indexedDB;

  idb.reset();
  globalThis.indexedDB = undefined; // Memory-only mode for clean network tests.
  globalThis.Spicetify = {
    Platform: {
      AuthorizationAPI: { getState: () => ({ token: { accessToken: 'test-token' } }) },
      version: '1.2.50',
      PlatformData: { app_platform: 'WebPlayer' },
    },
  };

  t.after(async () => {
    resetMetadataState();
    await clearAllCache();
    idb.reset();
    globalThis.fetch = prevFetch;
    globalThis.Spicetify = prevSpicetify;
    globalThis.indexedDB = prevIdb;
  });
}

test('circuit breaker trips on 403, stops 101x storm, and preserves kind-10 metadata + attributes', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();
  // The request carries a random 16-byte task id. Zero it, or a random 0xde byte makes the kind-10
  // request look like kind 222 to the byte check below (~6% of runs).
  t.mock.method(globalThis.crypto, 'getRandomValues', (array) => array.fill(0));

  const calls = [];
  const k10 = makeKind10Response([
    { id: 't1', popularity: 81, year: 2024, isrc: 'USAAA2400001', durationMs: 198_000 },
    { id: 't2', popularity: 64, year: 2023, isrc: 'USAAA2300002', durationMs: 225_000 },
  ]);
  const k222 = makeKind222Response([
    { id: 't1', bpm: 126.2, keyName: 'A', mode: 0, camelot: '8A' },
    { id: 't2', bpm: 130.0, keyName: 'E', mode: 1, camelot: '12B' },
  ]);

  globalThis.fetch = async (url, init) => {
    calls.push({ url, method: init?.method || 'GET' });
    if (url.includes('/audio-features')) {
      return { ok: false, status: 403, headers: new Headers(), json: async () => ({}) };
    }
    if (url.includes('/extended-metadata')) {
      // Distinguish kind 10 vs kind 222 from request body bytes (kind 222 encodes varint 0xde 0x01).
      const body = init.body;
      const isKind222 = body.includes(0xde);
      const buf = isKind222 ? k222 : k10;
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const [r1, r2] = await getTrackInfoBatch(['t1', 't2']);

  assert.equal(isAudioFeaturesCircuitOpen(), true);
  // Only ONE audio-features batch attempt was made — zero individual fallback requests!
  const afCalls = calls.filter((c) => c.url.includes('/audio-features'));
  assert.equal(afCalls.length, 1);

  assert.equal(r1.source, 'audio-attributes-v2');
  assert.equal(r1.v, CACHE_SCHEMA_VERSION);
  assert.equal(r1.key, 9);
  assert.equal(r1.mode, 0);
  assert.equal(r1.tempo, 126.2, 'the mixing data tempo keeps its decimal');
  assert.equal(r1.popularity, 81);
  assert.equal(r1.release_date, '2024');
  assert.equal(r1.isrc, 'USAAA2400001');
  assert.equal(r1.duration_ms, 198_000);

  assert.equal(r2.key, 4);
  assert.equal(r2.mode, 1);
  assert.equal(r2.tempo, 130);
  assert.equal(r2.isrc, 'USAAA2300002');

  // Next batch skips audio-features completely because the circuit is open.
  const beforeCount = afCalls.length;
  await getTrackInfoBatch(['t3']);
  assert.equal(calls.filter((c) => c.url.includes('/audio-features')).length, beforeCount);
});

test('tracks with no analysis from either source are negative-cached for 24h', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();

  let fetchCount = 0;
  globalThis.fetch = async (url) => {
    fetchCount += 1;
    if (url.includes('/audio-features')) {
      return { ok: true, status: 200, json: async () => ({ audio_features: [null] }) };
    }
    const empty = new Uint8Array(0);
    return { ok: true, status: 200, arrayBuffer: async () => empty.buffer };
  };

  const first = await getTrackInfo('unanalyzed1');
  assert.equal(first, null);
  assert.equal(hasActiveNegativeMiss('unanalyzed1'), true);
  const countAfterFirst = fetchCount;

  // Second request hits 24h negative cache: zero additional network calls!
  const second = await getTrackInfo('unanalyzed1');
  assert.equal(second, null);
  assert.equal(fetchCount, countAfterFirst);
});

test('never overwrites a known valid key/tempo with -1/null on refetch', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();

  // Seed legacy v2 record that already has a valid key & tempo.
  trackDb.keep1 = { v: 2, key: 7, mode: 1, tempo: 124, keySource: 'attributes' };

  globalThis.fetch = async (url) => {
    if (url.includes('/audio-features')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          audio_features: [{ id: 'keep1', key: -1, mode: -1, tempo: 0, energy: 0.7 }],
        }),
      };
    }
    const empty = new Uint8Array(0);
    return { ok: true, status: 200, arrayBuffer: async () => empty.buffer };
  };

  const [updated] = await getTrackInfoBatch(['keep1']);
  assert.equal(updated.key, 7);
  assert.equal(updated.mode, 1);
  assert.equal(updated.tempo, 124);
  assert.equal(updated.energy, 70);
  assert.equal(updated.v, CACHE_SCHEMA_VERSION);
});

test('coalesces concurrent in-flight requests for the same track ID', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();

  let afFetches = 0;
  let resolveFetch;
  const gate = new Promise((resolve) => {
    resolveFetch = resolve;
  });

  globalThis.fetch = async (url) => {
    if (url.includes('/audio-features')) {
      afFetches += 1;
      await gate;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          audio_features: [{ id: 'shared1', key: 2, mode: 0, tempo: 128, energy: 0.9 }],
        }),
      };
    }
    const empty = new Uint8Array(0);
    return { ok: true, status: 200, arrayBuffer: async () => empty.buffer };
  };

  const p1 = getTrackInfo('shared1');
  const p2 = getTrackInfoBatch(['shared1']);
  const p3 = getTrackInfo('shared1');

  resolveFetch();
  const [r1, [r2], r3] = await Promise.all([p1, p2, p3]);

  assert.equal(afFetches, 1);
  assert.equal(r1.tempo, 128);
  assert.equal(r2.tempo, 128);
  assert.equal(r3.tempo, 128);
});

test('getTrackSourceComparison compares cached features with on-demand AUDIO_ATTRIBUTES_V2', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();

  trackDb.cmp1 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 128 };
  const k222 = makeKind222Response([
    { id: 'cmp1', bpm: 128.0, keyName: 'A', mode: 0, camelot: '8A' },
  ]);

  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    arrayBuffer: async () => k222.buffer.slice(k222.byteOffset, k222.byteOffset + k222.byteLength),
  });

  const comparison = await getTrackSourceComparison('cmp1');
  assert.equal(comparison.keyMatches, true);
  assert.equal(comparison.tempoDiff, 0);
  assert.equal(comparison.attributes.tempo, 128);
});

test("Spotify's mixing data wins over audio-features for key and tempo", async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();

  // audio-features says G major / 124; Spotify's Mix view data says F♯ major (2B) / 128.
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/audio-features')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          audio_features: [{ id: 'mix1', key: 7, mode: 1, tempo: 124.2, energy: 0.81 }],
        }),
      };
    }
    const body = new Uint8Array(init?.body ?? []);
    const asksForAttributes = body.includes(222) || String(init?.body ?? '').includes('222');
    const response = asksForAttributes
      ? makeKind222Response([{ id: 'mix1', bpm: 128.0, keyName: 'F#', mode: 1, camelot: '2B' }])
      : new Uint8Array(0);
    return { ok: true, status: 200, arrayBuffer: async () => response.buffer };
  };

  const [info] = await getTrackInfoBatch(['mix1']);
  assert.equal(info.source, 'audio-attributes-v2');
  assert.equal(info.keySource, 'attributes');
  assert.equal(info.key, 6, 'F♯');
  assert.equal(info.mode, 1);
  assert.equal(info.tempo, 128);
  assert.equal(info.energy, 81, 'descriptors still come from audio-features');
  // The reading that lost is kept: whether the two agree is the only confidence there is.
  assert.equal(info.altKey, 7, 'G');
  assert.equal(info.altMode, 1);
  assert.equal(info.altTempo, 124.2);
});

// --- A request that failed is not the same as Spotify having no data ---

function okFeatures(url) {
  const ids = new URL(url).searchParams.get('ids').split(',');
  return {
    ok: true,
    status: 200,
    json: async () => ({
      audio_features: ids.map((id) => ({ id, key: 9, mode: 0, tempo: 126, energy: 0.8 })),
    }),
  };
}

function okBytes(buf) {
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  };
}

test('a failed request is not cached as "no data": the track is asked about again', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();
  t.mock.method(console, 'warn', () => {});

  let online = false;
  let fetchCount = 0;
  globalThis.fetch = async (url) => {
    fetchCount += 1;
    if (!online) throw new TypeError('Failed to fetch');
    if (url.includes('/audio-features')) return okFeatures(url);
    return okBytes(new Uint8Array(0));
  };

  assert.equal(await getTrackInfo('blip1'), null);
  assert.equal(hasActiveNegativeMiss('blip1'), false);
  assert.equal(trackDb.blip1, undefined);

  // Back online: the same track resolves, where a negative miss would have hidden it for 24 hours.
  online = true;
  const countWhileOffline = fetchCount;
  const info = await getTrackInfo('blip1');
  assert.ok(fetchCount > countWhileOffline);
  assert.equal(info.key, 9);
  assert.equal(info.tempo, 126);
});

test('mixing data failing while audio-features is empty is not a negative miss either', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis.crypto, 'getRandomValues', (array) => array.fill(0));

  globalThis.fetch = async (url, init) => {
    if (url.includes('/audio-features')) {
      return { ok: true, status: 200, json: async () => ({ audio_features: [null] }) };
    }
    if (init.body.includes(0xde)) {
      return { ok: false, status: 503, headers: new Headers() };
    }
    return okBytes(new Uint8Array(0));
  };

  assert.equal(await getTrackInfo('half1'), null);
  assert.equal(hasActiveNegativeMiss('half1'), false);
});

test('a 401 pauses audio-features briefly, and a missing token does not trip it at all', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();
  t.mock.method(console, 'warn', () => {});
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });

  globalThis.fetch = async (url) => {
    if (url.includes('/audio-features')) {
      return { ok: false, status: 401, headers: new Headers(), json: async () => ({}) };
    }
    return okBytes(new Uint8Array(0));
  };

  await getTrackInfoBatch(['auth1']);
  assert.equal(isAudioFeaturesCircuitOpen(), true);
  t.mock.timers.tick(61_000);
  assert.equal(isAudioFeaturesCircuitOpen(), false, 'a 401 must not last the session');

  // No token yet (startup): nothing was sent, so nothing was refused.
  resetMetadataState();
  globalThis.Spicetify.Platform.AuthorizationAPI.getState = () => ({ token: null });
  await getTrackInfoBatch(['auth2']);
  assert.equal(isAudioFeaturesCircuitOpen(), false);
  assert.equal(hasActiveNegativeMiss('auth2'), false);
});

test('a record resolved while audio-features was rate-limited is partial and fetched again', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis.crypto, 'getRandomValues', (array) => array.fill(0));
  t.mock.timers.enable({ apis: ['Date'], now: 2_000_000 });

  const k222 = makeKind222Response([{ id: 'p1', bpm: 128, keyName: 'A', mode: 0, camelot: '8A' }]);
  let limited = true;
  globalThis.fetch = async (url, init) => {
    if (url.includes('/audio-features')) {
      if (limited) {
        return { ok: false, status: 429, headers: new Headers({ 'retry-after': '60' }) };
      }
      return okFeatures(url);
    }
    return okBytes(init.body.includes(0xde) ? k222 : new Uint8Array(0));
  };

  const first = await getTrackInfo('p1');
  assert.equal(first.tempo, 128);
  assert.equal(first.energy, null);
  assert.equal(first.partial, true);
  assert.equal(isInfoComplete(first), true, 'usable straight away');

  limited = false;
  t.mock.timers.tick(PARTIAL_RETRY_MS + 1);
  assert.equal(isInfoComplete(trackDb.p1), false, 'due for another try');

  const second = await getTrackInfo('p1');
  assert.equal(second.energy, 80);
  assert.equal(second.partial, undefined);
  assert.equal(second.tempo, 128, 'mixing data still wins for tempo');
});

// --- Rate limits, shared batches, provenance, and what the popover learns ---

test('a 429 from extended-metadata stops further requests until it lifts, and caches no miss', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis.crypto, 'getRandomValues', (array) => array.fill(0));
  t.mock.timers.enable({ apis: ['Date'], now: 3_000_000 });

  const k222 = makeKind222Response([{ id: 'rl2', bpm: 128, keyName: 'A', mode: 0, camelot: '8A' }]);
  let limited = true;
  let posts = 0;
  globalThis.fetch = async (url, init) => {
    if (url.includes('/audio-features')) {
      return { ok: true, status: 200, json: async () => ({ audio_features: [null] }) };
    }
    posts += 1;
    if (limited) return { ok: false, status: 429, headers: new Headers({ 'retry-after': '120' }) };
    return okBytes(init.body.includes(0xde) ? k222 : new Uint8Array(0));
  };

  assert.equal(await getTrackInfo('rl1'), null);
  const postsAfterFirst = posts;
  assert.ok(postsAfterFirst >= 1);
  assert.equal(isExtendedMetadataBlocked(), true);
  assert.equal(hasActiveNegativeMiss('rl1'), false, 'a rate limit is not "no data"');

  // The next scroll batch sends nothing to the limited endpoint, and still caches no miss.
  assert.equal(await getTrackInfo('rl2'), null);
  assert.equal(posts, postsAfterFirst);
  assert.equal(hasActiveNegativeMiss('rl2'), false);

  // Retry-After was two minutes: still blocked after one, open again after two.
  t.mock.timers.tick(60_000 + 1);
  assert.equal(isExtendedMetadataBlocked(), true);
  t.mock.timers.tick(60_000);
  assert.equal(isExtendedMetadataBlocked(), false);

  limited = false;
  const info = await getTrackInfo('rl2');
  assert.equal(info.tempo, 128);
  assert.ok(posts > postsAfterFirst);
});

test('a short or missing Retry-After still backs off for a minimum time', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();
  t.mock.method(console, 'warn', () => {});
  t.mock.timers.enable({ apis: ['Date'], now: 4_000_000 });

  globalThis.fetch = async (url) => {
    if (url.includes('/audio-features')) {
      return { ok: true, status: 200, json: async () => ({ audio_features: [null] }) };
    }
    return { ok: false, status: 429, headers: new Headers({ 'retry-after': '1' }) };
  };

  await getTrackInfo('rl3');
  t.mock.timers.tick(30_000);
  assert.equal(isExtendedMetadataBlocked(), true);

  resetMetadataState();
  assert.equal(isExtendedMetadataBlocked(), false, 'resetMetadataState clears the backoff');
});

test('a caller that joined a batch still gets its data when the starter aborts', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();

  let afFetches = 0;
  globalThis.fetch = async (url, init) => {
    if (!url.includes('/audio-features')) return okBytes(new Uint8Array(0));
    afFetches += 1;
    if (afFetches === 1) {
      // The row queue's request: it hangs until navigation aborts it.
      await new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        );
      });
    }
    return okFeatures(url);
  };

  const rowQueue = new AbortController();
  const starter = getTrackInfoBatch(['join1'], { signal: rowQueue.signal });
  // Now Playing passes no signal; the set builder passes its own.
  const nowPlaying = getTrackInfo('join1');
  const setBuilder = getTrackInfoBatch(['join1'], { signal: new AbortController().signal });
  await new Promise((resolve) => setTimeout(resolve, 0));

  rowQueue.abort();
  const [[fromStarter], fromNowPlaying, [fromSetBuilder]] = await Promise.all([
    starter,
    nowPlaying,
    setBuilder,
  ]);

  assert.equal(fromStarter, null, 'the aborted caller gets nothing');
  assert.equal(fromNowPlaying.tempo, 126);
  assert.equal(fromSetBuilder.tempo, 126);
  assert.equal(afFetches, 2, 'the two waiters share one retry');
});

test('a joined batch that fails is retried once, not in a loop, and an aborted waiter not at all', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();
  t.mock.method(console, 'warn', () => {});

  let afFetches = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  globalThis.fetch = async (url) => {
    if (!url.includes('/audio-features')) return okBytes(new Uint8Array(0));
    afFetches += 1;
    await gate;
    throw new Error('network down');
  };

  const gone = new AbortController();
  const starter = getTrackInfoBatch(['join2']);
  const waiter = getTrackInfoBatch(['join2']);
  const abortedWaiter = getTrackInfoBatch(['join2'], { signal: gone.signal });
  await new Promise((resolve) => setTimeout(resolve, 0));
  gone.abort();
  release();

  assert.deepEqual(await Promise.all([starter, waiter, abortedWaiter]), [[null], [null], [null]]);
  assert.equal(afFetches, 2, 'the original request and one retry');
});

test('keySource and tempoSource name where each value came from', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();

  // Mixing data has a tempo for `prov1` but no key; audio-features has both.
  const k222 = makeKind222Response([{ id: 'prov1', bpm: 128 }]);
  globalThis.fetch = async (url, init) => {
    if (url.includes('/audio-features')) return okFeatures(url);
    return okBytes(init.body.includes(0xde) ? k222 : new Uint8Array(0));
  };

  const [mixed, featuresOnly] = await getTrackInfoBatch(['prov1', 'prov2']);
  assert.equal(mixed.key, 9);
  assert.equal(mixed.tempo, 128);
  assert.equal(mixed.keySource, 'features');
  assert.equal(mixed.tempoSource, 'attributes');
  assert.equal(mixed.source, 'audio-features', 'the label follows the key, not the tempo');

  assert.equal(featuresOnly.keySource, 'features');
  assert.equal(featuresOnly.tempoSource, 'features');
  assert.equal(featuresOnly.source, 'audio-features');
  assert.equal(isInfoComplete(mixed), true);
});

test('provenance is carried forward with the value, and old records without it keep their label', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();

  const base = { v: 3, key: 7, mode: 1, tempo: 124 };
  trackDb.carry1 = { ...base, source: 'audio-attributes-v2', keySource: 'attributes' };
  trackDb.carry2 = { ...base, source: 'audio-attributes-v2' };
  trackDb.carry3 = { ...base, source: 'audio-features' };

  // Every source answers, and none has a key or tempo this time.
  globalThis.fetch = async (url) => {
    if (!url.includes('/audio-features')) return okBytes(new Uint8Array(0));
    const ids = new URL(url).searchParams.get('ids').split(',');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        audio_features: ids.map((id) => ({ id, key: -1, mode: -1, tempo: 0, energy: 0.7 })),
      }),
    };
  };

  const [one, two, three] = await getTrackInfoBatch(['carry1', 'carry2', 'carry3']);
  assert.equal(one.key, 7);
  assert.equal(one.keySource, 'attributes');
  assert.equal(one.source, 'audio-attributes-v2');
  assert.equal(two.keySource, undefined);
  assert.equal(two.source, 'audio-attributes-v2');
  assert.equal(three.source, 'audio-features');
  assert.equal(three.energy, 70);
});

test('the popover reading is written back, and the comparison is against what was cached before', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();
  t.mock.method(console, 'warn', () => {});

  const before = {
    v: CACHE_SCHEMA_VERSION,
    source: 'audio-features',
    fetchedAt: 1234,
    key: 7,
    mode: 1,
    tempo: 124,
    keySource: 'features',
    tempoSource: 'features',
    energy: 81,
    partial: true,
  };
  trackDb.wb1 = before;
  const k222 = makeKind222Response([
    { id: 'wb1', bpm: 128.0, keyName: 'F#', mode: 1, camelot: '2B' },
  ]);
  let posts = 0;
  globalThis.fetch = async () => {
    posts += 1;
    return okBytes(k222);
  };

  const comparison = await getTrackSourceComparison('wb1');
  assert.equal(comparison.keyMatches, false, 'the sources disagreed');
  assert.equal(comparison.tempoDiff, 4);
  assert.equal(comparison.cached.key, 7, 'the record as it was');

  const after = trackDb.wb1;
  assert.equal(after.key, 6);
  assert.equal(after.mode, 1);
  assert.equal(after.tempo, 128);
  assert.equal(after.keySource, 'attributes');
  assert.equal(after.tempoSource, 'attributes');
  assert.equal(after.source, 'audio-attributes-v2');
  assert.equal(after.energy, 81, 'descriptors are kept');
  assert.equal(after.partial, true, 'still owes a retry of the other sources');
  assert.equal(after.fetchedAt, 1234, 'and on its original clock');

  // Nothing new to learn the second time: the record is left alone.
  await getTrackSourceComparison('wb1');
  assert.equal(trackDb.wb1, after);
  assert.equal(posts, 2);
});

test('the popover reading does not invent a record for a track that has none', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();

  const k222 = makeKind222Response([{ id: 'wb2', bpm: 128.0, keyName: 'A', mode: 0 }]);
  globalThis.fetch = async () => okBytes(k222);

  const comparison = await getTrackSourceComparison('wb2');
  assert.equal(comparison.attributes.tempo, 128);
  assert.equal(trackDb.wb2, undefined, 'a record with no descriptors would read as complete');
});

test('a failed IndexedDB write is reported once per session', async (t) => {
  setupSpotifyEnv(t);
  resetMetadataState();
  await clearAllCache();
  const warn = t.mock.method(console, 'warn', () => {});

  // setupSpotifyEnv removes indexedDB, so every write fails.
  globalThis.fetch = async (url) =>
    url.includes('/audio-features') ? okFeatures(url) : okBytes(new Uint8Array(0));

  await getTrackInfoBatch(['idbw1']);
  await getTrackInfoBatch(['idbw2']);
  const saves = warn.mock.calls.filter((call) => String(call.arguments[0]).includes('IndexedDB'));
  assert.equal(saves.length, 1);
  assert.equal(trackDb.idbw2.tempo, 126, 'the data is still served from memory');
});

// --- Both readings, and tempo to one decimal ---

/** A fetch stub: `features` and `attributes` map a track id to a reading, or are null to fail. */
function twoSources({ features, attributes }) {
  return async (url, init) => {
    if (String(url).includes('/audio-features')) {
      if (!features) return { ok: false, status: 503, headers: new Headers() };
      const ids = new URL(url).searchParams.get('ids').split(',');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          audio_features: ids.map((id) => (features[id] ? { id, ...features[id] } : null)),
        }),
      };
    }
    if (!init.body.includes(0xde)) return okBytes(new Uint8Array(0));
    if (!attributes) return { ok: false, status: 503, headers: new Headers() };
    return okBytes(
      makeKind222Response(Object.entries(attributes).map(([id, reading]) => ({ id, ...reading }))),
    );
  };
}

function setupTwoSources(t) {
  setupSpotifyEnv(t);
  resetMetadataState();
  t.mock.method(console, 'warn', () => {});
  // See the circuit breaker test: a random 0xde in the task id would misroute a request.
  t.mock.method(globalThis.crypto, 'getRandomValues', (array) => array.fill(0));
}

test('tempo is stored to one decimal from both sources', async (t) => {
  setupTwoSources(t);
  await clearAllCache();

  globalThis.fetch = twoSources({
    features: {
      dec1: { key: 9, mode: 0, tempo: 127.449, energy: 0.8 },
      dec2: { key: 9, mode: 0, tempo: 123.96, energy: 0.8 },
    },
    attributes: { dec1: { bpm: 127.56, keyName: 'A', mode: 0 } },
  });

  const [both, featuresOnly] = await getTrackInfoBatch(['dec1', 'dec2']);
  assert.equal(both.tempo, 127.6);
  assert.equal(both.tempoSource, 'attributes');
  assert.equal(both.altTempo, 127.4);
  assert.equal(featuresOnly.tempo, 124, 'a value that rounds to a whole number is one');
  assert.equal(featuresOnly.tempoSource, 'features');
  assert.equal(featuresOnly.altTempo, undefined);
});

test('a second reading is kept only where both sources have one', async (t) => {
  setupTwoSources(t);
  await clearAllCache();

  globalThis.fetch = twoSources({
    features: {
      agree: { key: 9, mode: 0, tempo: 128, energy: 0.8 },
      attrOnly: { key: -1, mode: -1, tempo: 0, energy: 0.8 },
      featOnly: { key: 4, mode: 1, tempo: 122.3, energy: 0.8 },
      keyOnly: { key: 4, mode: 1, tempo: 122.3, energy: 0.8 },
    },
    attributes: {
      agree: { bpm: 128, keyName: 'A', mode: 0 },
      attrOnly: { bpm: 126, keyName: 'A', mode: 0 },
      // Mixing data with a tempo and no key: the key has one reading, the tempo two.
      keyOnly: { bpm: 61 },
    },
  });

  const [agree, attrOnly, featOnly, keyOnly] = await getTrackInfoBatch([
    'agree',
    'attrOnly',
    'featOnly',
    'keyOnly',
  ]);

  // Agreement is stored as a second reading too: it is how "both agree" differs from "only one".
  assert.deepEqual([agree.altKey, agree.altMode, agree.altTempo], [9, 0, 128]);

  assert.equal(attrOnly.keySource, 'attributes');
  assert.equal('altKey' in attrOnly, false);
  assert.equal('altMode' in attrOnly, false);
  assert.equal('altTempo' in attrOnly, false);

  assert.equal(featOnly.keySource, 'features');
  assert.equal(featOnly.tempo, 122.3);
  assert.equal('altKey' in featOnly, false);
  assert.equal('altTempo' in featOnly, false);

  assert.equal(keyOnly.keySource, 'features');
  assert.equal('altKey' in keyOnly, false);
  assert.equal(keyOnly.tempo, 61);
  assert.equal(keyOnly.tempoSource, 'attributes');
  assert.equal(keyOnly.altTempo, 122.3);
});

test('each source keeps its reading when a later fetch lacks it', async (t) => {
  setupTwoSources(t);
  await clearAllCache();
  t.mock.timers.enable({ apis: ['Date'], now: 5_000_000 });

  const features = { cf1: { key: 7, mode: 1, tempo: 124.2, energy: 0.8 } };
  const attributes = { cf1: { bpm: 128, keyName: 'F#', mode: 1 } };
  globalThis.fetch = twoSources({ features, attributes });

  const first = await getTrackInfo('cf1');
  assert.deepEqual([first.key, first.altKey, first.tempo, first.altTempo], [6, 7, 128, 124.2]);

  // The mixing data cannot be reached: its reading still leads, and the row does not flip to the
  // older estimate because one request failed.
  trackDb.cf1 = { ...first, partial: true, fetchedAt: 0 };
  globalThis.fetch = twoSources({
    features: { cf1: { key: 2, mode: 1, tempo: 125, energy: 0.8 } },
    attributes: null,
  });
  const second = await getTrackInfo('cf1');
  assert.equal(second.key, 6);
  assert.equal(second.keySource, 'attributes');
  assert.equal(second.source, 'audio-attributes-v2');
  assert.equal(second.altKey, 2, "audio-features' new reading replaces its old one");
  assert.equal(second.tempo, 128);
  assert.equal(second.altTempo, 125);
  assert.equal(second.partial, true);

  // audio-features cannot be reached: the reading that lost is carried forward as it was.
  trackDb.cf1 = { ...second, fetchedAt: 0 };
  globalThis.fetch = twoSources({ features: null, attributes });
  const third = await getTrackInfo('cf1');
  assert.deepEqual([third.key, third.altKey, third.altMode], [6, 2, 1]);
  assert.deepEqual([third.tempo, third.altTempo], [128, 125]);

  // Both answer and neither has anything now: nothing known is overwritten with nothing.
  trackDb.cf1 = { ...third, fetchedAt: 0 };
  globalThis.fetch = twoSources({
    features: { cf1: { key: -1, mode: -1, tempo: 0, energy: 0.7 } },
    attributes: {},
  });
  const fourth = await getTrackInfo('cf1');
  assert.deepEqual([fourth.key, fourth.mode, fourth.altKey, fourth.altMode], [6, 1, 2, 1]);
  assert.deepEqual([fourth.tempo, fourth.altTempo], [128, 125]);
  assert.equal(fourth.keySource, 'attributes');
  assert.equal(fourth.energy, 70);
});

test('a record from the previous schema resolves again once and gains the second reading', async (t) => {
  setupTwoSources(t);
  await clearAllCache();

  // What 1.0.3 cached: the mixing data's key and a whole-number tempo, and nothing of the other.
  trackDb.up1 = {
    v: CACHE_SCHEMA_VERSION - 1,
    source: 'audio-attributes-v2',
    fetchedAt: Date.now(),
    key: 6,
    mode: 1,
    tempo: 128,
    keySource: 'attributes',
    tempoSource: 'attributes',
    energy: 81,
  };
  assert.equal(isInfoComplete(trackDb.up1), false);

  let requests = 0;
  const reply = twoSources({
    features: { up1: { key: 7, mode: 1, tempo: 124.2, energy: 0.81 } },
    attributes: { up1: { bpm: 127.6, keyName: 'F#', mode: 1 } },
  });
  globalThis.fetch = async (...args) => {
    requests += 1;
    return reply(...args);
  };

  const info = await getTrackInfo('up1');
  assert.equal(info.v, CACHE_SCHEMA_VERSION);
  assert.equal(info.tempo, 127.6);
  assert.deepEqual([info.key, info.altKey, info.altMode, info.altTempo], [6, 7, 1, 124.2]);
  assert.equal(isInfoComplete(info), true);

  const after = requests;
  await getTrackInfo('up1');
  assert.equal(requests, after, 'once is enough');
});

test('the popover reading keeps the one it replaces as the second reading', async (t) => {
  setupTwoSources(t);
  await clearAllCache();

  const partial = {
    v: CACHE_SCHEMA_VERSION,
    source: 'audio-features',
    fetchedAt: 1234,
    key: 7,
    mode: 1,
    tempo: 124.2,
    keySource: 'features',
    tempoSource: 'features',
    partial: true,
  };
  trackDb.alt1 = partial;
  // A record from before provenance was kept: its label says the key came from audio-features.
  trackDb.alt2 = { v: 3, source: 'audio-features', key: 7, mode: 1, tempo: 124 };
  globalThis.fetch = twoSources({
    features: null,
    attributes: {
      alt1: { bpm: 127.56, keyName: 'F#', mode: 1 },
      alt2: { bpm: 127.56, keyName: 'F#', mode: 1 },
    },
  });

  const comparison = await getTrackSourceComparison('alt1');
  assert.equal(comparison.keyMatches, false);
  assert.equal(comparison.tempoDiff, 3.4, 'in tenths, not between two rounded numbers');
  const after = trackDb.alt1;
  assert.deepEqual([after.key, after.mode, after.altKey, after.altMode], [6, 1, 7, 1]);
  assert.deepEqual([after.tempo, after.altTempo], [127.6, 124.2]);

  await getTrackSourceComparison('alt2');
  const legacy = trackDb.alt2;
  assert.deepEqual([legacy.key, legacy.altKey, legacy.altMode], [6, 7, 1]);
  assert.equal(legacy.tempo, 127.6);
  assert.equal(legacy.altTempo, undefined, 'the label never said where the tempo came from');
  assert.equal(legacy.v, 3, 'still due to be resolved in full');
});
