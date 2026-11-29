/**
 * Harmonic and tempo mixing rules, as numbers.
 *
 * Pure: no DOM, no config, no Spicetify. Everything the filter, Now Playing, and set builder decide
 * comes through here, so there is one definition of "mixes with" rather than several that drift.
 */

import { camelotFromKey, compatibleKeys, normalizeCamelot, tempoFactorTag } from './theory.ts';

const TEMPO_FACTORS = [1, 2, 0.5];
const HALF_DOUBLE_PENALTY = 0.96;
const TIME_SIGNATURE_PENALTY = 0.12;

function parse(code) {
  const normalized = normalizeCamelot(code);
  if (!normalized) return null;
  return { number: parseInt(normalized, 10), letter: normalized.slice(-1) };
}

function resolveCamelot(track) {
  if (!track || typeof track !== 'object') return null;
  return normalizeCamelot(track.camelot) ?? camelotFromKey(track.key, track.mode);
}

function validBpm(bpm) {
  return typeof bpm === 'number' && Number.isFinite(bpm) && bpm > 0;
}

function matchTempo(aBpm, bBpm) {
  if (!validBpm(aBpm) || !validBpm(bBpm)) return null;

  let bestFactor = 1;
  let bestRatio = bBpm / aBpm;
  let bestLogDist = Math.abs(Math.log2(bestRatio));

  for (const factor of TEMPO_FACTORS) {
    const ratio = (bBpm * factor) / aBpm;
    const logDist = Math.abs(Math.log2(ratio));
    if (logDist < bestLogDist - 1e-12) {
      bestLogDist = logDist;
      bestFactor = factor;
      bestRatio = ratio;
    }
  }

  return {
    factor: bestFactor,
    ratio: bestRatio,
    pitchPct: (bestRatio - 1) * 100,
  };
}

/**
 * Closest effective tempo ratio `(bBpm * factor) / aBpm` across `1×`, `2×`, and `0.5×`.
 *
 * Returns `1` when `64` BPM matches `128` BPM (`factor = 2`) or `128` matches `64` (`factor = 0.5`),
 * and `null` when either BPM is missing or non-positive.
 */
export function effectiveTempoRatio(aBpm, bBpm) {
  const match = matchTempo(aBpm, bBpm);
  return match ? match.ratio : null;
}

/**
 * Signed pitch-shift percentage from `aBpm` to `bBpm`, supporting half/double-time (`0.5×`/`1×`/`2×`).
 *
 * Positive means `bBpm` is faster than `aBpm`; negative means slower; `0` for exact or half/double
 * matches (e.g. `64` <-> `128`). Returns `null` when either BPM is invalid.
 */
export function pitchPercent(aBpm, bBpm) {
  const match = matchTempo(aBpm, bBpm);
  return match ? match.pitchPct : null;
}

/** Codes adjacent to `code` on the wheel, in the order a DJ would try them. */
export function mixableSet(code) {
  const normalized = normalizeCamelot(code);
  if (!normalized) return [];

  const neighbours = compatibleKeys(normalized);
  return [normalized, ...neighbours.adjacent, neighbours.relative, neighbours.energy];
}

/**
 * True when two keys mix. Unknown keys never match. This is the one definition of "mixes with":
 * the filter dims by it and `assessTransition` grants its top level by it.
 */
export function mixesWith(fromCode, toCode) {
  const set = mixableSet(fromCode);
  const target = normalizeCamelot(toCode);
  if (set.length === 0 || !target) return false;
  return set.includes(target);
}

function isParallelMoodSwitch(a, b, cw) {
  return (
    (a.letter === 'A' && b.letter === 'B' && cw === 3) ||
    (a.letter === 'B' && b.letter === 'A' && cw === 9)
  );
}

/**
 * How good a harmonic pairing is, 0..1, for ranking rather than filtering.
 *
 * Same key beats relative beats ±1 beats ±2 energy moves beats diagonal ±1 beats parallel major/minor
 * mood switch beats diagonal ±2 beats +7 semitone boost; tritone sits at the bottom.
 */
export function mixScore(fromCode, toCode) {
  const a = parse(fromCode);
  const b = parse(toCode);
  if (!a || !b) return 0;

  const cw = (b.number - a.number + 12) % 12;
  const diff = Math.min(cw, 12 - cw);
  const sameLetter = a.letter === b.letter;

  if (diff === 0 && sameLetter) return 1;
  if (diff === 0) return 0.9;
  if (sameLetter && diff === 1) return 0.85;
  if (sameLetter && diff === 2) return 0.7;
  if (!sameLetter && diff === 1) return 0.6;
  if (isParallelMoodSwitch(a, b, cw)) return 0.55;
  if (!sameLetter && diff === 2) return 0.45;
  if (sameLetter && cw === 7) return 0.35;
  if (diff === 3) return 0.3;
  if (diff === 4) return 0.22;
  if (diff === 5) return 0.18;
  return 0.1;
}

/**
 * Weights for ranking. Key dominates, tempo is second, and energy breaks ties or steers an arc.
 */
export const SUGGESTION_WEIGHTS = { key: 0.6, tempo: 0.25, energy: 0.15 };

function tempoScore(fromTempo, toTempo, { pitchWindow = 6, maxPitch = 10 }: any = {}) {
  const match = matchTempo(fromTempo, toTempo);
  if (!match) return 0.5;

  const absPct = Math.abs(match.pitchPct);
  let score = 0;
  if (absPct <= pitchWindow) {
    // 1.0 at 0% down to 0.35 at the ~1-semitone (±6%) threshold.
    score = 1 - 0.65 * (absPct / pitchWindow);
  } else if (absPct < maxPitch) {
    // Graceful falloff from 0.35 down to 0 across (pitchWindow..maxPitch].
    score = 0.35 * (1 - (absPct - pitchWindow) / (maxPitch - pitchWindow));
  }

  if (match.factor !== 1) score *= HALF_DOUBLE_PENALTY;
  return Math.max(0, Math.min(1, score));
}

function harmonicBiasBonus(fromCode, toCode, bias) {
  if (bias !== 'build' && bias !== 'cooldown') return 0;
  const a = parse(fromCode);
  const b = parse(toCode);
  if (!a || !b || a.letter !== b.letter) return 0;

  const cw = (b.number - a.number + 12) % 12;
  if (bias === 'build' && (cw === 1 || cw === 2 || cw === 7)) return 0.04;
  if (bias === 'cooldown' && (cw === 11 || cw === 10)) return 0.04;
  return 0;
}

function energyScore(fromEnergy, toEnergy, bias) {
  if (
    typeof fromEnergy !== 'number' ||
    !Number.isFinite(fromEnergy) ||
    typeof toEnergy !== 'number' ||
    !Number.isFinite(toEnergy)
  ) {
    return 0.5;
  }

  const delta = toEnergy - fromEnergy;
  if (bias === 'build') {
    return Math.max(0, 1 - Math.abs(delta - 10) / 100);
  }
  if (bias === 'cooldown') {
    return Math.max(0, 1 - Math.abs(delta + 10) / 100);
  }
  return Math.max(0, 1 - Math.abs(delta) / 100);
}

function hasTimeSignatureMismatch(from, candidate) {
  const a = from?.time_signature ?? from?.timeSignature;
  const b = candidate?.time_signature ?? candidate?.timeSignature;
  return (
    typeof a === 'number' &&
    Number.isFinite(a) &&
    a > 0 &&
    typeof b === 'number' &&
    Number.isFinite(b) &&
    b > 0 &&
    Math.round(a) !== Math.round(b)
  );
}

/**
 * Ranking for the set builder and sequencer: key fit dominates, then percentage pitch-shift
 * (half/double-time aware), then energy (optionally biased for build/cooldown), with a light
 * penalty on mismatched time signatures (e.g. 3/4 vs 4/4).
 */
export function suggestScore(
  from,
  candidate,
  { pitchWindow = 6, maxPitch = 10, bias = 'steady' }: any = {},
) {
  const fromCode = resolveCamelot(from);
  const toCode = resolveCamelot(candidate);

  const key = Math.min(1, mixScore(fromCode, toCode) + harmonicBiasBonus(fromCode, toCode, bias));
  const tempo = tempoScore(from?.tempo, candidate?.tempo, { pitchWindow, maxPitch });
  const energy = energyScore(from?.energy, candidate?.energy, bias);

  const w = SUGGESTION_WEIGHTS;
  let total = key * w.key + tempo * w.tempo + energy * w.energy;
  if (hasTimeSignatureMismatch(from, candidate)) {
    total = Math.max(0, total - TIME_SIGNATURE_PENALTY);
  }
  return total;
}

/** Human-readable DJ transition move label with clean signed steps. */
export function describeMove(fromCode, toCode) {
  const a = parse(fromCode);
  const b = parse(toCode);
  if (!a || !b) return 'unknown key';

  const cw = (b.number - a.number + 12) % 12;
  const sameLetter = a.letter === b.letter;

  // The same words everywhere a move is named (popover, drawers, Next Up), with a true minus sign.
  if (cw === 0 && sameLetter) return 'same key';
  if (cw === 0) return 'relative';
  if (sameLetter && cw === 1) return '+1';
  if (sameLetter && cw === 11) return '−1';
  if (sameLetter && cw === 2) return '+2 energy';
  if (sameLetter && cw === 10) return '−2 energy';
  if (!sameLetter && cw === 1) return 'diagonal +1';
  if (!sameLetter && cw === 11) return 'diagonal −1';
  if (isParallelMoodSwitch(a, b, cw)) return 'mood switch';
  if (sameLetter && cw === 7) return 'semitone boost (+7)';

  const signed = cw <= 6 ? cw : cw - 12;
  const stepText = `${signed > 0 ? '+' : '−'}${Math.abs(signed)}`;
  return sameLetter ? `${stepText} steps` : `diagonal ${stepText}`;
}

/**
 * Full transition assessment between two tracks for Now Playing ("Next Up") and Set Planner seams.
 */
export function assessTransition(from, to) {
  const fromCode = resolveCamelot(from);
  const toCode = resolveCamelot(to);
  const move = describeMove(fromCode, toCode);
  const tempoMatch = matchTempo(from?.tempo, to?.tempo);
  const pitchPct = tempoMatch ? Math.round(tempoMatch.pitchPct * 10) / 10 : null;
  const tempoFactor = tempoMatch ? tempoMatch.factor : null;
  const score = suggestScore(from, to);

  let level;
  // What makes a clash a clash, most fundamental first: the meter, then the key, then the tempo.
  let reason = null;
  if (!fromCode || !toCode) {
    level = 'unknown';
  } else {
    const keyFit = mixScore(fromCode, toCode);
    const absPct = tempoMatch ? Math.abs(tempoMatch.pitchPct) : 0;
    const meterMismatch = hasTimeSignatureMismatch(from, to);

    if (meterMismatch || keyFit < 0.45 || (tempoMatch !== null && absPct > 8)) {
      level = 'clash';
      reason = meterMismatch ? 'meter' : keyFit < 0.45 ? 'key' : 'tempo';
    } else if (mixesWith(fromCode, toCode) && (tempoMatch === null || absPct <= 6)) {
      // "Good mix" is exactly what the filter keeps and the popover lists under "Mixes with": the
      // same key, ±1, the relative and +2. A −2 drop ranks as high as +2 but is not on that list,
      // so it reads as workable here instead of being praised in Next Up and dimmed in the list.
      level = 'great';
    } else {
      level = 'ok';
    }
  }

  const parts = [move];
  if (pitchPct !== null) {
    const sign = pitchPct > 0 ? '+' : '';
    const factorTag = tempoFactorTag(tempoFactor);
    parts.push(`${sign}${pitchPct}%${factorTag}`);
  }
  if (hasTimeSignatureMismatch(from, to)) {
    const aSig = Math.round(from.time_signature ?? from.timeSignature);
    const bSig = Math.round(to.time_signature ?? to.timeSignature);
    parts.push(`${aSig}/4→${bSig}/4`);
  }

  return {
    level,
    reason,
    score,
    move,
    pitchPct,
    tempoFactor,
    summary: parts.join(' · '),
  };
}

const LEVEL_WORD = {
  great: 'good mix',
  ok: 'workable',
  clash: 'clash',
};
const CLASH_WORD = {
  meter: 'meter clash',
  key: 'key clash',
  tempo: 'tempo clash',
};

/**
 * A transition in words, for Next Up and the set planner's seams: "good mix", "workable", or what
 * clashes ("key clash", "tempo clash", "meter clash"). A lone glyph ("!", "~") explained nothing.
 */
export function transitionWord(assessment) {
  if (!assessment) return '';
  if (assessment.level === 'clash') return CLASH_WORD[assessment.reason] || LEVEL_WORD.clash;
  return LEVEL_WORD[assessment.level] || '';
}
