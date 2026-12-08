/**
 * Music theory helpers: the Camelot wheel, key spelling and scales.
 *
 * Everything here is pure (no Spicetify, no DOM, no config) so it can be unit tested directly.
 * Spotify gives us a pitch class (`key`, 0 = C .. 11 = B) and a `mode` (0 = minor, 1 = major),
 * and -1 for tracks where no key was detected.
 */

export const UNKNOWN = 'XX';

const MODE_MINOR = 0;
const MODE_MAJOR = 1;

/** Diatonic letters, used to spell scales one letter per degree. */
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const MINOR_STEPS = [0, 2, 3, 5, 7, 8, 10];
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];

/**
 * Conventional tonic spelling per Camelot code: `[letter, accidental]` where accidental is
 * -1 for flat, 0 for natural, 1 for sharp. Minor keys favour sharps around F♯/C♯ and major keys
 * favour flats around D♭/A♭, which is what DJ software shows and what keeps key signatures sane.
 * 12A is C♯ minor, not D♭ minor (which would need nine flats).
 */
const TONIC_BY_CAMELOT = {
  // A = minor
  '1A': ['A', -1],
  '2A': ['E', -1],
  '3A': ['B', -1],
  '4A': ['F', 0],
  '5A': ['C', 0],
  '6A': ['G', 0],
  '7A': ['D', 0],
  '8A': ['A', 0],
  '9A': ['E', 0],
  '10A': ['B', 0],
  '11A': ['F', 1],
  '12A': ['C', 1],
  // B = major
  '1B': ['B', 0],
  '2B': ['F', 1],
  '3B': ['D', -1],
  '4B': ['A', -1],
  '5B': ['E', -1],
  '6B': ['B', -1],
  '7B': ['F', 0],
  '8B': ['C', 0],
  '9B': ['G', 0],
  '10B': ['D', 0],
  '11B': ['A', 0],
  '12B': ['E', 0],
};

const PITCH_BY_NAME = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

/**
 * Canonical Camelot code (`' 08a '` -> `'8A'`), or null when invalid.
 *
 * Shared across `theory.ts` and `mixing.ts` so trimming and zero-padding never diverge between
 * lookup tables and arithmetic helpers.
 */
export function normalizeCamelot(code) {
  const match = /^(\d{1,2})([AB])$/i.exec(String(code ?? '').trim());
  if (!match) return null;
  const number = Number(match[1]);
  if (number < 1 || number > 12) return null;
  return `${number}${match[2].toUpperCase()}`;
}

/**
 * `D♯4` / `D#` / `E♭` / `c#` / `C♭` / `E♯` -> pitch class 0..11.
 * Null when it is not a valid note name (optional signed octave only; rejects trailing junk).
 */
export function pitchClassFromName(name) {
  const normalised = String(name ?? '')
    .trim()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b');
  const match = /^([A-Ga-g])([#bB]?)(?:-?\d+)?$/.exec(normalised);
  if (!match) return null;
  const letter = match[1].toUpperCase();
  const accidental = match[2] === 'B' ? 'b' : match[2];
  return PITCH_BY_NAME[letter + accidental] ?? null;
}

/** `-1` -> `♭`, `1` -> `♯`, `0` -> `''` (repeats for double accidentals). */
export function accidentalGlyph(value) {
  if (!Number.isInteger(value) || value === 0) return '';
  if (value < 0) return '♭'.repeat(Math.abs(value));
  return '♯'.repeat(value);
}

export function isValidKey(key, mode) {
  return (
    Number.isInteger(key) && key >= 0 && key <= 11 && (mode === MODE_MINOR || mode === MODE_MAJOR)
  );
}

/**
 * Spotify `key` + `mode` to a Camelot code, or null when the key is unknown.
 *
 * `((7 * key + [4, 7][mode]) % 12) + 1` walks the circle of fifths; 7 steps per semitone is what
 * makes the wheel line up with the harmonic mixing convention (8B = C major).
 */
export function camelotFromKey(key, mode) {
  if (!isValidKey(key, mode)) return null;
  const number = ((7 * key + (mode === MODE_MINOR ? 4 : 7)) % 12) + 1;
  return `${number}${mode === MODE_MINOR ? 'A' : 'B'}`;
}

/** Inverse of `camelotFromKey`. 7 is its own inverse modulo 12. */
export function keyFromCamelot(code) {
  const normalized = normalizeCamelot(code);
  if (!normalized) return null;
  const number = parseInt(normalized, 10);
  const mode = normalized.endsWith('A') ? MODE_MINOR : MODE_MAJOR;
  const offset = mode === MODE_MINOR ? 4 : 7;
  return { key: (7 * ((number - 1 - offset + 12) % 12)) % 12, mode };
}

export function isCamelotCode(code) {
  return normalizeCamelot(code) !== null;
}

/** Tonic display name for a Camelot code, e.g. `12B` -> `E`, `12A` -> `C♯`. */
export function tonicName(code) {
  const normalized = normalizeCamelot(code);
  if (!normalized) return null;
  const tonic = TONIC_BY_CAMELOT[normalized];
  return tonic[0] + accidentalGlyph(tonic[1]);
}

/**
 * Written key name for a Spotify key/mode pair, e.g. `C♯m`, `E♭`, `A♭m`.
 * Uses the same spelling table as the scale notes so a row never contradicts its own tooltip.
 */
/**
 * How a half- or double-time match is written next to a pitch change: " (double-time)" when the
 * second track is played at twice its tempo, " (half-time)" at half. The same words as the
 * popover's tempo reading ("128 BPM · 64 half-time"), so one idea has one name everywhere.
 */
export function tempoFactorTag(factor) {
  if (factor === 2) return ' (double-time)';
  if (factor === 0.5) return ' (half-time)';
  return '';
}

export function keyName(key, mode) {
  const code = camelotFromKey(key, mode);
  if (!code) return UNKNOWN;
  const name = tonicName(code);
  if (!name) return UNKNOWN;
  return name + (mode === MODE_MINOR ? 'm' : '');
}

/**
 * The other reading of a tempo.
 *
 * Beat tracking cannot tell half-time from double-time - 128 and 64 are the same pulse described
 * differently - and which one a track "is" is a genre convention, not a fact. This returns the
 * alternate that is still inside a plausible range, so the interface can show the ambiguity rather
 * than pick silently.
 */
export function tempoReadings(tempo, { precise = false }: any = {}) {
  if (!Number.isFinite(tempo) || tempo <= 0) return { bpm: null, alternate: null };
  const whole = Math.round(tempo);
  if (whole <= 0) return { bpm: null, alternate: null };

  // `precise` is the popover's reading: one decimal when the stored tempo has one, because 127.6 and
  // 128 are different places on a pitch fader. A whole tempo reads exactly as it does everywhere
  // else, so "128 BPM · 64 half-time" stays that and 143 still halves to 72, not 71.5.
  const exact = precise && !Number.isInteger(roundTenth(tempo));
  const shown = (value) => (exact ? roundTenth(value) : Math.round(value));
  const bpm = shown(tempo);

  // One alternate, and only when it lands in a range a DJ would actually play: the half of anything
  // from 120 up, the double of anything under 90. Between 90 and 120 there is no useful ambiguity,
  // and offering "200 double-time" for a 100 BPM track would be a maths lesson, not a hint. The
  // range is judged on the whole number, so both readings always agree about which alternate exists.
  if (whole >= 120) return { bpm, alternate: { bpm: shown(tempo / 2), label: 'half-time' } };
  if (whole < 90) return { bpm, alternate: { bpm: shown(tempo * 2), label: 'double-time' } };
  return { bpm, alternate: null };
}

function roundTenth(value) {
  return Math.round(value * 10) / 10;
}

/**
 * How Spotify's two analyses of a track compare on its key.
 *
 * Neither analysis reports a confidence, so whether they agree is the only confidence signal there
 * is. The classes are the ways two key detectors actually differ:
 *
 * - `same`: both say the same key.
 * - `relative`: relative major and minor (8A and 8B), the same seven notes read from a different
 *   tonic. Harmless for mixing.
 * - `fifth`: one step round the wheel with the same letter, a key and its dominant or subdominant.
 *   The classic detector confusion, and the two keys still mix.
 * - `other`: a real disagreement. Nothing says which reading is right.
 * - `single`: only one analysis has a key, so there is nothing to compare.
 */
export function classifyKeyReadings(key, mode, altKey, altMode) {
  const code = camelotFromKey(key, mode);
  const other = camelotFromKey(altKey, altMode);
  if (!code || !other) return 'single';
  if (code === other) return 'same';

  const number = parseInt(code, 10);
  const otherNumber = parseInt(other, 10);
  if (number === otherNumber) return 'relative';
  if (code.slice(-1) !== other.slice(-1)) return 'other';
  const steps = (otherNumber - number + 12) % 12;
  return steps === 1 || steps === 11 ? 'fifth' : 'other';
}

/**
 * How the two analyses compare on tempo, described from the first reading's side.
 *
 * `same` within `tolerance` BPM; `double` when the other reading is twice this one and `half` when
 * it is half of it, which is one pulse counted two ways and not a disagreement; `other` for
 * anything else; `single` when only one reading exists. Half and double are measured at the slower
 * of the two tempos, so 64 against 127.5 is as close a match as 127.5 against 128.5.
 */
export function classifyTempoReadings(tempo, altTempo, tolerance = 1) {
  const valid = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;
  if (!valid(tempo) || !valid(altTempo)) return 'single';
  // Tenths are not exact in binary (127.4 - 126.4 is a hair over 1), so the edge gets a hair back.
  const near = (a, b) => Math.abs(a - b) <= tolerance + 1e-9;
  if (near(tempo, altTempo)) return 'same';
  if (near(tempo, altTempo / 2)) return 'double';
  if (near(tempo / 2, altTempo)) return 'half';
  return 'other';
}

/** The seven notes of the scale, spelled diatonically (one letter per degree). */
export function scaleNotes(code) {
  const normalized = normalizeCamelot(code);
  if (!normalized) return [];
  const tonic = TONIC_BY_CAMELOT[normalized];

  const [letter, accidental] = tonic;
  const minor = normalized.endsWith('A');
  const steps = minor ? MINOR_STEPS : MAJOR_STEPS;
  const tonicPitch = (LETTER_PITCH[letter] + accidental + 12) % 12;
  const start = LETTERS.indexOf(letter);

  return steps.map((step, degree) => {
    const degreeLetter = LETTERS[(start + degree) % 7];
    const targetPitch = (tonicPitch + step) % 12;
    let difference = (((targetPitch - LETTER_PITCH[degreeLetter]) % 12) + 12) % 12;
    if (difference > 6) difference -= 12;
    return degreeLetter + accidentalGlyph(difference);
  });
}

/** The scale's seven pitch classes (0 = C), tonic first: what a keyboard diagram lights up. */
export function scalePitchClasses(code) {
  const normalized = normalizeCamelot(code);
  if (!normalized) return [];
  const [letter, accidental] = TONIC_BY_CAMELOT[normalized];
  const tonicPitch = (LETTER_PITCH[letter] + accidental + 12) % 12;
  const steps = normalized.endsWith('A') ? MINOR_STEPS : MAJOR_STEPS;
  return steps.map((step) => (tonicPitch + step) % 12);
}

/** Relative major/minor: same number, flipped letter. */
export function relativeKey(code) {
  const normalized = normalizeCamelot(code);
  if (!normalized) return null;
  const number = parseInt(normalized, 10);
  return `${number}${normalized.endsWith('A') ? 'B' : 'A'}`;
}

/**
 * Harmonic mixing neighbours for a Camelot code.
 *
 * `adjacent` (same letter, +/-1 number) keeps the mood, `relative` swaps major/minor, and
 * `energy` (+2) is the classic energy boost move.
 */
export function compatibleKeys(code) {
  const normalized = normalizeCamelot(code);
  if (!normalized) return null;
  const number = parseInt(normalized, 10);
  const letter = normalized.slice(-1);
  const wrap = (n) => ((n - 1 + 12) % 12) + 1;
  return {
    adjacent: [`${wrap(number - 1)}${letter}`, `${wrap(number + 1)}${letter}`],
    relative: relativeKey(normalized),
    energy: `${wrap(number + 2)}${letter}`,
  };
}

/** Everything the key card needs for one Camelot code, or null when the code is not valid. */
export function describeCamelot(code) {
  const normalized = normalizeCamelot(code);
  if (!normalized) return null;
  const parsed = keyFromCamelot(normalized);
  const compatible = compatibleKeys(normalized);
  return {
    code: normalized,
    tonic: tonicName(normalized),
    mode: parsed.mode === MODE_MINOR ? 'minor' : 'major',
    name: keyName(parsed.key, parsed.mode),
    notes: scaleNotes(normalized),
    relative: compatible.relative,
    compatible: [compatible.adjacent[0], normalized, compatible.adjacent[1], compatible.relative],
    energy: compatible.energy,
  };
}
