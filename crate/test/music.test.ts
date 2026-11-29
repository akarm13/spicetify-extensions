import test from 'node:test';
import assert from 'node:assert/strict';

import {
  UNKNOWN,
  accidentalGlyph,
  camelotFromKey,
  compatibleKeys,
  describeCamelot,
  isCamelotCode,
  keyFromCamelot,
  keyName,
  normalizeCamelot,
  pitchClassFromName,
  relativeKey,
  scaleNotes,
  tempoReadings,
  tonicName,
} from '../src/music/theory.ts';

/** Reference wheel: Camelot code -> [pitch class, isMajor]. */
const WHEEL = {
  '1A': [8, false],
  '2A': [3, false],
  '3A': [10, false],
  '4A': [5, false],
  '5A': [0, false],
  '6A': [7, false],
  '7A': [2, false],
  '8A': [9, false],
  '9A': [4, false],
  '10A': [11, false],
  '11A': [6, false],
  '12A': [1, false],
  '1B': [11, true],
  '2B': [6, true],
  '3B': [1, true],
  '4B': [8, true],
  '5B': [3, true],
  '6B': [10, true],
  '7B': [5, true],
  '8B': [0, true],
  '9B': [7, true],
  '10B': [2, true],
  '11B': [9, true],
  '12B': [4, true],
};

const LETTER_PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACCIDENTAL = { '♭': -1, '♯': 1, '': 0 };

/** `F♯` -> 6. Returns null for anything that is not a single letter plus at most one accidental. */
function pitchOf(note) {
  const match = /^([A-G])([♭♯]?)$/.exec(note);
  if (!match) return null;
  return (LETTER_PITCH[match[1]] + ACCIDENTAL[match[2]] + 12) % 12;
}

test('every Camelot code maps to the reference pitch class and mode', () => {
  for (const [code, [pitch, major]] of Object.entries(WHEEL)) {
    const parsed = keyFromCamelot(code);
    assert.ok(parsed, `${code} should parse`);
    assert.equal(parsed.key, pitch, `${code} pitch class`);
    assert.equal(parsed.mode, major ? 1 : 0, `${code} mode`);
    assert.equal(camelotFromKey(parsed.key, parsed.mode), code, `${code} round trip`);
  }
});

test('camelotFromKey covers all 24 key/mode pairs without collisions', () => {
  const seen = new Set();
  for (let key = 0; key < 12; key++) {
    for (const mode of [0, 1]) {
      const code = camelotFromKey(key, mode);
      assert.match(code, /^(?:[1-9]|1[0-2])[AB]$/);
      assert.ok(!seen.has(code), `duplicate code ${code}`);
      seen.add(code);
      assert.deepEqual(keyFromCamelot(code), { key, mode });
    }
  }
  assert.equal(seen.size, 24);
});

test('normalizeCamelot unifies whitespace, case, and zero-padding across helpers', () => {
  assert.equal(normalizeCamelot(' 08a '), '8A');
  assert.equal(normalizeCamelot('01B'), '1B');
  assert.equal(normalizeCamelot('12b'), '12B');
  assert.equal(isCamelotCode(' 08a '), true);
  assert.equal(tonicName('08a'), 'A');
  assert.equal(relativeKey(' 08a '), '8B');
  assert.deepEqual(scaleNotes('08A'), scaleNotes('8A'));
  assert.deepEqual(compatibleKeys(' 01a '), compatibleKeys('1A'));
  assert.equal(describeCamelot('08a').code, '8A');

  for (const bad of ['', '   ', null, undefined, '0A', '00A', '13B', 'AB', '8C', '8A extra']) {
    assert.equal(normalizeCamelot(bad), null, `normalizeCamelot(${String(bad)})`);
    assert.equal(isCamelotCode(bad), false, `isCamelotCode(${String(bad)})`);
  }
});

test('unknown keys are reported, never invented', () => {
  for (const [key, mode] of [
    [-1, 0],
    [0, -1],
    [null, 0],
    [undefined, 1],
    [12, 0],
    [3.5, 1],
    ['6', 0],
  ]) {
    assert.equal(camelotFromKey(key, mode), null, `${key}/${mode}`);
    assert.equal(keyName(key, mode), UNKNOWN, `${key}/${mode}`);
  }
});

test('key spelling uses conventional enharmonics', () => {
  assert.equal(keyName(1, 0), 'C♯m');
  assert.equal(keyName(11, 0), 'Bm');
  assert.equal(keyName(8, 0), 'A♭m');
  assert.equal(keyName(3, 0), 'E♭m');
  assert.equal(keyName(10, 0), 'B♭m');
  assert.equal(keyName(6, 0), 'F♯m');
  assert.equal(keyName(1, 1), 'D♭');
  assert.equal(keyName(8, 1), 'A♭');
  assert.equal(keyName(3, 1), 'E♭');
  assert.equal(keyName(10, 1), 'B♭');
  assert.equal(keyName(0, 1), 'C');
  assert.equal(keyName(4, 1), 'E');
  assert.equal(accidentalGlyph(-2), '♭♭');
  assert.equal(accidentalGlyph(-1), '♭');
  assert.equal(accidentalGlyph(0), '');
  assert.equal(accidentalGlyph(1), '♯');
  assert.equal(accidentalGlyph(2), '♯♯');
});

test('scales are spelled diatonically and match the scale degrees', () => {
  for (const [code, [pitch, major]] of Object.entries(WHEEL)) {
    const notes = scaleNotes(code);
    assert.equal(notes.length, 7, `${code} has seven notes`);

    const letters = notes.map((note) => note[0]);
    assert.equal(new Set(letters).size, 7, `${code} repeats a letter: ${notes.join(' ')}`);
    assert.deepEqual(
      notes.map((note) => pitchOf(note)),
      (major ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10]).map((step) => (pitch + step) % 12),
      `${code} pitches: ${notes.join(' ')}`,
    );

    assert.equal(pitchOf(notes[0]), pitch, `${code} tonic pitch`);
    assert.equal(notes[0], tonicName(code), `${code} tonic spelling`);
  }
});

test('known scales read correctly and round-trip through pitchClassFromName', () => {
  assert.deepEqual(scaleNotes('12B'), ['E', 'F♯', 'G♯', 'A', 'B', 'C♯', 'D♯']);
  assert.deepEqual(scaleNotes('11A'), ['F♯', 'G♯', 'A', 'B', 'C♯', 'D', 'E']);
  assert.deepEqual(scaleNotes('8A'), ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  assert.deepEqual(scaleNotes('8B'), ['C', 'D', 'E', 'F', 'G', 'A', 'B']);
  assert.deepEqual(scaleNotes('2B'), ['F♯', 'G♯', 'A♯', 'B', 'C♯', 'D♯', 'E♯']);
  assert.deepEqual(scaleNotes('1A'), ['A♭', 'B♭', 'C♭', 'D♭', 'E♭', 'F♭', 'G♭']);
  assert.deepEqual(scaleNotes('bogus'), []);

  // Every note emitted by scaleNotes (including E♯, C♭, F♭) must parse back cleanly.
  for (const code of Object.keys(WHEEL)) {
    const notes = scaleNotes(code);
    assert.deepEqual(
      notes.map((note) => pitchClassFromName(note)),
      notes.map((note) => pitchOf(note)),
      `${code} scale notes round-trip`,
    );
  }
});

test('relative keys and harmonic neighbours wrap around the wheel', () => {
  assert.equal(relativeKey('12B'), '12A');
  assert.equal(relativeKey('12A'), '12B');
  assert.equal(relativeKey('1A'), '1B');

  assert.deepEqual(compatibleKeys('12B'), {
    adjacent: ['11B', '1B'],
    relative: '12A',
    energy: '2B',
  });
  assert.deepEqual(compatibleKeys('1A'), {
    adjacent: ['12A', '2A'],
    relative: '1B',
    energy: '3A',
  });
  assert.deepEqual(compatibleKeys('11B'), {
    adjacent: ['10B', '12B'],
    relative: '11A',
    energy: '1B',
  });
});

test('describeCamelot assembles the card payload and rejects junk', () => {
  const info = describeCamelot('12b');
  assert.equal(info.code, '12B');
  assert.equal(info.tonic, 'E');
  assert.equal(info.mode, 'major');
  assert.equal(info.name, 'E');
  assert.deepEqual(info.notes, ['E', 'F♯', 'G♯', 'A', 'B', 'C♯', 'D♯']);
  assert.deepEqual(info.compatible, ['11B', '12B', '1B', '12A']);
  assert.equal(info.energy, '2B');

  const minor = describeCamelot('11A');
  assert.equal(minor.mode, 'minor');
  assert.equal(minor.name, 'F♯m');
  assert.equal(minor.relative, '11B');

  for (const bad of ['', null, undefined, '13B', '0A', 'AB', '12', 12]) {
    assert.equal(describeCamelot(bad), null, `describeCamelot(${String(bad)})`);
    assert.equal(isCamelotCode(bad), false, `isCamelotCode(${String(bad)})`);
  }
});

test('pitchClassFromName handles enharmonics, case, octaves, and rejects trailing junk', () => {
  assert.equal(pitchClassFromName('C'), 0);
  assert.equal(pitchClassFromName('C#'), 1);
  assert.equal(pitchClassFromName('c#'), 1);
  assert.equal(pitchClassFromName('D♯'), 3);
  assert.equal(pitchClassFromName('d♯4'), 3);
  assert.equal(pitchClassFromName('E♭'), 3);
  assert.equal(pitchClassFromName('eb'), 3);
  assert.equal(pitchClassFromName('EB4'), 3);
  assert.equal(pitchClassFromName('Db'), 1);
  assert.equal(pitchClassFromName('A4'), 9);
  assert.equal(pitchClassFromName('B'), 11);

  // Enharmonic boundary pitches (Unicode and ASCII).
  assert.equal(pitchClassFromName('C♭'), 11);
  assert.equal(pitchClassFromName('Cb'), 11);
  assert.equal(pitchClassFromName('cb4'), 11);
  assert.equal(pitchClassFromName('F♭'), 4);
  assert.equal(pitchClassFromName('Fb'), 4);
  assert.equal(pitchClassFromName('E♯'), 5);
  assert.equal(pitchClassFromName('e#'), 5);
  assert.equal(pitchClassFromName('B♯'), 0);
  assert.equal(pitchClassFromName('b#3'), 0);

  // Reject garbage suffixes and non-notes.
  for (const bad of [
    'H',
    '',
    null,
    undefined,
    'Bad',
    'Double',
    'C major',
    'C#m',
    'Fminor',
    'A4x',
  ]) {
    assert.equal(pitchClassFromName(bad), null, `pitchClassFromName(${String(bad)})`);
  }
});

test('tempo readings offer the other half of the ambiguity without rounding drift', () => {
  assert.deepEqual(tempoReadings(128), { bpm: 128, alternate: { bpm: 64, label: 'half-time' } });
  // Below 90 the double is the likely reading instead.
  assert.deepEqual(tempoReadings(70), { bpm: 70, alternate: { bpm: 140, label: 'double-time' } });
  assert.equal(tempoReadings(143).alternate.bpm, 72);
  // Doubles raw tempo before rounding (87.4 * 2 = 174.8 -> 175, not 87 * 2 = 174).
  assert.deepEqual(tempoReadings(87.4), {
    bpm: 87,
    alternate: { bpm: 175, label: 'double-time' },
  });
  // Mid-tempo: no useful ambiguity.
  assert.equal(tempoReadings(100).alternate, null);
  assert.equal(tempoReadings(105).alternate, null);
  assert.deepEqual(tempoReadings(40).alternate, { bpm: 80, label: 'double-time' });
  assert.deepEqual(tempoReadings(174).alternate, { bpm: 87, label: 'half-time' });
  // Bad / sub-0.5 input claims nothing.
  assert.deepEqual(tempoReadings(null), { bpm: null, alternate: null });
  assert.deepEqual(tempoReadings(0), { bpm: null, alternate: null });
  assert.deepEqual(tempoReadings(0.4), { bpm: null, alternate: null });
});
