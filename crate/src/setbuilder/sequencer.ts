/**
 * Ordering a list so consecutive tracks mix cleanly.
 *
 * Pure: takes plain track objects and returns them reordered. Uses greedy nearest-neighbour
 * followed by monotonic local search (3-edge adjacent swaps, 2-opt segment reversals, and Or-opt
 * single-track relocations) under one unified objective so optimization strictly improves or holds
 * `scoreOrder` and never degrades it.
 */

import { assessTransition, suggestScore } from '../music/mixing.ts';
import {
  camelotFromKey,
  isValidKey,
  keyFromCamelot,
  keyName,
  normalizeCamelot,
} from '../music/theory.ts';

const ARC_POSITION_WEIGHT = 0.25;
const MAX_OPT_PASSES = 12;
const MAX_OPT_SPAN = 20;
const EPS = 1e-12;

function validBpm(bpm) {
  return typeof bpm === 'number' && Number.isFinite(bpm) && bpm > 0;
}

function validEnergy(energy) {
  return typeof energy === 'number' && Number.isFinite(energy);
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
  const energy = validEnergy(info.energy)
    ? info.energy
    : validEnergy(track.energy)
      ? track.energy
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
    time_signature: timeSignature,
  };
}

function biasForArc(arc) {
  if (arc === 'warmup-peak') return 'build';
  if (arc === 'peak-cooldown') return 'cooldown';
  return 'steady';
}

function buildIntensityMap(tracks) {
  const energies = tracks.map((t) => t.energy).filter(validEnergy);
  const tempos = tracks.map((t) => t.tempo).filter(validBpm);

  const minE = energies.length ? Math.min(...energies) : 0;
  const maxE = energies.length ? Math.max(...energies) : 100;
  const spanE = maxE - minE;

  const minT = tempos.length ? Math.min(...tempos) : 60;
  const maxT = tempos.length ? Math.max(...tempos) : 180;
  const spanT = maxT - minT;

  const map = new Map();
  for (const track of tracks) {
    const hasE = validEnergy(track.energy);
    const hasT = validBpm(track.tempo);

    const eNorm = hasE ? (spanE > 0 ? (track.energy - minE) / spanE : track.energy / 100) : null;
    const tNorm = hasT ? (spanT > 0 ? (track.tempo - minT) / spanT : 0.5) : null;

    let intensity = 0.5;
    if (eNorm !== null && tNorm !== null) intensity = 0.7 * eNorm + 0.3 * tNorm;
    else if (eNorm !== null) intensity = eNorm;
    else if (tNorm !== null) intensity = tNorm;

    map.set(track, Math.max(0, Math.min(1, intensity)));
  }
  return map;
}

function positionScore(track, index, total, arc, intensityMap) {
  if (arc !== 'warmup-peak' && arc !== 'peak-cooldown') return 0;
  const progress = total > 1 ? index / (total - 1) : 0;
  const target = arc === 'warmup-peak' ? progress : 1 - progress;
  const intensity = intensityMap.get(track) ?? 0.5;
  return ARC_POSITION_WEIGHT * (1 - Math.abs(intensity - target));
}

function edgeScore(from, to, bias) {
  return suggestScore(from, to, { bias });
}

/**
 * Total quality of an ordered tracklist under the given arc objective.
 *
 * For `'smooth'` (default), this is the sum of consecutive `suggestScore` transitions.
 * For `'warmup-peak'` and `'peak-cooldown'`, it combines biased transition scores with position
 * alignment along the ascending or descending energy/BPM curve.
 */
export function scoreOrder(order, { arc = 'smooth' }: any = {}) {
  if (!Array.isArray(order) || order.length === 0) return 0;
  const bias = biasForArc(arc);
  const intensityMap = arc === 'smooth' ? null : buildIntensityMap(order);

  let total = 0;
  for (let i = 1; i < order.length; i += 1) {
    total += edgeScore(order[i - 1], order[i], bias);
  }
  if (intensityMap) {
    for (let i = 0; i < order.length; i += 1) {
      total += positionScore(order[i], i, order.length, arc, intensityMap);
    }
  }
  return total;
}

function startIndex(pool, startUri, arc, intensityMap) {
  if (startUri) {
    const found = pool.findIndex((track) => track.uri === startUri);
    if (found >= 0) return found;
  }

  if (arc === 'warmup-peak' || arc === 'peak-cooldown') {
    let bestIdx = 0;
    let bestVal = arc === 'warmup-peak' ? Infinity : -Infinity;
    for (let i = 0; i < pool.length; i += 1) {
      const val = intensityMap.get(pool[i]) ?? 0.5;
      if (arc === 'warmup-peak' ? val < bestVal : val > bestVal) {
        bestVal = val;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  const tempos = pool
    .map((track) => track.tempo)
    .filter(validBpm)
    .sort((a, b) => a - b);
  if (tempos.length === 0) return 0;

  const median = tempos[Math.floor(tempos.length / 2)];
  let bestIndex = -1;
  let bestDistance = Infinity;
  for (let i = 0; i < pool.length; i += 1) {
    const bpm = pool[i].tempo;
    if (!validBpm(bpm)) continue;
    const distance = Math.abs(bpm - median);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i;
    }
  }
  return bestIndex >= 0 ? bestIndex : 0;
}

/** Exact objective contribution of indices `[start..end]` and every edge touching them. */
function rangeScore(order, start, end, edge, arc, intensityMap) {
  const n = order.length;
  const lo = Math.max(0, start);
  const hi = Math.min(n - 1, end);
  let total = 0;

  const edgeStart = Math.max(1, lo);
  const edgeEnd = Math.min(n - 1, hi + 1);
  for (let i = edgeStart; i <= edgeEnd; i += 1) {
    total += edge(order[i - 1], order[i]);
  }
  if (intensityMap) {
    for (let i = lo; i <= hi; i += 1) {
      total += positionScore(order[i], i, n, arc, intensityMap);
    }
  }
  return total;
}

function reverseSegment(array, left, right) {
  let l = left;
  let r = right;
  while (l < r) {
    [array[l], array[r]] = [array[r], array[l]];
    l += 1;
    r -= 1;
  }
}

/**
 * Monotonic local search under the unified objective:
 * 1. Exact 3-edge adjacent swaps (`(i-1,i)`, `(i,i+1)`, and `(i+1,i+2)`).
 * 2. 2-opt segment reversals `[i..j]`.
 * 3. Or-opt single-track relocations (moving a misplaced track into its best seam).
 *
 * Every move evaluates exact before/after scores over the full affected span (handling asymmetric
 * transitions such as `+7` semitone boosts, pitch ratios, and arc curves), so `scoreOrder` can
 * strictly improve or stay equal and never degrade.
 */
function optimize(order, { arc = 'smooth', lockStart = true }: any = {}) {
  const n = order.length;
  if (n < 3) return order;

  const bias = biasForArc(arc);
  const intensityMap = arc === 'smooth' ? null : buildIntensityMap(order);
  const minIdx = lockStart ? 1 : 0;
  // How far a reversal or a relocation may reach. Always capped: an uncapped search is cubic in
  // the list length and froze the client for over a second at 120 tracks, for an order no better
  // than the capped one. Lists up to the cap are still searched in full.
  const maxSpan = MAX_OPT_SPAN;

  // The search asks for the same pair's score many times over, and each one is a full key, tempo
  // and energy comparison, so every pair is scored once and remembered for this run.
  const ids = new Map();
  order.forEach((track, index) => ids.set(track, index));
  const scored = new Map();
  const edge = (from, to) => {
    const pair = ids.get(from) * n + ids.get(to);
    let score = scored.get(pair);
    if (score === undefined) {
      score = edgeScore(from, to, bias);
      scored.set(pair, score);
    }
    return score;
  };

  for (let pass = 0; pass < MAX_OPT_PASSES; pass += 1) {
    let improved = false;

    // 1. Exact 3-edge adjacent swaps (includes the right boundary `(i+1, i+2)`).
    for (let i = minIdx; i < n - 1; i += 1) {
      const before = rangeScore(order, i, i + 1, edge, arc, intensityMap);
      [order[i], order[i + 1]] = [order[i + 1], order[i]];
      const after = rangeScore(order, i, i + 1, edge, arc, intensityMap);
      if (after > before + EPS) {
        improved = true;
      } else {
        [order[i], order[i + 1]] = [order[i + 1], order[i]];
      }
    }

    // 2. 2-opt segment reversals.
    for (let i = minIdx; i < n - 1; i += 1) {
      const jLimit = Math.min(n - 1, i + maxSpan);
      for (let j = i + 2; j <= jLimit; j += 1) {
        const before = rangeScore(order, i, j, edge, arc, intensityMap);
        reverseSegment(order, i, j);
        const after = rangeScore(order, i, j, edge, arc, intensityMap);
        if (after > before + EPS) {
          improved = true;
        } else {
          reverseSegment(order, i, j);
        }
      }
    }

    // 3. Or-opt: relocate a single track `i` into its best position `j`.
    // Relocating a single element never reverses any remaining edge, so only the 3 edges at the
    // removal and insertion points change (plus position scores on shifted indices for arcs).
    for (let i = minIdx; i < n; i += 1) {
      const item = order[i];
      let bestTarget = -1;
      let bestGain = EPS;

      const removeEdgeDelta =
        (i > 0 && i + 1 < n ? edge(order[i - 1], order[i + 1]) : 0) -
        (i > 0 ? edge(order[i - 1], item) : 0) -
        (i + 1 < n ? edge(item, order[i + 1]) : 0);

      const jLo = Math.max(minIdx, i - maxSpan);
      const jHi = Math.min(n - 1, i + maxSpan);
      for (let j = jLo; j <= jHi; j += 1) {
        if (j === i || j === i - 1) continue;
        const left = j < i ? (j > 0 ? order[j - 1] : null) : order[j];
        const right = j < i ? order[j] : j + 1 < n ? order[j + 1] : null;
        const insertEdgeDelta =
          (left ? edge(left, item) : 0) +
          (right ? edge(item, right) : 0) -
          (left && right ? edge(left, right) : 0);

        let posDelta = 0;
        if (intensityMap) {
          posDelta =
            positionScore(item, j, n, arc, intensityMap) -
            positionScore(item, i, n, arc, intensityMap);
          if (j < i) {
            for (let k = j; k < i; k += 1) {
              posDelta +=
                positionScore(order[k], k + 1, n, arc, intensityMap) -
                positionScore(order[k], k, n, arc, intensityMap);
            }
          } else {
            for (let k = i + 1; k <= j; k += 1) {
              posDelta +=
                positionScore(order[k], k - 1, n, arc, intensityMap) -
                positionScore(order[k], k, n, arc, intensityMap);
            }
          }
        }

        const gain = removeEdgeDelta + insertEdgeDelta + posDelta;
        if (gain > bestGain) {
          bestGain = gain;
          bestTarget = j;
        }
      }

      if (bestTarget >= 0) {
        order.splice(i, 1);
        order.splice(bestTarget, 0, item);
        improved = true;
      }
    }

    if (!improved) break;
  }

  return order;
}

/**
 * Sequences tracks into a playable DJ set under the chosen energy/BPM arc preset:
 * - `'smooth'` (default): maximize harmonic + tempo continuity
 * - `'warmup-peak'`: ascending energy & BPM trajectory
 * - `'peak-cooldown'`: descending energy & BPM trajectory
 */
export function orderSet(tracks, { startUri = null, arc = 'smooth' }: any = {}) {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];
  if (tracks.length === 1) return tracks.slice();

  const normalizedArc = arc === 'warmup-peak' || arc === 'peak-cooldown' ? arc : 'smooth';
  const bias = biasForArc(normalizedArc);
  const pool = tracks.slice();
  const intensityMap = normalizedArc === 'smooth' ? null : buildIntensityMap(pool);
  const total = pool.length;

  const firstIndex = startIndex(pool, startUri, normalizedArc, intensityMap);
  const first = pool.splice(firstIndex, 1)[0];
  const order = [first];

  while (pool.length > 0) {
    const prev = order[order.length - 1];
    const nextPos = order.length;
    let bestIndex = 0;
    let bestScore = -Infinity;

    for (let i = 0; i < pool.length; i += 1) {
      const candidate = pool[i];
      const score =
        edgeScore(prev, candidate, bias) +
        (intensityMap ? positionScore(candidate, nextPos, total, normalizedArc, intensityMap) : 0);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    order.push(pool.splice(bestIndex, 1)[0]);
  }

  return optimize(order, {
    arc: normalizedArc,
    lockStart: Boolean(startUri && order[0]?.uri === startUri),
  });
}

/** Backwards-compatible alias for `orderSet`. */
export function sequenceTracks(tracks, opts: any = {}) {
  return orderSet(tracks, opts);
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
  let totalScore = 0;

  for (let i = 1; i < ordered.length; i += 1) {
    const assessment = assessTransition(ordered[i - 1], ordered[i]);
    totalScore += assessment.score;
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
    totalScore,
    averageScore: totalScore / seams.length,
    seams,
    roughIndices,
    outlierIndices,
  };
}
