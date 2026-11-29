import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getTrackInfo,
  getTrackInfoBatch,
  getTrackSourceComparison,
  isAudioFeaturesCircuitOpen,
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
  assert.equal(r1.tempo, 126);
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
});
