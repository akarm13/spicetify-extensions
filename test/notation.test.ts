import test from 'node:test';
import assert from 'node:assert/strict';

import {
  describeKeyConfidence,
  formatBpm,
  formatKeyLabel,
  formatMetaStats,
  formatTempoValue,
} from '../src/music/format.ts';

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

test('rows keep a whole BPM for a decimal tempo; the precise value has one decimal or none', () => {
  // The column is sized for "176 BPM", so a stored 127.6 is still printed as a whole number there.
  assert.equal(formatBpm(127.6), '128 BPM');
  assert.equal(formatBpm(127.4), '127 BPM');
  assert.equal(formatBpm(175.5), '176 BPM');
  assert.equal(formatBpm(127.6, { showHalfDouble: true }), '128 (64) BPM');
  assert.equal(formatBpm(0.4), '', 'rounds to nothing, so nothing is printed');

  assert.equal(formatTempoValue(127.6), '127.6');
  assert.equal(formatTempoValue(128), '128');
  assert.equal(formatTempoValue(128.0), '128', 'never "128.0"');
  assert.equal(formatTempoValue(63.75), '63.8');
  for (const bad of [null, undefined, NaN, Infinity, -Infinity, 0, -120, 0.4, '128']) {
    assert.equal(formatTempoValue(bad), '', `formatTempoValue(${String(bad)})`);
  }
});

test('the popover note says what the other analysis reads, for every class of disagreement', () => {
  // The track reads A major (11B) at 128; `alt` is what the other analysis said.
  const reading = (alt = {}) => ({
    key: 9,
    mode: 1,
    tempo: 128,
    keySource: 'attributes',
    tempoSource: 'attributes',
    ...alt,
  });
  const note = (alt, options?) => describeKeyConfidence(reading(alt), options);

  const same = note({ altKey: 9, altMode: 1, altTempo: 128 });
  assert.equal(same.keyClass, 'same');
  assert.equal(same.text, "Spotify's two analyses agree on this key · still an estimate");
  assert.equal(same.tempoText, '');

  const relative = note({ altKey: 6, altMode: 0 });
  assert.equal(relative.keyClass, 'relative');
  assert.equal(
    relative.text,
    "Spotify's other analysis says F♯m (11A): the relative minor, same notes",
  );
  // From the minor side the other reading is the relative major.
  assert.equal(
    describeKeyConfidence({ key: 6, mode: 0, altKey: 9, altMode: 1 }).text,
    "Spotify's other analysis says A (11B): the relative major, same notes",
  );

  const fifth = note({ altKey: 4, altMode: 1 });
  assert.equal(fifth.keyClass, 'fifth');
  assert.equal(
    fifth.text,
    "Spotify's other analysis says E (12B), a fifth away: a common mix-up, trust your ears",
  );

  const other = note({ altKey: 1, altMode: 1 });
  assert.equal(other.keyClass, 'other');
  assert.equal(other.text, "Spotify's other analysis says D♭ (3B): treat this key as uncertain");

  // The other key follows the Key and Camelot settings, like the rows; with both off it is still
  // named, by its code.
  const alt = { altKey: 1, altMode: 1 };
  assert.match(note(alt, { showKey: false, showCamelot: true }).text, /says 3B: treat/);
  assert.match(note(alt, { showKey: true, showCamelot: false }).text, /says D♭: treat/);
  assert.match(note(alt, { showKey: false, showCamelot: false }).text, /says 3B: treat/);

  // One reading: say which analysis it is, when the record knows.
  assert.equal(note({}).keyClass, 'single');
  assert.equal(
    note({}).text,
    "Only Spotify's mixing data has a key for this track · still an estimate",
  );
  assert.equal(
    note({ keySource: 'features' }).text,
    "Only Spotify's older analysis has a key for this track · still an estimate",
  );
  assert.equal(
    note({ keySource: undefined }).text,
    "Only one of Spotify's analyses has a key for this track · still an estimate",
  );
  // An invalid second reading is no second reading.
  assert.equal(note({ altKey: -1, altMode: -1 }).keyClass, 'single');

  // No record at all still produces a sentence, never "undefined".
  for (const empty of [null, undefined, {}]) {
    const result = describeKeyConfidence(empty);
    assert.equal(result.keyClass, 'single');
    assert.equal(result.tempoClass, 'single');
    assert.doesNotMatch(result.text, /undefined|NaN|XX/);
    assert.equal(result.tempoText, '');
  }
});

test('the popover note adds a tempo line only when the other analysis reads it differently', () => {
  const tempoNote = (tempo, altTempo) =>
    describeKeyConfidence({ key: 9, mode: 1, altKey: 9, altMode: 1, tempo, altTempo });

  assert.equal(tempoNote(128, 127.6).tempoClass, 'same');
  assert.equal(tempoNote(128, 127.6).tempoText, '');
  assert.equal(tempoNote(128, undefined).tempoClass, 'single');
  assert.equal(tempoNote(128, undefined).tempoText, '');

  assert.equal(tempoNote(128, 124.2).tempoText, 'The other analysis reads the tempo as 124.2 BPM');
  assert.equal(
    tempoNote(128, 64).tempoText,
    'The other analysis reads the tempo as 64 BPM, half-time',
  );
  assert.equal(
    tempoNote(87.4, 174.8).tempoText,
    'The other analysis reads the tempo as 174.8 BPM, double-time',
  );
});

test('exports write the stored tempo: one decimal in CSV when it has one, two in Rekordbox, whole in M3U8', async () => {
  const { exportCSV, exportM3U8, exportRekordboxXML } = await import('../src/setbuilder/export.ts');
  const tracks = [
    { uri: 'spotify:track:e1', title: 'One', artist: 'A', key: 9, mode: 0, tempo: 127.6 },
    { uri: 'spotify:track:e2', title: 'Two', artist: 'B', key: 9, mode: 0, tempo: 128 },
    { uri: 'spotify:track:e3', title: 'Three', artist: 'C', key: 9, mode: 0, tempo: null },
  ];

  const csv = exportCSV(tracks).split('\n');
  assert.equal(csv[1], '1,One,A,Am,8A,127.6,,spotify:track:e1');
  assert.equal(csv[2], '2,Two,B,Am,8A,128,,spotify:track:e2', 'a whole tempo is never "128.0"');
  assert.equal(csv[3], '3,Three,C,Am,8A,,,spotify:track:e3', 'and a missing one is empty, not 0');

  const xml = exportRekordboxXML(tracks);
  assert.ok(xml.includes('Name="One" Artist="A" AverageBpm="127.60"'));
  assert.ok(xml.includes('Name="Two" Artist="B" AverageBpm="128.00"'));

  const m3u = exportM3U8(tracks);
  assert.ok(m3u.includes('# 8A · 128 BPM'));
  assert.equal(m3u.includes('127.6'), false, 'the comment line stays a whole number');
});
