/**
 * Ordering a list so consecutive tracks mix cleanly.
 *
 * Pure: takes plain track objects and returns them reordered. Uses greedy nearest-neighbour
 * followed by monotonic local search (3-edge adjacent swaps, 2-opt segment reversals, and Or-opt
 * block relocations for k = 1..3) under one unified objective so optimization strictly improves or
 * holds `scoreOrder` and never degrades it. Run from several openers, keeping the best, and around
 * any tracks the caller has fixed in place.
 */

import {
  assessTransition,
  energyScore,
  harmonicBiasBonus,
  prepareTrack,
  scoreComponents,
  suggestScore,
} from '../music/mixing.ts';
import {
  camelotFromKey,
  isValidKey,
  keyFromCamelot,
  keyName,
  normalizeCamelot,
} from '../music/theory.ts';

const MAX_OPT_PASSES = 12;
const MAX_OPT_SPAN = 20;
const EPS = 1e-12;
// What a transition loses when both tracks lead with the same artist. About the gap between staying
// in key and a ±1 move, so two tracks by one artist are split up when something else fits nearly as
// well, and still sit together when nothing does: a penalty, never a ban.
const ARTIST_REPEAT_PENALTY = 0.1;
// Pair scores are kept in one flat table per run, which is n² numbers. Past this many tracks the
// table would run to hundreds of megabytes, so longer lists fall back to a sparse map.
const MEMO_TABLE_MAX_TRACKS = 2048;

const TEMPO_RAMP_DROP_PENALTY = 0.15;
const TEMPO_RAMP_TOLERANCE = 0.99;

const DEFAULT_TRACK_DURATION_MS = 210_000;
const MIN_EFFECTIVE_DURATION_MS = 90_000;
const SUBSET_DURATION_TOLERANCE_MS = 180_000;
const SUBSET_REFINE_ROUNDS = 4;

const VALID_ARCS = new Set([
  'smooth',
  'warmup-peak',
  'peak-cooldown',
  'wave',
  'staircase',
  'tempo-ramp',
]);

const WAVE_KNOTS = [
  [0, 0.55],
  [0.38, 0.85],
  [0.58, 0.45],
  [0.85, 0.98],
  [1.0, 0.65],
];

const BIAS_STEADY = 0;
const BIAS_BUILD = 1;
const BIAS_COOLDOWN = 2;
const BIAS_NAMES = ['steady', 'build', 'cooldown'];

/** Sequencer pair-weight presets: key fit, tempo continuity, and energy step. */
export const HARMONIC_STYLE_WEIGHTS = {
  classic: { key: 0.6, tempo: 0.25, energy: 0.15 },
  dynamic: { key: 0.5, tempo: 0.3, energy: 0.2 },
  'tempo-first': { key: 0.2, tempo: 0.6, energy: 0.2 },
};

function validBpm(bpm) {
  return typeof bpm === 'number' && Number.isFinite(bpm) && bpm > 0;
}

function validMetric(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function normalizeArc(arc) {
  return VALID_ARCS.has(arc) ? arc : 'smooth';
}

function normalizeHarmonicStyle(style) {
  return style === 'dynamic' || style === 'tempo-first' ? style : 'classic';
}

function normalizeArtistWindow(window) {
  if (typeof window === 'number' && Number.isFinite(window) && window >= 0) {
    return Math.floor(window);
  }
  return 1;
}

function normalizeMoodDirection(direction) {
  return direction === 'dark-to-bright' || direction === 'bright-to-dark' ? direction : 'off';
}

/**
 * Normalizes a track + metadata record into a sequencer/builder candidate.
 *
 * Excludes keyless tracks and tracks with missing or non-positive tempo so neither `XX (null)` nor
 * `0 bpm` tracks enter set building or sequencing.
 */
export function toCandidate(track, info: any = track) {
  if (!track || !info) return null;

  const tempo = info.tempo ?? track.tempo;
  if (!validBpm(tempo)) return null;

  const camelot =
    normalizeCamelot(info.camelot ?? track.camelot) ??
    camelotFromKey(info.key ?? track.key, info.mode ?? track.mode);
  if (!camelot) return null;

  const parsed = keyFromCamelot(camelot);
  const rawKey = info.key ?? track.key;
  const rawMode = info.mode ?? track.mode;
  const key = isValidKey(rawKey, rawMode) ? rawKey : parsed.key;
  const mode = isValidKey(rawKey, rawMode) ? rawMode : parsed.mode;
  const energy = validMetric(info.energy)
    ? info.energy
    : validMetric(track.energy)
      ? track.energy
      : null;
  const valence = validMetric(info.valence)
    ? info.valence
    : validMetric(track.valence)
      ? track.valence
      : null;

  const rawSig =
    info.time_signature ?? info.timeSignature ?? track.time_signature ?? track.timeSignature;
  const timeSignature =
    typeof rawSig === 'number' && Number.isFinite(rawSig) && rawSig > 0 ? Math.round(rawSig) : null;

  const uri = typeof track.uri === 'string' ? track.uri : '';
  const id = track.id ?? (uri.startsWith('spotify:track:') ? (uri.split(':')[2] ?? '') : '');

  return {
    uri,
    id,
    title: track.title || track.name || id,
    artist: track.artist || '',
    key,
    mode,
    name: keyName(key, mode),
    camelot,
    tempo,
    energy,
    valence,
    time_signature: timeSignature,
  };
}

/**
 * The artist a track leads with, for telling "the same artist twice in a row". `artist` is a
 * display string that may list several names ("A, B"); only the first is compared, so a guest
 * appearance does not count as a repeat.
 */
export function primaryArtist(track) {
  const raw = typeof track?.artist === 'string' ? track.artist : '';
  return raw.split(',')[0].trim().toLowerCase();
}

/** What following `from` with `to` costs for repeating its artist; 0 when either has no artist. */
export function artistPenalty(from, to) {
  const artist = primaryArtist(from);
  if (!artist) return 0;
  return artist === primaryArtist(to) ? ARTIST_REPEAT_PENALTY : 0;
}

/**
 * How well `to` follows `from` in a set: the mixing score, less the artist-repeat penalty. The one
 * pair score the sequencer and the set builder both rank by.
 */
export function pairScore(from, to, { bias = 'steady' }: any = {}) {
  return suggestScore(from, to, { bias }) - artistPenalty(from, to);
}

/** Overlap-adjusted effective track runtime in milliseconds, floored at 90s. */
function effectiveTrackDurationMs(track) {
  const raw =
    typeof track?.duration_ms === 'number' &&
    Number.isFinite(track.duration_ms) &&
    track.duration_ms > 0
      ? track.duration_ms
      : DEFAULT_TRACK_DURATION_MS;
  const overlap = raw >= 300_000 ? 30_000 : raw >= 210_000 ? 20_000 : 10_000;
  return Math.max(MIN_EFFECTIVE_DURATION_MS, raw - overlap);
}

/** Approximate mixed runtime of a tracklist in milliseconds, summing overlap-adjusted durations. */
export function estimateSetDurationMs(tracks) {
  if (!Array.isArray(tracks) || tracks.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < tracks.length; i += 1) {
    total += effectiveTrackDurationMs(tracks[i]);
  }
  return total;
}

/** Computes average-rank quantiles in `[0, 1]` for a subset of indices and blends with raw `[0, 1]`. */
function computeBlendedQuantiles(values, indices, out) {
  const m = indices.length;
  if (m === 0) return;
  if (m === 1) {
    const idx = indices[0];
    out[idx] = clamp01(0.75 * 0.5 + 0.25 * values[idx]);
    return;
  }

  const sorted = indices.slice().sort((a, b) => values[a] - values[b] || a - b);
  let i = 0;
  while (i < m) {
    let j = i;
    while (j + 1 < m && values[sorted[j + 1]] === values[sorted[i]]) j += 1;
    const avgRank = (i + j) * 0.5;
    const rankQuantile = avgRank / (m - 1);
    for (let k = i; k <= j; k += 1) {
      const idx = sorted[k];
      out[idx] = clamp01(0.75 * rankQuantile + 0.25 * values[idx]);
    }
    i = j + 1;
  }
}

/**
 * Scales `energy` and `valence` from `0..100` into `[0, 1]`, min-max normalizes crate BPM into
 * `normTempo`, and blends crate-relative rank quantiles (`0.75 * rank + 0.25 * scaled`) for
 * intensity and valence.
 */
function buildTrackMetrics(tracks) {
  const n = tracks.length;
  const normTempo = new Float64Array(n);
  const rawIntensity = new Float64Array(n);
  const intensity = new Float64Array(n);
  const rawValence = new Float64Array(n).fill(NaN);
  const valence = new Float64Array(n).fill(NaN);

  let minT = Infinity;
  let maxT = -Infinity;
  for (let i = 0; i < n; i += 1) {
    const tempo = tracks[i]?.tempo;
    if (validBpm(tempo)) {
      if (tempo < minT) minT = tempo;
      if (tempo > maxT) maxT = tempo;
    }
  }
  const spanT = maxT > minT ? maxT - minT : 0;

  const allIndices = new Array(n);
  const valenceIndices = [];
  for (let i = 0; i < n; i += 1) {
    allIndices[i] = i;
    const t = tracks[i];
    const nt = validBpm(t?.tempo) ? (spanT > 0 ? (t.tempo - minT) / spanT : 0.5) : 0.5;
    normTempo[i] = nt;

    const scaledEnergy = validMetric(t?.energy) ? clamp01(t.energy / 100) : 0.5;
    rawIntensity[i] = clamp01(0.7 * scaledEnergy + 0.3 * nt);

    if (validMetric(t?.valence)) {
      rawValence[i] = clamp01(t.valence / 100);
      valenceIndices.push(i);
    }
  }

  computeBlendedQuantiles(rawIntensity, allIndices, intensity);
  computeBlendedQuantiles(rawValence, valenceIndices, valence);

  return { normTempo, intensity, valence, validValenceCount: valenceIndices.length };
}

function waveTarget(t) {
  if (t <= 0) return 0.55;
  if (t >= 1) return 0.65;
  for (let k = 1; k < WAVE_KNOTS.length; k += 1) {
    const [t0, y0] = WAVE_KNOTS[k - 1];
    const [t1, y1] = WAVE_KNOTS[k];
    if (t <= t1) {
      return y0 + ((t - t0) / (t1 - t0)) * (y1 - y0);
    }
  }
  return 0.65;
}

function arcTargetValue(arc, t) {
  if (arc === 'warmup-peak') return t;
  if (arc === 'peak-cooldown') return 1 - t;
  if (arc === 'wave') return waveTarget(t);
  if (arc === 'staircase') {
    if (t < 0.25) return 0.3;
    if (t < 0.5) return 0.55;
    if (t < 0.75) return 0.8;
    return 0.95;
  }
  if (arc === 'tempo-ramp') return t;
  return NaN;
}

function moodTargetValue(moodDirection, t) {
  if (moodDirection === 'dark-to-bright') return 0.15 + 0.7 * t;
  if (moodDirection === 'bright-to-dark') return 0.85 - 0.7 * t;
  return NaN;
}

function dynamicMoodSwitchBonus(a, b, biasCode) {
  if (!a || !b || biasCode === BIAS_STEADY) return 0;
  const cw = (b.number - a.number + 12) % 12;
  if (biasCode === BIAS_BUILD && a.letter === 'A' && b.letter === 'B' && cw === 3) return 0.08;
  if (biasCode === BIAS_COOLDOWN && a.letter === 'B' && b.letter === 'A' && cw === 9) return 0.08;
  return 0;
}

function buildSchedule(arc, moodActive, moodDirection, length) {
  const hasShape = arc !== 'smooth';
  const arcTargetAt = new Float64Array(length);
  const moodTargetAt = new Float64Array(length);
  const stepBiasAt = new Int8Array(length);
  const denom = Math.max(1, length - 1);

  for (let i = 0; i < length; i += 1) {
    const t = length > 1 ? i / denom : 0;
    arcTargetAt[i] = hasShape ? arcTargetValue(arc, t) : NaN;
    moodTargetAt[i] = moodActive ? moodTargetValue(moodDirection, t) : NaN;
  }

  let uniformBias = BIAS_STEADY;
  let isUniformBias = true;
  const biasChanges = new Int32Array(length + 1);
  if (hasShape && length > 1) {
    for (let i = 1; i < length; i += 1) {
      const slope = arcTargetAt[i] - arcTargetAt[i - 1];
      const bias = slope > 0.01 ? BIAS_BUILD : slope < -0.01 ? BIAS_COOLDOWN : BIAS_STEADY;
      stepBiasAt[i] = bias;
      if (i === 1) {
        uniformBias = bias;
      } else {
        if (bias !== uniformBias) isUniformBias = false;
        biasChanges[i] = biasChanges[i - 1] + (bias !== stepBiasAt[i - 1] ? 1 : 0);
      }
    }
    biasChanges[length] = biasChanges[length - 1];
  }

  return { arcTargetAt, moodTargetAt, stepBiasAt, biasChanges, uniformBias, isUniformBias };
}

function buildArtistTables(tracks, artistWindow, targetLength) {
  const n = tracks.length;
  const artistId = new Int32Array(n).fill(-1);
  const idByName = new Map();
  const counts = [];

  for (let i = 0; i < n; i += 1) {
    const name = primaryArtist(tracks[i]);
    if (!name) continue;
    let id = idByName.get(name);
    if (id === undefined) {
      id = counts.length;
      idByName.set(name, id);
      counts.push(0);
    }
    artistId[i] = id;
    counts[id] += 1;
  }

  const m = Math.max(1, targetLength);
  const artistWindowById = new Int32Array(counts.length);
  let maxArtistW = 0;
  for (let id = 0; id < counts.length; id += 1) {
    const count = counts[id];
    let wa = 0;
    if (artistWindow > 0 && count > 1) {
      if (artistWindow === 1) {
        wa = count < m ? 1 : 0;
      } else {
        wa = Math.max(0, Math.min(artistWindow, Math.floor(m / count) - 1));
      }
    }
    artistWindowById[id] = wa;
    if (wa > maxArtistW) maxArtistW = wa;
  }

  return { artistId, artistWindowById, maxArtistW };
}

/**
 * Everything one ordering run shares. Position-invariant pair components (`keyBase`, `tempo`,
 * `meterPenalty`) are cached once per `(from, to)` pair in a flat `Float64Array` (or sparse `Map`
 * above `MEMO_TABLE_MAX_TRACKS`), while slope-aware energy steps, arc/mood target fit, and
 * adaptive windowed artist penalties are evaluated dynamically.
 */
function makeContext(
  tracks,
  {
    arc = 'smooth',
    harmonicStyle = 'classic',
    artistWindow = 1,
    moodDirection = 'off',
    targetLength = null,
  }: any = {},
) {
  const n = tracks.length;
  const m = targetLength !== null ? targetLength : n;
  const normalizedArc = normalizeArc(arc);
  const style = normalizeHarmonicStyle(harmonicStyle);
  const weights = HARMONIC_STYLE_WEIGHTS[style];
  const wWindow = normalizeArtistWindow(artistWindow);
  const normalizedMood = normalizeMoodDirection(moodDirection);

  const { normTempo, intensity, valence, validValenceCount } = buildTrackMetrics(tracks);
  const moodActive = normalizedMood !== 'off' && n > 0 && validValenceCount * 2 >= n;
  const hasShape = normalizedArc !== 'smooth';
  const alphaArc = hasShape ? 0.45 : moodActive ? 0.25 : 0;
  const boostMultiplier = style === 'dynamic' ? 2 : 1;
  const isDynamic = style === 'dynamic';
  const isTempoRamp = normalizedArc === 'tempo-ramp';

  const { arcTargetAt, moodTargetAt, stepBiasAt, biasChanges, uniformBias, isUniformBias } =
    buildSchedule(normalizedArc, moodActive, normalizedMood, m);
  const { artistId, artistWindowById, maxArtistW } = buildArtistTables(tracks, wWindow, m);

  // Each track's key, tempo, energy, and meter are prepared once, not once per pair.
  const prepared = tracks.map(prepareTrack);
  const tempos = new Float64Array(n);
  const energies = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    tempos[i] = validBpm(prepared[i].tempo) ? prepared[i].tempo : NaN;
    energies[i] = validMetric(prepared[i].energy) ? prepared[i].energy : NaN;
  }

  const evalPairForBias = (from, to, keyBase, rest, biasCode) => {
    const biasName = BIAS_NAMES[biasCode];
    const fromP = prepared[from];
    const toP = prepared[to];
    let keyBonus = boostMultiplier * harmonicBiasBonus(fromP.key, toP.key, biasName);
    if (isDynamic) keyBonus += dynamicMoodSwitchBonus(fromP.key, toP.key, biasCode);
    const key = Math.min(1, keyBase + keyBonus);
    const eFrom = energies[from];
    const eTo = energies[to];
    const slopeEnergy = eFrom === eFrom && eTo === eTo ? energyScore(eFrom, eTo, biasName) : 0.5;
    return key * weights.key + rest + slopeEnergy * weights.energy;
  };

  const computeRest = (from, to, comp) => {
    let rest = comp.tempo * weights.tempo - comp.meterPenalty;
    if (isTempoRamp) {
      const fT = tempos[from];
      const tT = tempos[to];
      if (fT === fT && tT === tT && tT < fT * TEMPO_RAMP_TOLERANCE) {
        rest -= TEMPO_RAMP_DROP_PENALTY;
      }
    }
    return rest;
  };

  let pairAt;
  if (n <= MEMO_TABLE_MAX_TRACKS && isUniformBias) {
    const table = new Float64Array(n * n).fill(NaN);
    pairAt = (from, to) => {
      const idx = from * n + to;
      let val = table[idx];
      if (val !== val) {
        const comp = scoreComponents(prepared[from], prepared[to]);
        val = evalPairForBias(from, to, comp.keyBase, computeRest(from, to, comp), uniformBias);
        table[idx] = val;
      }
      return val;
    };
  } else if (n <= MEMO_TABLE_MAX_TRACKS) {
    // Cache the dominant bias (usually steady) in a single flat Float64Array and rare non-dominant
    // biases in a lightweight Map so multi-bias arcs (e.g. staircase with 3 jump seams) avoid
    // allocating multiple n*n typed arrays.
    const biasCounts = [0, 0, 0];
    for (let i = 1; i < m; i += 1) biasCounts[stepBiasAt[i]] += 1;
    let dominantBias = BIAS_STEADY;
    if (biasCounts[BIAS_BUILD] > biasCounts[dominantBias]) dominantBias = BIAS_BUILD;
    if (biasCounts[BIAS_COOLDOWN] > biasCounts[dominantBias]) dominantBias = BIAS_COOLDOWN;

    const dominantTable = new Float64Array(n * n).fill(NaN);
    const otherCache = new Map();
    pairAt = (from, to, seamIndex) => {
      const biasCode = stepBiasAt[seamIndex];
      const idx = from * n + to;
      if (biasCode === dominantBias) {
        let val = dominantTable[idx];
        if (val !== val) {
          const comp = scoreComponents(prepared[from], prepared[to]);
          val = evalPairForBias(from, to, comp.keyBase, computeRest(from, to, comp), dominantBias);
          dominantTable[idx] = val;
        }
        return val;
      }
      const key = idx * 3 + biasCode;
      let val = otherCache.get(key);
      if (val === undefined) {
        const comp = scoreComponents(prepared[from], prepared[to]);
        val = evalPairForBias(from, to, comp.keyBase, computeRest(from, to, comp), biasCode);
        otherCache.set(key, val);
      }
      return val;
    };
  } else {
    const cached = new Map();
    pairAt = (from, to, seamIndex) => {
      const idx = from * n + to;
      let entry = cached.get(idx);
      if (entry === undefined) {
        const comp = scoreComponents(prepared[from], prepared[to]);
        entry = { keyBase: comp.keyBase, rest: computeRest(from, to, comp) };
        cached.set(idx, entry);
      }
      const biasCode = isUniformBias ? uniformBias : stepBiasAt[seamIndex];
      return evalPairForBias(from, to, entry.keyBase, entry.rest, biasCode);
    };
  }

  const shapeValues = isTempoRamp ? normTempo : intensity;
  let arcFit;
  if (alphaArc === 0) {
    arcFit = () => 0;
  } else if (hasShape && moodActive) {
    arcFit = (trackIdx, pos) => {
      const shapeFit = 1 - Math.abs(shapeValues[trackIdx] - arcTargetAt[pos]);
      const v = valence[trackIdx];
      const moodFit = v === v ? 1 - Math.abs(v - moodTargetAt[pos]) : 1;
      return 0.7 * shapeFit + 0.3 * moodFit;
    };
  } else if (hasShape) {
    arcFit = (trackIdx, pos) => 1 - Math.abs(shapeValues[trackIdx] - arcTargetAt[pos]);
  } else {
    arcFit = (trackIdx, pos) => {
      const v = valence[trackIdx];
      return v === v ? 1 - Math.abs(v - moodTargetAt[pos]) : 1;
    };
  }

  const seamDenom = Math.max(1, m - 1);
  const pairWeight = (1 - alphaArc) / seamDenom;
  const arcWeight = m > 0 ? alphaArc / m : 0;
  const penaltyWeight = 1 / seamDenom;

  return {
    n,
    m,
    tracks,
    arc: normalizedArc,
    harmonicStyle: style,
    artistWindow: wWindow,
    moodDirection: normalizedMood,
    moodActive,
    hasShape,
    alphaArc,
    pairWeight,
    arcWeight,
    penaltyWeight,
    pairAt,
    arcFit,
    intensity,
    normTempo,
    valence,
    artistId,
    artistWindowById,
    maxArtistW,
    isUniformBias,
    biasChanges,
  };
}

function totalScore(ctx, order) {
  const len = order.length;
  if (len === 0) return 0;
  if (len === 1) return ctx.alphaArc > 0 ? ctx.alphaArc * ctx.arcFit(order[0], 0) : 0;

  const {
    pairAt,
    arcFit,
    alphaArc,
    pairWeight,
    arcWeight,
    penaltyWeight,
    artistId,
    artistWindowById,
    maxArtistW,
  } = ctx;

  let pairSum = 0;
  for (let i = 1; i < len; i += 1) {
    pairSum += pairAt(order[i - 1], order[i], i);
  }

  let total = pairWeight * pairSum;

  if (alphaArc > 0) {
    let arcSum = 0;
    for (let i = 0; i < len; i += 1) {
      arcSum += arcFit(order[i], i);
    }
    total += arcWeight * arcSum;
  }

  if (maxArtistW > 0) {
    let penSum = 0;
    for (let q = 1; q < len; q += 1) {
      const aid = artistId[order[q]];
      if (aid < 0) continue;
      const wa = artistWindowById[aid];
      if (wa <= 0) continue;
      const maxD = wa < q ? wa : q;
      for (let d = 1; d <= maxD; d += 1) {
        if (artistId[order[q - d]] === aid) {
          penSum += ARTIST_REPEAT_PENALTY * ((wa - d + 1) / wa);
        }
      }
    }
    total -= penaltyWeight * penSum;
  }

  return total;
}

/**
 * Total quality of an ordered tracklist under the given arc, harmonic style, artist window, and
 * mood direction objective:
 * `(1 - alpha_arc) * mean(pairTerm) + alpha_arc * mean(arcFit) - mean(artistWindowPenalty)`.
 */
export function scoreOrder(
  order,
  { arc = 'smooth', harmonicStyle = 'classic', artistWindow = 1, moodDirection = 'off' }: any = {},
) {
  if (!Array.isArray(order) || order.length === 0) return 0;
  const ctx = makeContext(order, { arc, harmonicStyle, artistWindow, moodDirection });
  const identity = new Int32Array(order.length);
  for (let i = 0; i < order.length; i += 1) identity[i] = i;
  return totalScore(ctx, identity);
}

/**
 * Which track, if any, is fixed at each position: `slots[position]` is a track index or -1.
 *
 * The start pin takes position 0 and the end pin the last one. Locked tracks take the position they
 * ask for; when that is past the end of the list (it shrank) or already taken, the nearest free
 * position, looking earlier first. Unknown URIs are ignored, so a stale pin never breaks ordering.
 */
function resolveSlots(tracks, { startUri = null, endUri = null, fixed = null }: any = {}) {
  const n = tracks.length;
  const slots = new Int32Array(n).fill(-1);
  const placed = new Uint8Array(n);
  const indexOfUri = (uri) => (uri ? tracks.findIndex((track) => track?.uri === uri) : -1);
  const place = (track, position) => {
    slots[position] = track;
    placed[track] = 1;
  };

  const start = indexOfUri(startUri);
  if (start >= 0) place(start, 0);

  const end = indexOfUri(endUri);
  if (end >= 0 && !placed[end] && n > 1) place(end, n - 1);

  const wanted = [];
  for (const entry of Array.isArray(fixed) ? fixed : []) {
    const track = indexOfUri(entry?.uri);
    const index = Number(entry?.index);
    if (track < 0 || !Number.isFinite(index)) continue;
    wanted.push({ track, index: Math.max(0, Math.min(n - 1, Math.round(index))) });
  }
  // Earlier positions first, and for two locks on one position the track earlier in the list, so
  // the outcome never depends on the order the locks were made in.
  wanted.sort((a, b) => a.index - b.index || a.track - b.track);
  for (const { track, index } of wanted) {
    if (placed[track]) continue;
    for (let distance = 0; distance < n; distance += 1) {
      const before = index - distance;
      const after = index + distance;
      if (before >= 0 && slots[before] < 0) {
        place(track, before);
        break;
      }
      if (after < n && slots[after] < 0) {
        place(track, after);
        break;
      }
    }
  }
  return slots;
}

/**
 * The track each constraint holds at each position, as an array the length of the list with `null`
 * where the position is free. For callers that lay an order out around fixed tracks themselves.
 */
export function fixedSlots(tracks, constraints: any = {}) {
  if (!Array.isArray(tracks)) return [];
  const slots = resolveSlots(tracks, constraints || {});
  return Array.from(slots, (track) => (track >= 0 ? tracks[track] : null));
}

/** How many starts a list of this size gets, so a long list still orders within the budget. */
function defaultStarts(n) {
  if (n <= 200) return 8;
  if (n <= 400) return 6;
  if (n <= 800) return 3;
  if (n <= MEMO_TABLE_MAX_TRACKS) return 2;
  return 1;
}

/**
 * The tracks to try opening with, best guess first, when the start is not pinned.
 */
function startCandidates(ctx, free, limit) {
  const { tracks, arc, intensity } = ctx;
  if (free.length === 0) return [];

  if (arc === 'warmup-peak' || arc === 'staircase') {
    return free
      .slice()
      .sort((a, b) => intensity[a] - intensity[b] || a - b)
      .slice(0, limit);
  }
  if (arc === 'peak-cooldown') {
    return free
      .slice()
      .sort((a, b) => intensity[b] - intensity[a] || a - b)
      .slice(0, limit);
  }
  if (arc === 'wave') {
    return free
      .slice()
      .sort((a, b) => Math.abs(intensity[a] - 0.55) - Math.abs(intensity[b] - 0.55) || a - b)
      .slice(0, limit);
  }
  if (arc === 'tempo-ramp') {
    return free
      .slice()
      .sort((a, b) => {
        const ta = validBpm(tracks[a]?.tempo) ? tracks[a].tempo : Infinity;
        const tb = validBpm(tracks[b]?.tempo) ? tracks[b].tempo : Infinity;
        return ta - tb || a - b;
      })
      .slice(0, limit);
  }

  const timed = free.filter((track) => validBpm(tracks[track]?.tempo));
  if (timed.length === 0) return [free[0]];
  const byTempo = timed.slice().sort((a, b) => tracks[a].tempo - tracks[b].tempo || a - b);

  const median = tracks[byTempo[Math.floor(byTempo.length / 2)]].tempo;
  let nearest = timed[0];
  let nearestDistance = Infinity;
  for (const track of timed) {
    const distance = Math.abs(tracks[track].tempo - median);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = track;
    }
  }

  const picks = [nearest];
  for (const fraction of [0, 1, 0.25, 0.75, 0.5, 0.125, 0.875]) {
    const pick = byTempo[Math.round(fraction * (byTempo.length - 1))];
    if (!picks.includes(pick)) picks.push(pick);
  }
  return picks.slice(0, limit);
}

/**
 * Greedy nearest-neighbour fill, position by position. Works for both full-crate ordering
 * (`slots.length === ctx.n`) and subset construction (`slots.length === K <= ctx.n`).
 */
function greedyOrder(ctx, slots, first) {
  const {
    n,
    pairAt,
    arcFit,
    alphaArc,
    pairWeight,
    arcWeight,
    penaltyWeight,
    artistId,
    artistWindowById,
    maxArtistW,
  } = ctx;
  const k = slots.length;
  const order = new Int32Array(k);
  const taken = new Uint8Array(n);
  for (let p = 0; p < k; p += 1) {
    if (slots[p] >= 0) taken[slots[p]] = 1;
  }
  if (first >= 0) taken[first] = 1;
  const pool = [];
  for (let track = 0; track < n; track += 1) {
    if (!taken[track]) pool.push(track);
  }

  for (let p = 0; p < k; p += 1) {
    if (slots[p] >= 0) {
      order[p] = slots[p];
      continue;
    }
    if (p === 0 && first >= 0) {
      order[0] = first;
      continue;
    }

    const prev = p > 0 ? order[p - 1] : -1;
    const next = p + 1 < k ? slots[p + 1] : -1;
    let bestIndex = 0;
    let bestScore = -Infinity;

    for (let i = 0; i < pool.length; i += 1) {
      const candidate = pool[i];
      let score = prev >= 0 ? pairWeight * pairAt(prev, candidate, p) : 0;
      if (alphaArc > 0) score += arcWeight * arcFit(candidate, p);
      if (next >= 0) score += pairWeight * pairAt(candidate, next, p + 1);

      if (maxArtistW > 0) {
        const aid = artistId[candidate];
        if (aid >= 0) {
          const wa = artistWindowById[aid];
          if (wa > 0) {
            const backMax = wa < p ? wa : p;
            for (let d = 1; d <= backMax; d += 1) {
              if (artistId[order[p - d]] === aid) {
                score -= penaltyWeight * (ARTIST_REPEAT_PENALTY * ((wa - d + 1) / wa));
              }
            }
            const fwdMax = wa < k - 1 - p ? wa : k - 1 - p;
            for (let d = 1; d <= fwdMax; d += 1) {
              const fixedTrack = slots[p + d];
              if (fixedTrack >= 0 && artistId[fixedTrack] === aid) {
                score -= penaltyWeight * (ARTIST_REPEAT_PENALTY * ((wa - d + 1) / wa));
              }
            }
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    order[p] = pool.splice(bestIndex, 1)[0];
  }
  return order;
}

function artistRangePenalty(ctx, order, start, end) {
  const { penaltyWeight, artistId, artistWindowById, maxArtistW } = ctx;
  if (maxArtistW <= 0) return 0;
  const len = order.length;
  const winLo = start - maxArtistW > 0 ? start - maxArtistW : 0;
  const winHi = end + maxArtistW < len - 1 ? end + maxArtistW : len - 1;
  let penSum = 0;
  for (let q = winLo + 1; q <= winHi; q += 1) {
    const aid = artistId[order[q]];
    if (aid < 0) continue;
    const wa = artistWindowById[aid];
    if (wa <= 0) continue;
    const distLimit = q - winLo;
    const maxD = wa < distLimit ? wa : distLimit;
    for (let d = 1; d <= maxD; d += 1) {
      if (artistId[order[q - d]] === aid) {
        penSum += ARTIST_REPEAT_PENALTY * ((wa - d + 1) / wa);
      }
    }
  }
  return penaltyWeight * penSum;
}

/**
 * Exact objective contribution of indices `[start..end]`, every edge touching them, and every
 * windowed artist-spacing pair touching `[start..end]` (evaluated over `[start - W .. end + W]`).
 */
function rangeScore(ctx, order, start, end) {
  const { pairAt, arcFit, alphaArc, pairWeight, arcWeight, maxArtistW } = ctx;
  const len = order.length;
  const lo = start > 0 ? start : 0;
  const hi = end < len - 1 ? end : len - 1;
  let total = 0;

  const edgeStart = lo > 1 ? lo : 1;
  const edgeEnd = hi + 1 < len - 1 ? hi + 1 : len - 1;
  let pairSum = 0;
  for (let i = edgeStart; i <= edgeEnd; i += 1) {
    pairSum += pairAt(order[i - 1], order[i], i);
  }
  total += pairWeight * pairSum;

  if (alphaArc > 0) {
    let arcSum = 0;
    for (let i = lo; i <= hi; i += 1) {
      arcSum += arcFit(order[i], i);
    }
    total += arcWeight * arcSum;
  }

  if (maxArtistW > 0) {
    total -= artistRangePenalty(ctx, order, lo, hi);
  }

  return total;
}

function reverseSegment(array, left, right) {
  let l = left;
  let r = right;
  while (l < r) {
    const held = array[l];
    array[l] = array[r];
    array[r] = held;
    l += 1;
    r -= 1;
  }
}

/**
 * Monotonic local search under the unified objective:
 * 1. Exact adjacent swaps.
 * 2. 2-opt segment reversals `[i..j]`.
 * 3. Or-opt block relocations for `k in {1, 2, 3}` within `MAX_OPT_SPAN = 20`.
 * 4. Swaps of two free tracks across fixed positions when fixed tracks split free slots.
 *
 * Every move evaluates exact before/after scores over `[lo - W .. hi + W]` (merging overlapping
 * windows on non-adjacent swaps when `j - i <= 2 * W + 1`), so the objective strictly improves or
 * stays equal and never degrades.
 */
function optimize(ctx, order, slots) {
  const n = order.length;
  if (n < 3) return order;

  const maxSpan = MAX_OPT_SPAN;
  const maxPasses = n > 250 ? 5 : MAX_OPT_PASSES;
  const maxArtistW = ctx.maxArtistW;

  const fixedBefore = new Int32Array(n);
  const fixedAfter = new Int32Array(n);
  let last = -1;
  for (let p = 0; p < n; p += 1) {
    if (slots[p] >= 0) last = p;
    fixedBefore[p] = last;
  }
  last = n;
  for (let p = n - 1; p >= 0; p -= 1) {
    if (slots[p] >= 0) last = p;
    fixedAfter[p] = last;
  }
  const isFixed = (p) => slots[p] >= 0;

  let split = false;
  let freeSeen = false;
  let fixedAfterFree = false;
  for (let p = 0; p < n && !split; p += 1) {
    if (isFixed(p)) fixedAfterFree = freeSeen;
    else if (fixedAfterFree) split = true;
    else freeSeen = true;
  }

  const {
    pairAt,
    arcFit,
    alphaArc,
    pairWeight,
    arcWeight,
    penaltyWeight,
    artistId,
    artistWindowById,
    isUniformBias,
    biasChanges,
  } = ctx;

  const fastEdge = (u, v, seamIdx) => {
    let val = pairWeight * pairAt(u, v, seamIdx);
    if (maxArtistW === 1) {
      const aid = artistId[v];
      if (aid >= 0 && aid === artistId[u] && artistWindowById[aid] === 1) {
        val -= penaltyWeight * ARTIST_REPEAT_PENALTY;
      }
    }
    return val;
  };

  const prefixPen = maxArtistW > 1 ? new Float64Array(n) : null;
  const rebuildPrefixPen = () => {
    if (!prefixPen) return;
    let acc = 0;
    prefixPen[0] = 0;
    for (let q = 1; q < n; q += 1) {
      const aid = artistId[order[q]];
      if (aid >= 0) {
        const wa = artistWindowById[aid];
        if (wa > 0) {
          const maxD = wa < q ? wa : q;
          for (let d = 1; d <= maxD; d += 1) {
            if (artistId[order[q - d]] === aid) {
              acc += penaltyWeight * (ARTIST_REPEAT_PENALTY * ((wa - d + 1) / wa));
            }
          }
        }
      }
      prefixPen[q] = acc;
    }
  };
  const maxPenDropIn = (lo, hi) => {
    const winHi = hi + maxArtistW < n - 1 ? hi + maxArtistW : n - 1;
    return prefixPen[winHi] - (lo > 0 ? prefixPen[lo - 1] : 0);
  };

  for (let pass = 0; pass < maxPasses; pass += 1) {
    let improved = false;

    // 1. Exact adjacent swaps.
    for (let i = 0; i < n - 1; i += 1) {
      if (isFixed(i) || isFixed(i + 1)) continue;
      const before = rangeScore(ctx, order, i, i + 1);
      reverseSegment(order, i, i + 1);
      const after = rangeScore(ctx, order, i, i + 1);
      if (after > before + EPS) {
        improved = true;
      } else {
        reverseSegment(order, i, i + 1);
      }
    }

    if (prefixPen) rebuildPrefixPen();

    // 2. 2-opt segment reversals.
    for (let i = 0; i < n - 1; i += 1) {
      if (isFixed(i)) continue;
      const jLimit = Math.min(n - 1, i + maxSpan, fixedAfter[i] - 1);
      if (jLimit < i + 2) continue;

      const spanLo = i > 1 ? i : 1;
      const spanHi = jLimit + 1 < n - 1 ? jLimit + 1 : n - 1;
      const uniformSpan = isUniformBias || biasChanges[spanHi] === biasChanges[spanLo];

      if (uniformSpan) {
        const seamRef = spanLo;
        const prevI = i > 0 ? order[i - 1] : -1;
        let oi = order[i];
        let fwdPairSum = pairAt(oi, order[i + 1], seamRef);
        let revPairSum = pairAt(order[i + 1], oi, seamRef);

        for (let j = i + 2; j <= jLimit; j += 1) {
          const oj = order[j];
          const prevJ = order[j - 1];
          fwdPairSum += pairAt(prevJ, oj, seamRef);
          revPairSum += pairAt(oj, prevJ, seamRef);

          const nextJ = j + 1 < n ? order[j + 1] : -1;
          let delta =
            pairWeight *
            ((prevI >= 0 ? pairAt(prevI, oj, seamRef) - pairAt(prevI, oi, seamRef) : 0) +
              (nextJ >= 0 ? pairAt(oi, nextJ, seamRef) - pairAt(oj, nextJ, seamRef) : 0) +
              (revPairSum - fwdPairSum));

          if (alphaArc > 0) {
            let posDelta = 0;
            for (let p = i; p <= j; p += 1) {
              const t = order[p];
              posDelta += arcFit(t, i + j - p) - arcFit(t, p);
            }
            delta += arcWeight * posDelta;
          }

          if (maxArtistW === 1) {
            // Reversing [i..j] preserves all internal adjacencies; only the two boundary seams change.
            let penDelta = 0;
            if (prevI >= 0) {
              const pAid = artistId[prevI];
              if (pAid >= 0 && artistWindowById[pAid] === 1) {
                if (artistId[oj] === pAid) penDelta += ARTIST_REPEAT_PENALTY;
                if (artistId[oi] === pAid) penDelta -= ARTIST_REPEAT_PENALTY;
              }
            }
            if (nextJ >= 0) {
              const nAid = artistId[nextJ];
              if (nAid >= 0 && artistWindowById[nAid] === 1) {
                if (artistId[oi] === nAid) penDelta += ARTIST_REPEAT_PENALTY;
                if (artistId[oj] === nAid) penDelta -= ARTIST_REPEAT_PENALTY;
              }
            }
            delta -= penaltyWeight * penDelta;
          } else if (maxArtistW > 1) {
            if (delta + maxPenDropIn(i, j) <= EPS) continue;
            const penBefore = artistRangePenalty(ctx, order, i, j);
            reverseSegment(order, i, j);
            const penAfter = artistRangePenalty(ctx, order, i, j);
            delta -= penAfter - penBefore;
            if (delta > EPS) {
              improved = true;
              rebuildPrefixPen();
              oi = order[i];
              fwdPairSum = 0;
              revPairSum = 0;
              for (let p = i + 1; p <= j; p += 1) {
                fwdPairSum += pairAt(order[p - 1], order[p], seamRef);
                revPairSum += pairAt(order[p], order[p - 1], seamRef);
              }
              continue;
            }
            reverseSegment(order, i, j);
            continue;
          }

          if (delta > EPS) {
            reverseSegment(order, i, j);
            improved = true;
            oi = order[i];
            const tmp = fwdPairSum;
            fwdPairSum = revPairSum;
            revPairSum = tmp;
          }
        }
        continue;
      }

      for (let j = i + 2; j <= jLimit; j += 1) {
        const before = rangeScore(ctx, order, i, j);
        reverseSegment(order, i, j);
        const after = rangeScore(ctx, order, i, j);
        if (after > before + EPS) {
          improved = true;
          if (prefixPen) rebuildPrefixPen();
        } else {
          reverseSegment(order, i, j);
        }
      }
    }

    // 3. Or-opt: relocate a contiguous block of length k in {1, 2, 3} within MAX_OPT_SPAN.
    const kMax = n > 250 && pass >= 1 ? 1 : 3;
    for (let k = 1; k <= kMax; k += 1) {
      if (n <= k + 1) continue;
      for (let i = 0; i <= n - k; i += 1) {
        if (isFixed(i) || fixedAfter[i] < i + k) continue;
        const jLo = Math.max(0, i - maxSpan, fixedBefore[i] + 1);
        const jHi = Math.min(n - k, i + maxSpan, fixedAfter[i] - k);
        if (jLo >= jHi) continue;

        const b0 = order[i];
        const b1 = k > 1 ? order[i + 1] : 0;
        const b2 = k > 2 ? order[i + 2] : 0;
        const lastB = k === 1 ? b0 : k === 2 ? b1 : b2;

        const spanLo = jLo > 1 ? jLo : 1;
        const spanHi = jHi + k < n - 1 ? jHi + k : n - 1;
        const uniformSpan = isUniformBias || biasChanges[spanHi] === biasChanges[spanLo];

        if (uniformSpan && maxArtistW <= 1) {
          const seamRef = spanLo;
          const prevI = i > 0 ? order[i - 1] : -1;
          const nextI = i + k < n ? order[i + k] : -1;
          const removeEdgeDelta =
            (prevI >= 0 && nextI >= 0 ? fastEdge(prevI, nextI, seamRef) : 0) -
            (prevI >= 0 ? fastEdge(prevI, b0, seamRef) : 0) -
            (nextI >= 0 ? fastEdge(lastB, nextI, seamRef) : 0);

          let bestTarget = -1;
          let bestGain = EPS;

          // Scan left: j = i - 1 down to jLo.
          let shiftPosDelta = 0;
          for (let j = i - 1; j >= jLo; j -= 1) {
            if (alphaArc > 0) {
              const moved = order[j];
              shiftPosDelta += arcWeight * (arcFit(moved, j + k) - arcFit(moved, j));
            }
            if (k === 1 && j === i - 1) continue;
            const left = j > 0 ? order[j - 1] : -1;
            const right = order[j];
            const insertEdgeDelta =
              (left >= 0 ? fastEdge(left, b0, seamRef) : 0) +
              fastEdge(lastB, right, seamRef) -
              (left >= 0 ? fastEdge(left, right, seamRef) : 0);

            let blockPosDelta = 0;
            if (alphaArc > 0) {
              blockPosDelta = arcWeight * (arcFit(b0, j) - arcFit(b0, i));
              if (k > 1) blockPosDelta += arcWeight * (arcFit(b1, j + 1) - arcFit(b1, i + 1));
              if (k > 2) blockPosDelta += arcWeight * (arcFit(b2, j + 2) - arcFit(b2, i + 2));
            }

            const gain = removeEdgeDelta + insertEdgeDelta + shiftPosDelta + blockPosDelta;
            if (gain > bestGain) {
              bestGain = gain;
              bestTarget = j;
            }
          }

          // Scan right: j = i + 1 up to jHi.
          shiftPosDelta = 0;
          for (let j = i + 1; j <= jHi; j += 1) {
            if (alphaArc > 0) {
              const moved = order[j + k - 1];
              shiftPosDelta += arcWeight * (arcFit(moved, j - 1) - arcFit(moved, j + k - 1));
            }
            const left = order[j + k - 1];
            const right = j + k < n ? order[j + k] : -1;
            const insertEdgeDelta =
              fastEdge(left, b0, seamRef) +
              (right >= 0 ? fastEdge(lastB, right, seamRef) : 0) -
              (right >= 0 ? fastEdge(left, right, seamRef) : 0);

            let blockPosDelta = 0;
            if (alphaArc > 0) {
              blockPosDelta = arcWeight * (arcFit(b0, j) - arcFit(b0, i));
              if (k > 1) blockPosDelta += arcWeight * (arcFit(b1, j + 1) - arcFit(b1, i + 1));
              if (k > 2) blockPosDelta += arcWeight * (arcFit(b2, j + 2) - arcFit(b2, i + 2));
            }

            const gain = removeEdgeDelta + insertEdgeDelta + shiftPosDelta + blockPosDelta;
            if (gain > bestGain) {
              bestGain = gain;
              bestTarget = j;
            }
          }

          if (bestTarget >= 0) {
            if (bestTarget < i) {
              order.copyWithin(bestTarget + k, bestTarget, i);
            } else {
              order.copyWithin(i, i + k, bestTarget + k);
            }
            order[bestTarget] = b0;
            if (k > 1) order[bestTarget + 1] = b1;
            if (k > 2) order[bestTarget + 2] = b2;
            improved = true;
          }
          continue;
        }

        if (uniformSpan && maxArtistW > 1) {
          // O(1) edge + position delta with exact O(1) prefixPen upper-bound filter.
          const seamRef = spanLo;
          const prevI = i > 0 ? order[i - 1] : -1;
          const nextI = i + k < n ? order[i + k] : -1;
          const removeEdgeDelta =
            pairWeight *
            ((prevI >= 0 && nextI >= 0 ? pairAt(prevI, nextI, seamRef) : 0) -
              (prevI >= 0 ? pairAt(prevI, b0, seamRef) : 0) -
              (nextI >= 0 ? pairAt(lastB, nextI, seamRef) : 0));

          let applied = false;
          let shiftPosDelta = 0;
          for (let j = i - 1; j >= jLo; j -= 1) {
            if (alphaArc > 0) {
              const moved = order[j];
              shiftPosDelta += arcWeight * (arcFit(moved, j + k) - arcFit(moved, j));
            }
            if (k === 1 && j === i - 1) continue;
            const left = j > 0 ? order[j - 1] : -1;
            const right = order[j];
            const insertEdgeDelta =
              pairWeight *
              ((left >= 0 ? pairAt(left, b0, seamRef) : 0) +
                pairAt(lastB, right, seamRef) -
                (left >= 0 ? pairAt(left, right, seamRef) : 0));
            let blockPosDelta = 0;
            if (alphaArc > 0) {
              blockPosDelta = arcWeight * (arcFit(b0, j) - arcFit(b0, i));
              if (k > 1) blockPosDelta += arcWeight * (arcFit(b1, j + 1) - arcFit(b1, i + 1));
              if (k > 2) blockPosDelta += arcWeight * (arcFit(b2, j + 2) - arcFit(b2, i + 2));
            }
            const baseGain = removeEdgeDelta + insertEdgeDelta + shiftPosDelta + blockPosDelta;
            if (baseGain + maxPenDropIn(j, i + k - 1) <= EPS) continue;

            const penBefore = artistRangePenalty(ctx, order, j, i + k - 1);
            order.copyWithin(j + k, j, i);
            order[j] = b0;
            if (k > 1) order[j + 1] = b1;
            if (k > 2) order[j + 2] = b2;
            const penAfter = artistRangePenalty(ctx, order, j, i + k - 1);
            if (baseGain - (penAfter - penBefore) > EPS) {
              improved = true;
              applied = true;
              rebuildPrefixPen();
              break;
            }
            order.copyWithin(j, j + k, i + k);
            order[i] = b0;
            if (k > 1) order[i + 1] = b1;
            if (k > 2) order[i + 2] = b2;
          }

          if (applied) continue;

          shiftPosDelta = 0;
          for (let j = i + 1; j <= jHi; j += 1) {
            if (alphaArc > 0) {
              const moved = order[j + k - 1];
              shiftPosDelta += arcWeight * (arcFit(moved, j - 1) - arcFit(moved, j + k - 1));
            }
            const left = order[j + k - 1];
            const right = j + k < n ? order[j + k] : -1;
            const insertEdgeDelta =
              pairWeight *
              (pairAt(left, b0, seamRef) +
                (right >= 0 ? pairAt(lastB, right, seamRef) : 0) -
                (right >= 0 ? pairAt(left, right, seamRef) : 0));
            let blockPosDelta = 0;
            if (alphaArc > 0) {
              blockPosDelta = arcWeight * (arcFit(b0, j) - arcFit(b0, i));
              if (k > 1) blockPosDelta += arcWeight * (arcFit(b1, j + 1) - arcFit(b1, i + 1));
              if (k > 2) blockPosDelta += arcWeight * (arcFit(b2, j + 2) - arcFit(b2, i + 2));
            }
            const baseGain = removeEdgeDelta + insertEdgeDelta + shiftPosDelta + blockPosDelta;
            if (baseGain + maxPenDropIn(i, j + k - 1) <= EPS) continue;

            const penBefore = artistRangePenalty(ctx, order, i, j + k - 1);
            order.copyWithin(i, i + k, j + k);
            order[j] = b0;
            if (k > 1) order[j + 1] = b1;
            if (k > 2) order[j + 2] = b2;
            const penAfter = artistRangePenalty(ctx, order, i, j + k - 1);
            if (baseGain - (penAfter - penBefore) > EPS) {
              improved = true;
              rebuildPrefixPen();
              break;
            }
            order.copyWithin(i + k, i, j);
            order[i] = b0;
            if (k > 1) order[i + 1] = b1;
            if (k > 2) order[i + 2] = b2;
          }
          continue;
        }

        // General exact path across stepBias transition boundaries.
        for (let j = jLo; j <= jHi; j += 1) {
          if (j === i || (k === 1 && j === i - 1)) continue;
          const lo = j < i ? j : i;
          const hi = j < i ? i + k - 1 : j + k - 1;
          const before = rangeScore(ctx, order, lo, hi);

          if (j < i) {
            order.copyWithin(j + k, j, i);
          } else {
            order.copyWithin(i, i + k, j + k);
          }
          order[j] = b0;
          if (k > 1) order[j + 1] = b1;
          if (k > 2) order[j + 2] = b2;

          const after = rangeScore(ctx, order, lo, hi);
          if (after > before + EPS) {
            improved = true;
            if (prefixPen) rebuildPrefixPen();
            break;
          }

          if (j < i) {
            order.copyWithin(j, j + k, i + k);
          } else {
            order.copyWithin(i + k, i, j);
          }
          order[i] = b0;
          if (k > 1) order[i + 1] = b1;
          if (k > 2) order[i + 2] = b2;
        }
      }
    }

    // 4. Swaps of two free tracks across fixed positions.
    if (split) {
      const overlapDist = 2 * maxArtistW + 1;
      for (let i = 0; i < n - 2; i += 1) {
        if (isFixed(i)) continue;
        const jLimit = Math.min(n - 1, i + maxSpan);
        for (let j = i + 2; j <= jLimit; j += 1) {
          if (isFixed(j)) continue;
          const merged = j - i <= overlapDist;
          const before = merged
            ? rangeScore(ctx, order, i, j)
            : rangeScore(ctx, order, i, i) + rangeScore(ctx, order, j, j);
          const held = order[i];
          order[i] = order[j];
          order[j] = held;
          const after = merged
            ? rangeScore(ctx, order, i, j)
            : rangeScore(ctx, order, i, i) + rangeScore(ctx, order, j, j);
          if (after > before + EPS) {
            improved = true;
          } else {
            order[j] = order[i];
            order[i] = held;
          }
        }
      }
    }

    if (!improved) break;
  }

  return order;
}

/**
 * Sequences tracks into a playable DJ set under the chosen arc, harmonic style, artist spacing,
 * and optional mood direction.
 */
export function orderSet(
  tracks,
  {
    startUri = null,
    arc = 'smooth',
    harmonicStyle = 'classic',
    artistWindow = 1,
    moodDirection = 'off',
    constraints = null,
    starts = null,
  }: any = {},
) {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];
  if (tracks.length === 1) return tracks.slice();

  const n = tracks.length;
  const slots = resolveSlots(tracks, {
    startUri: constraints?.startUri ?? startUri,
    endUri: constraints?.endUri ?? null,
    fixed: constraints?.fixed ?? null,
  });
  const ctx = makeContext(tracks, { arc, harmonicStyle, artistWindow, moodDirection });

  // -1 stands for "position 0 is fixed": one run, nothing to choose.
  let openers = [-1];
  if (slots[0] < 0) {
    const taken = new Uint8Array(n);
    for (let p = 0; p < n; p += 1) {
      if (slots[p] >= 0) taken[slots[p]] = 1;
    }
    const free = [];
    for (let track = 0; track < n; track += 1) {
      if (!taken[track]) free.push(track);
    }
    const limit = Number.isFinite(starts) && starts >= 1 ? Math.floor(starts) : defaultStarts(n);
    openers = startCandidates(ctx, free, limit);
  }

  let best = null;
  let bestScore = -Infinity;
  for (const first of openers) {
    const order = optimize(ctx, greedyOrder(ctx, slots, first), slots);
    const score = totalScore(ctx, order);
    if (best === null || score > bestScore + EPS) {
      best = order;
      bestScore = score;
    }
  }

  return Array.from(best, (track: number) => tracks[track]);
}

/** Backwards-compatible alias for `orderSet`. */
export function sequenceTracks(tracks, opts: any = {}) {
  return orderSet(tracks, opts);
}

/**
 * Resolves pinned start/end and proportionally scaled interior locks into a `K`-slot array of
 * original track indices (or `-1` where free).
 */
function resolveSubsetSlots(n, k, startIdx, endIdx, fixedEntries) {
  const slots = new Int32Array(k).fill(-1);
  const placed = new Uint8Array(n);
  const place = (track, pos) => {
    slots[pos] = track;
    placed[track] = 1;
  };

  if (startIdx >= 0 && k > 0) place(startIdx, 0);
  if (endIdx >= 0 && !placed[endIdx] && k > 1) place(endIdx, k - 1);

  for (const { track, index } of fixedEntries) {
    if (placed[track]) continue;
    if (k <= 2) {
      for (let p = 0; p < k; p += 1) {
        if (slots[p] < 0) {
          place(track, p);
          break;
        }
      }
      continue;
    }

    const scaled = 1 + Math.round((index / Math.max(1, n - 1)) * Math.max(0, k - 3));
    const clamped = Math.max(1, Math.min(k - 2, scaled));
    let placedInterior = false;
    for (let d = 0; d <= k - 2; d += 1) {
      const before = clamped - d;
      const after = clamped + d;
      if (before >= 1 && slots[before] < 0) {
        place(track, before);
        placedInterior = true;
        break;
      }
      if (after <= k - 2 && slots[after] < 0) {
        place(track, after);
        placedInterior = true;
        break;
      }
    }
    if (!placedInterior) {
      for (let d = 0; d < k; d += 1) {
        const before = clamped - d;
        const after = clamped + d;
        if (before >= 0 && slots[before] < 0) {
          place(track, before);
          break;
        }
        if (after < k && slots[after] < 0) {
          place(track, after);
          break;
        }
      }
    }
  }

  return slots;
}

/**
 * Selects and orders a timed subset of `tracks` targeting `targetMinutes`, honoring pinned
 * start/end tracks and proportionally scaled interior locks.
 *
 * Returns `{ order, excluded, overBudgetFloor }`.
 */
export function selectAndOrderSubset(
  tracks,
  {
    targetMinutes = null,
    arc = 'smooth',
    harmonicStyle = 'classic',
    artistWindow = 1,
    moodDirection = 'off',
    constraints = null,
    starts = null,
  }: any = {},
) {
  if (!Array.isArray(tracks) || tracks.length === 0) {
    return { order: [], excluded: [], overBudgetFloor: false };
  }

  const opts = { arc, harmonicStyle, artistWindow, moodDirection, constraints, starts };
  if (!Number.isFinite(targetMinutes) || targetMinutes <= 0) {
    return { order: orderSet(tracks, opts), excluded: [], overBudgetFloor: false };
  }

  const n = tracks.length;
  const targetMs = targetMinutes * 60_000;
  const durations = new Float64Array(n);
  let fullDurationMs = 0;
  for (let i = 0; i < n; i += 1) {
    const dur = effectiveTrackDurationMs(tracks[i]);
    durations[i] = dur;
    fullDurationMs += dur;
  }

  const indexOfUri = (uri) => (uri ? tracks.findIndex((t) => t?.uri === uri) : -1);
  const startIdx = indexOfUri(constraints?.startUri ?? null);
  const rawEndIdx = indexOfUri(constraints?.endUri ?? null);
  const endIdx = rawEndIdx >= 0 && rawEndIdx !== startIdx ? rawEndIdx : -1;

  const heldSet = new Set<number>();
  if (startIdx >= 0) heldSet.add(startIdx);
  if (endIdx >= 0) heldSet.add(endIdx);

  const fixedEntries = [];
  for (const entry of Array.isArray(constraints?.fixed) ? constraints.fixed : []) {
    const trackIdx = indexOfUri(entry?.uri);
    const idx = Number(entry?.index);
    if (trackIdx < 0 || !Number.isFinite(idx) || heldSet.has(trackIdx)) continue;
    heldSet.add(trackIdx);
    fixedEntries.push({ track: trackIdx, index: Math.max(0, Math.min(n - 1, Math.round(idx))) });
  }
  fixedEntries.sort((a, b) => a.index - b.index || a.track - b.track);

  const heldCount = heldSet.size;
  let heldDurationMs = 0;
  for (const idx of heldSet) heldDurationMs += durations[idx];

  // If held (pinned + locked) tracks already exceed the target duration, keep all held tracks
  // as the duration floor and exclude the rest.
  if (heldCount > 0 && heldDurationMs > targetMs) {
    const slots = resolveSubsetSlots(n, heldCount, startIdx, endIdx, fixedEntries);
    const heldOrder = Array.from(slots, (idx: number) => tracks[idx]);
    const excluded = tracks.filter((_, idx) => !heldSet.has(idx));
    return { order: heldOrder, excluded, overBudgetFloor: true };
  }

  // Whole crate already fits within targetMinutes.
  if (fullDurationMs <= targetMs) {
    return { order: orderSet(tracks, opts), excluded: [], overBudgetFloor: false };
  }

  // Estimate initial K from median effective track duration.
  const sortedDurs = Array.from(durations).sort((a, b) => a - b);
  const medianDur = sortedDurs[Math.floor(sortedDurs.length / 2)];
  const minK = Math.min(n, Math.max(2, heldCount));
  const initialK = Math.max(minK, Math.min(n, Math.round(targetMs / medianDur)));

  const durationPenalty = (durMs) =>
    0.5 * (Math.abs(durMs - targetMs) / Math.max(60_000, targetMs));
  const sumDuration = (orderArr) => {
    let sum = 0;
    for (let i = 0; i < orderArr.length; i += 1) sum += durations[orderArr[i]];
    return sum;
  };

  const evaluateSubset = (orderArr) => {
    const subTracks = Array.from(orderArr, (idx: number) => tracks[idx]);
    const subScore = scoreOrder(subTracks, {
      arc,
      harmonicStyle,
      artistWindow,
      moodDirection,
    });
    const durMs = sumDuration(orderArr);
    return { subScore, durMs, combined: subScore - durationPenalty(durMs) };
  };

  // Multi-start greedy subset construction for initialK.
  const initSlots = resolveSubsetSlots(n, initialK, startIdx, endIdx, fixedEntries);
  const initCtx = makeContext(tracks, {
    arc,
    harmonicStyle,
    artistWindow,
    moodDirection,
    targetLength: initialK,
  });

  let openers = [-1];
  if (initSlots[0] < 0) {
    const free = [];
    for (let idx = 0; idx < n; idx += 1) {
      if (!heldSet.has(idx)) free.push(idx);
    }
    const limit =
      Number.isFinite(starts) && starts >= 1 ? Math.floor(starts) : Math.min(6, defaultStarts(n));
    openers = startCandidates(initCtx, free, limit);
  }

  let bestOrder: number[] = [];
  let bestEval = { subScore: -Infinity, durMs: 0, combined: -Infinity };
  for (const first of openers) {
    const candidate = Array.from(greedyOrder(initCtx, initSlots, first));
    const ev = evaluateSubset(candidate);
    if (bestOrder.length === 0 || ev.combined > bestEval.combined + EPS) {
      bestOrder = candidate;
      bestEval = ev;
    }
  }

  // Up to 4 rounds of 1-for-1 unlocked replacement + add/drop duration trimming.
  for (let round = 0; round < SUBSET_REFINE_ROUNDS; round += 1) {
    let changed = false;
    const k = bestOrder.length;
    const slots = resolveSubsetSlots(n, k, startIdx, endIdx, fixedEntries);
    const inOrder = new Uint8Array(n);
    for (let i = 0; i < k; i += 1) inOrder[bestOrder[i]] = 1;

    // 1. 1-for-1 unlocked replacement against unselected candidates (original index tie-break).
    for (let p = 0; p < k; p += 1) {
      if (slots[p] >= 0) continue;
      const original = bestOrder[p];
      let bestCand = -1;
      let bestCandEval = bestEval;

      for (let cand = 0; cand < n; cand += 1) {
        if (inOrder[cand]) continue;
        bestOrder[p] = cand;
        const ev = evaluateSubset(bestOrder);
        if (ev.combined > bestCandEval.combined + EPS) {
          bestCand = cand;
          bestCandEval = ev;
        }
      }

      if (bestCand >= 0) {
        inOrder[original] = 0;
        inOrder[bestCand] = 1;
        bestOrder[p] = bestCand;
        bestEval = bestCandEval;
        changed = true;
      } else {
        bestOrder[p] = original;
      }
    }

    // 2. Add/drop duration trimming toward targetMs (stopping within ±180_000 ms when no move
    // improves combined objective + duration error).
    for (let step = 0; step < n; step += 1) {
      const diffMs = bestEval.durMs - targetMs;
      const withinTolerance = Math.abs(diffMs) <= SUBSET_DURATION_TOLERANCE_MS;
      const curK = bestOrder.length;
      const curInOrder = new Uint8Array(n);
      for (let i = 0; i < curK; i += 1) curInOrder[bestOrder[i]] = 1;

      if (diffMs < 0 && curK < n) {
        // Consider adding one unselected track into its best unlocked position.
        const nextK = curK + 1;
        const nextSlots = resolveSubsetSlots(n, nextK, startIdx, endIdx, fixedEntries);
        const freeBase = bestOrder.filter((idx) => !heldSet.has(idx));
        let bestAdded = null;
        let bestAddedEval = bestEval;
        let bestErr = Math.abs(diffMs);

        for (let cand = 0; cand < n; cand += 1) {
          if (curInOrder[cand]) continue;
          const newDur = bestEval.durMs + durations[cand];
          const newErr = Math.abs(newDur - targetMs);
          if (withinTolerance && newErr >= bestErr) continue;

          // Try inserting cand at the position in freeBase with best local pair fit.
          const insertAt = freeBase.length;
          const nextFree = freeBase.slice();
          nextFree.splice(insertAt, 0, cand);
          const trial = new Array(nextK);
          let fi = 0;
          for (let pos = 0; pos < nextK; pos += 1) {
            trial[pos] = nextSlots[pos] >= 0 ? nextSlots[pos] : nextFree[fi++];
          }
          const ev = evaluateSubset(trial);
          const improves =
            ev.combined > bestAddedEval.combined + EPS ||
            (!withinTolerance &&
              newErr < bestErr - 1000 &&
              ev.combined >= bestAddedEval.combined - 0.05);
          if (improves) {
            bestAdded = trial;
            bestAddedEval = ev;
            bestErr = newErr;
          }
        }

        if (bestAdded) {
          bestOrder = bestAdded;
          bestEval = bestAddedEval;
          changed = true;
          continue;
        }
        break;
      }

      if (diffMs > 0 && curK > minK) {
        // Consider dropping one unlocked track.
        const nextK = curK - 1;
        const nextSlots = resolveSubsetSlots(n, nextK, startIdx, endIdx, fixedEntries);
        const freeBase = bestOrder.filter((idx) => !heldSet.has(idx));
        let bestDropped = null;
        let bestDroppedEval = bestEval;
        let bestErr = Math.abs(diffMs);

        for (let fi = 0; fi < freeBase.length; fi += 1) {
          const dropIdx = freeBase[fi];
          const newDur = bestEval.durMs - durations[dropIdx];
          const newErr = Math.abs(newDur - targetMs);
          if (withinTolerance && newErr >= bestErr) continue;

          const nextFree = freeBase.slice(0, fi).concat(freeBase.slice(fi + 1));
          const trial = new Array(nextK);
          let ptr = 0;
          for (let pos = 0; pos < nextK; pos += 1) {
            trial[pos] = nextSlots[pos] >= 0 ? nextSlots[pos] : nextFree[ptr++];
          }
          const ev = evaluateSubset(trial);
          const improves =
            ev.combined > bestDroppedEval.combined + EPS ||
            (!withinTolerance &&
              newErr < bestErr - 1000 &&
              ev.combined >= bestDroppedEval.combined - 0.05);
          if (improves) {
            bestDropped = trial;
            bestDroppedEval = ev;
            bestErr = newErr;
          }
        }

        if (bestDropped) {
          bestOrder = bestDropped;
          bestEval = bestDroppedEval;
          changed = true;
          continue;
        }
        break;
      }

      break;
    }

    if (!changed) break;
  }

  // Final optimize() pass on the chosen subset with its proportionally scaled constraints.
  const finalK = bestOrder.length;
  const finalSlotsOrig = resolveSubsetSlots(n, finalK, startIdx, endIdx, fixedEntries);
  const subsetTracks = bestOrder.map((idx) => tracks[idx]);
  const posByOrigIdx = new Map();
  for (let p = 0; p < finalK; p += 1) posByOrigIdx.set(bestOrder[p], p);

  const subSlots = new Int32Array(finalK).fill(-1);
  for (let p = 0; p < finalK; p += 1) {
    if (finalSlotsOrig[p] >= 0) {
      subSlots[p] = posByOrigIdx.get(finalSlotsOrig[p]);
    }
  }

  const subCtx = makeContext(subsetTracks, { arc, harmonicStyle, artistWindow, moodDirection });
  const initialSubOrder = new Int32Array(finalK);
  for (let p = 0; p < finalK; p += 1) initialSubOrder[p] = p;
  const optimizedSub = optimize(subCtx, initialSubOrder, subSlots);

  const finalOrder = Array.from(optimizedSub, (p: number) => subsetTracks[p]);
  const selectedSet = new Set(bestOrder);
  const excluded = tracks.filter((_, idx) => !selectedSet.has(idx));

  return { order: finalOrder, excluded, overBudgetFloor: false };
}

/**
 * Evaluates every consecutive transition in an ordered set so the UI can render inline seam badges,
 * flag rough transitions, and suggest outliers for one-click exclusion.
 */
export function scoreSeams(ordered) {
  if (!Array.isArray(ordered) || ordered.length < 2) {
    return {
      totalScore: 0,
      averageScore: 0,
      seams: [],
      roughIndices: [],
      outlierIndices: [],
    };
  }

  const seams = [];
  const roughIndices = [];
  let total = 0;

  for (let i = 1; i < ordered.length; i += 1) {
    const assessment = assessTransition(ordered[i - 1], ordered[i]);
    total += assessment.score;
    seams.push({
      index: i,
      fromIndex: i - 1,
      toIndex: i,
      from: ordered[i - 1],
      to: ordered[i],
      ...assessment,
    });
    if (assessment.level === 'clash') roughIndices.push(i);
  }

  // A track is an outlier when every transition touching it is a clash.
  const outlierIndices = [];
  for (let i = 0; i < ordered.length; i += 1) {
    const incoming = i > 0 ? seams[i - 1] : null;
    const outgoing = i < ordered.length - 1 ? seams[i] : null;
    const incident = [incoming, outgoing].filter(Boolean);
    if (incident.length > 0 && incident.every((seam) => seam.level === 'clash')) {
      outlierIndices.push(i);
    }
  }

  return {
    totalScore: total,
    averageScore: total / seams.length,
    seams,
    roughIndices,
    outlierIndices,
  };
}
