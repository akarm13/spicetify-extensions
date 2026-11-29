import test from 'node:test';
import assert from 'node:assert/strict';

import { formatBpm, formatKeyLabel, formatMetaStats } from '../src/music/format.ts';

// `config.ts` reads Spicetify.LocalStorage, so stub just enough of it before importing.
globalThis.Spicetify = {
  LocalStorage: {
    get: () => null,
    set: () => {},
    remove: () => {},
    length: 0,
    key: () => null,
  },
};

// Namespace import: `CONFIG` is reassigned by loadConfig(), so it has to be read as a live binding.
const config = await import('../src/config.ts');
const { getKeyInNotation } = await import('../src/tracklist/rows.ts');

config.loadConfig();

test('camelot and written key (default settings)', () => {
  assert.equal(config.CONFIG.camelot, true);
  assert.equal(config.CONFIG.key, true);
  assert.equal(getKeyInNotation(4, 1), 'E\u00a0(12B)');
});

test('camelot without the written key', () => {
  config.CONFIG.key = false;
  assert.equal(getKeyInNotation(4, 1), '12B');
  assert.equal(getKeyInNotation(0, 0), '5A');
  config.CONFIG.key = true;
});

test('written key only', () => {
  config.CONFIG.camelot = false;
  assert.equal(getKeyInNotation(4, 1), 'E');
  assert.equal(getKeyInNotation(1, 0), 'C♯m');
  assert.equal(getKeyInNotation(8, 1), 'A♭');
  config.CONFIG.camelot = true;
});

test('a missing key renders XX instead of NaN', () => {
  for (const [key, mode] of [
    [-1, -1],
    [-1, 0],
    [0, -1],
    [undefined, undefined],
    [null, null],
    [NaN, 0],
  ]) {
    assert.equal(getKeyInNotation(key, mode), 'XX', `${key}/${mode}`);
  }
});

test('formatKeyLabel supports notation flags, sharp spelling, and unknown fallbacks', () => {
  assert.equal(formatKeyLabel(4, 1), 'E (12B)');
  assert.equal(formatKeyLabel(4, 1, { showKey: false, showCamelot: true }), '12B');
  assert.equal(formatKeyLabel(4, 1, { showKey: true, showCamelot: false }), 'E');
  assert.equal(formatKeyLabel(4, 1, { showKey: false, showCamelot: false }), '');

  // Conventional vs sharp-only spelling.
  assert.equal(formatKeyLabel(1, 1, { showKey: true, showCamelot: false, useSharp: false }), 'D♭');
  assert.equal(formatKeyLabel(1, 1, { showKey: true, showCamelot: false, useSharp: true }), 'C♯');
  assert.equal(
    formatKeyLabel(8, 0, { showKey: true, showCamelot: true, useSharp: true }),
    'G♯m (1A)',
  );

  for (const [key, mode] of [
    [-1, 0],
    [0, -1],
    [null, null],
    [undefined, 1],
    [NaN, 0],
  ]) {
    assert.equal(formatKeyLabel(key, mode), 'XX');
    assert.equal(formatKeyLabel(key, mode, { fallback: '' }), '');
  }
});

test('formatBpm never renders 0 BPM or NaN BPM on missing/invalid tempos', () => {
  assert.equal(formatBpm(128), '128 BPM');
  assert.equal(formatBpm(127.6), '128 BPM');
  assert.equal(formatBpm(128, { showHalfDouble: true }), '128 (64) BPM');
  assert.equal(formatBpm(70, { showHalfDouble: true }), '70 (140) BPM');
  assert.equal(formatBpm(105, { showHalfDouble: true }), '105 BPM');

  for (const bad of [null, undefined, NaN, Infinity, -Infinity, 0, -120, 0.4, '128']) {
    assert.equal(formatBpm(bad), '', `formatBpm(${String(bad)})`);
    assert.equal(
      formatBpm(bad, { showHalfDouble: true }),
      '',
      `formatBpm halfDouble(${String(bad)})`,
    );
  }
});

test('formatMetaStats guards every field against undefined, null, and NaN', () => {
  const allOn = {
    energy: true,
    danceability: true,
    acousticness: true,
    instrumentalness: true,
    liveness: true,
    loudness: true,
    speechiness: true,
    valence: true,
    timeSignature: true,
    popularity: true,
    year: true,
  };

  // Partial AUDIO_ATTRIBUTES_V2 entry (no audio-features stats) must emit zero bogus strings.
  assert.deepEqual(formatMetaStats({ key: 4, mode: 1, tempo: 128 }, allOn), []);
  assert.deepEqual(
    formatMetaStats(
      {
        energy: undefined,
        danceability: null,
        acousticness: NaN,
        instrumentalness: Infinity,
        liveness: '50',
        loudness: NaN,
        speechiness: undefined,
        valence: null,
        time_signature: 0,
        popularity: NaN,
        release_date: '-01-01',
      },
      allOn,
    ),
    [],
  );

  assert.deepEqual(
    formatMetaStats(
      {
        energy: 82,
        danceability: 74,
        acousticness: 5,
        instrumentalness: 61,
        liveness: 12,
        loudness: -6.44,
        speechiness: 4,
        valence: 48,
        time_signature: 4,
        popularity: 77,
        release_date: '2024',
      },
      allOn,
    ),
    ['E 82', 'D 74', 'A 5', 'I 61', 'L 12', 'dB -6.4', 'S 4', 'V 48', '4/4', '♥ 77', '2024'],
  );

  assert.deepEqual(formatMetaStats(null, allOn), []);
});
