/**
 * Ordering a list so consecutive tracks mix cleanly.
 *
 * Pure: takes plain track objects and returns them reordered. Uses greedy nearest-neighbour
 * followed by monotonic local search (3-edge adjacent swaps, 2-opt segment reversals, and Or-opt
 * single-track relocations) under one unified objective so optimization strictly improves or holds
 * `scoreOrder` and never degrades it. Run from several openers, keeping the best, and around any
 * tracks the caller has fixed in place.
 */

import { assessTransition, prepareTrack, scorePrepared, suggestScore } from '../music/mixing.ts';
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
// What a transition loses when both tracks lead with the same artist. About the gap between staying
// in key and a ±1 move, so two tracks by one artist are split up when something else fits nearly as
// well, and still sit together when nothing does: a penalty, never a ban.
const ARTIST_REPEAT_PENALTY = 0.1;
// Pair scores are kept in one flat table per run, which is n² numbers. Past this many tracks the
// table would run to hundreds of megabytes, so longer lists fall back to a sparse map.
const MEMO_TABLE_MAX_TRACKS = 2048;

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

/** How well a track of this intensity suits position `index` of `total` on the arc's curve. */
function positionValue(intensity, index, total, arc) {
  const progress = total > 1 ? index / (total - 1) : 0;
  const target = arc === 'warmup-peak' ? progress : 1 - progress;
  return ARC_POSITION_WEIGHT * (1 - Math.abs(intensity - target));
}

function positionScore(track, index, total, arc, intensityMap) {
  if (arc !== 'warmup-peak' && arc !== 'peak-cooldown') return 0;
  return positionValue(intensityMap.get(track) ?? 0.5, index, total, arc);
}

/**
 * Total quality of an ordered tracklist under the given arc objective.
 *
 * For `'smooth'` (default), this is the sum of consecutive `pairScore` transitions.
 * For `'warmup-peak'` and `'peak-cooldown'`, it combines biased transition scores with position
 * alignment along the ascending or descending energy/BPM curve.
 */
export function scoreOrder(order, { arc = 'smooth' }: any = {}) {
  if (!Array.isArray(order) || order.length === 0) return 0;
  const bias = biasForArc(arc);
  const intensityMap = arc === 'smooth' ? null : buildIntensityMap(order);

  let total = 0;
  for (let i = 1; i < order.length; i += 1) {
    total += pairScore(order[i - 1], order[i], { bias });
  }
  if (intensityMap) {
    for (let i = 0; i < order.length; i += 1) {
      total += positionScore(order[i], i, order.length, arc, intensityMap);
    }
  }
  return total;
}

/**
 * Everything one ordering run shares. Tracks are handled by their index in the list from here on,
 * and every pair is scored once and remembered: the greedy pass, the local search and each extra
 * start all ask for the same pairs, and each answer is a full key, tempo and energy comparison.
 */
function makeContext(tracks, arc) {
  const n = tracks.length;
  const bias = biasForArc(arc);
  const intensityMap = arc === 'smooth' ? null : buildIntensityMap(tracks);
  const intensity = intensityMap ? tracks.map((track) => intensityMap.get(track) ?? 0.5) : null;

  // Each track's key is parsed and its artist read once, not once per pair it appears in.
  const prepared = tracks.map(prepareTrack);
  const artists = tracks.map(primaryArtist);
  const score = (from, to) =>
    scorePrepared(prepared[from], prepared[to], { bias }) -
    (artists[from] && artists[from] === artists[to] ? ARTIST_REPEAT_PENALTY : 0);

  let edge;
  if (n <= MEMO_TABLE_MAX_TRACKS) {
    const table = new Float64Array(n * n).fill(NaN);
    edge = (from, to) => {
      const pair = from * n + to;
      let value = table[pair];
      // NaN marks a pair not scored yet; it is the one value that is not equal to itself.
      if (value !== value) {
        value = score(from, to);
        table[pair] = value;
      }
      return value;
    };
  } else {
    const scored = new Map();
    edge = (from, to) => {
      const pair = from * n + to;
      let value = scored.get(pair);
      if (value === undefined) {
        value = score(from, to);
        scored.set(pair, value);
      }
      return value;
    };
  }

  const position = intensity
    ? (track, index) => positionValue(intensity[track], index, n, arc)
    : null;
  return { n, tracks, arc, edge, position, intensity };
}

function totalScore(ctx, order) {
  const { n, edge, position } = ctx;
  let total = 0;
  for (let i = 1; i < n; i += 1) total += edge(order[i - 1], order[i]);
  if (position) {
    for (let i = 0; i < n; i += 1) total += position(order[i], i);
  }
  return total;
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
  if (n <= 250) return 8;
  if (n <= 600) return 6;
  if (n <= 1200) return 4;
  if (n <= MEMO_TABLE_MAX_TRACKS) return 2;
  return 1;
}

/**
 * The tracks to try opening with, best guess first, when the start is not pinned.
 *
 * The first is the opener a single run has always used: the lowest (warm-up) or highest (cooldown)
 * intensity, or for a smooth set the track nearest the median tempo. The rest are fixed, spread-out
 * alternatives: the next most suitable intensities for an arc, and for a smooth set both ends of
 * the tempo range and points between, since a set that reads as one line often starts at an end.
 */
function startCandidates(ctx, free, limit) {
  const { tracks, arc, intensity } = ctx;
  if (free.length === 0) return [];

  if (intensity) {
    const sign = arc === 'warmup-peak' ? 1 : -1;
    return free
      .slice()
      .sort((a, b) => sign * (intensity[a] - intensity[b]) || a - b)
      .slice(0, limit);
  }

  const timed = free.filter((track) => validBpm(tracks[track].tempo));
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
 * Greedy nearest-neighbour fill, position by position. A fixed position takes its track; a free one
 * takes the unplaced track that best follows the previous one (and, on an arc, best suits the
 * position). When the next position is fixed, how well the candidate leads into that track counts
 * too, so a pinned end or a locked track is approached, not just arrived at.
 */
function greedyOrder(ctx, slots, first) {
  const { n, edge, position } = ctx;
  const order = new Int32Array(n);
  const taken = new Uint8Array(n);
  for (let p = 0; p < n; p += 1) {
    if (slots[p] >= 0) taken[slots[p]] = 1;
  }
  if (first >= 0) taken[first] = 1;
  const pool = [];
  for (let track = 0; track < n; track += 1) {
    if (!taken[track]) pool.push(track);
  }

  for (let p = 0; p < n; p += 1) {
    if (slots[p] >= 0) {
      order[p] = slots[p];
      continue;
    }
    if (p === 0 && first >= 0) {
      order[0] = first;
      continue;
    }

    const prev = p > 0 ? order[p - 1] : -1;
    const next = p + 1 < n ? slots[p + 1] : -1;
    let bestIndex = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < pool.length; i += 1) {
      const candidate = pool[i];
      let score = prev >= 0 ? edge(prev, candidate) : 0;
      if (position) score += position(candidate, p);
      if (next >= 0) score += edge(candidate, next);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    order[p] = pool.splice(bestIndex, 1)[0];
  }
  return order;
}

/** Exact objective contribution of indices `[start..end]` and every edge touching them. */
function rangeScore(ctx, order, start, end) {
  const { n, edge, position } = ctx;
  const lo = Math.max(0, start);
  const hi = Math.min(n - 1, end);
  let total = 0;

  const edgeStart = Math.max(1, lo);
  const edgeEnd = Math.min(n - 1, hi + 1);
  for (let i = edgeStart; i <= edgeEnd; i += 1) {
    total += edge(order[i - 1], order[i]);
  }
  if (position) {
    for (let i = lo; i <= hi; i += 1) {
      total += position(order[i], i);
    }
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
 * 1. Exact 3-edge adjacent swaps (`(i-1,i)`, `(i,i+1)`, and `(i+1,i+2)`).
 * 2. 2-opt segment reversals `[i..j]`.
 * 3. Or-opt single-track relocations (moving a misplaced track into its best seam).
 * 4. Only when fixed tracks split the free positions apart: swaps of two free tracks, which is the
 *    one way a track can get from one side of a locked track to the other.
 *
 * Every move evaluates exact before/after scores over the full affected span (handling asymmetric
 * transitions such as `+7` semitone boosts, pitch ratios, and arc curves), so the objective can
 * strictly improve or stay equal and never degrade. No move changes what sits at a fixed position:
 * a swap needs both positions free, and a reversal or a relocation never reaches across one.
 */
function optimize(ctx, order, slots) {
  const { n, edge, position } = ctx;
  if (n < 3) return order;

  // How far a reversal or a relocation may reach. Always capped: an uncapped search is cubic in
  // the list length and froze the client for over a second at 120 tracks, for an order no better
  // than the capped one. Lists up to the cap are still searched in full.
  const maxSpan = MAX_OPT_SPAN;

  // For each position, the nearest fixed position at or before it and at or after it (-1 and n
  // when there is none), so "does this move cross a fixed track" is one comparison.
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
  // True when some fixed position has free positions on both sides of it.
  let split = false;
  let freeSeen = false;
  let fixedAfterFree = false;
  for (let p = 0; p < n && !split; p += 1) {
    if (isFixed(p)) fixedAfterFree = freeSeen;
    else if (fixedAfterFree) split = true;
    else freeSeen = true;
  }

  for (let pass = 0; pass < MAX_OPT_PASSES; pass += 1) {
    let improved = false;

    // 1. Exact 3-edge adjacent swaps (includes the right boundary `(i+1, i+2)`).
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

    // 2. 2-opt segment reversals.
    for (let i = 0; i < n - 1; i += 1) {
      if (isFixed(i)) continue;
      const jLimit = Math.min(n - 1, i + maxSpan, fixedAfter[i] - 1);
      for (let j = i + 2; j <= jLimit; j += 1) {
        const before = rangeScore(ctx, order, i, j);
        reverseSegment(order, i, j);
        const after = rangeScore(ctx, order, i, j);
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
    for (let i = 0; i < n; i += 1) {
      if (isFixed(i)) continue;
      const item = order[i];
      let bestTarget = -1;
      let bestGain = EPS;

      const removeEdgeDelta =
        (i > 0 && i + 1 < n ? edge(order[i - 1], order[i + 1]) : 0) -
        (i > 0 ? edge(order[i - 1], item) : 0) -
        (i + 1 < n ? edge(item, order[i + 1]) : 0);

      const jLo = Math.max(0, i - maxSpan, fixedBefore[i] + 1);
      const jHi = Math.min(n - 1, i + maxSpan, fixedAfter[i] - 1);
      for (let j = jLo; j <= jHi; j += 1) {
        if (j === i || j === i - 1) continue;
        const left = j < i ? (j > 0 ? order[j - 1] : -1) : order[j];
        const right = j < i ? order[j] : j + 1 < n ? order[j + 1] : -1;
        const insertEdgeDelta =
          (left >= 0 ? edge(left, item) : 0) +
          (right >= 0 ? edge(item, right) : 0) -
          (left >= 0 && right >= 0 ? edge(left, right) : 0);

        let posDelta = 0;
        if (position) {
          posDelta = position(item, j) - position(item, i);
          if (j < i) {
            for (let k = j; k < i; k += 1) {
              posDelta += position(order[k], k + 1) - position(order[k], k);
            }
          } else {
            for (let k = i + 1; k <= j; k += 1) {
              posDelta += position(order[k], k - 1) - position(order[k], k);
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
        if (bestTarget < i) order.copyWithin(bestTarget + 1, bestTarget, i);
        else order.copyWithin(i, i + 1, bestTarget + 1);
        order[bestTarget] = item;
        improved = true;
      }
    }

    // 4. Swaps of two free tracks that are not neighbours, across whatever is fixed between them.
    if (split) {
      for (let i = 0; i < n - 2; i += 1) {
        if (isFixed(i)) continue;
        const jLimit = Math.min(n - 1, i + maxSpan);
        for (let j = i + 2; j <= jLimit; j += 1) {
          if (isFixed(j)) continue;
          // Two apart or more, the edges around `i` and around `j` are four different edges.
          const before = rangeScore(ctx, order, i, i) + rangeScore(ctx, order, j, j);
          const held = order[i];
          order[i] = order[j];
          order[j] = held;
          const after = rangeScore(ctx, order, i, i) + rangeScore(ctx, order, j, j);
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
 * Sequences tracks into a playable DJ set under the chosen energy/BPM arc preset:
 * - `'smooth'` (default): maximize harmonic + tempo continuity
 * - `'warmup-peak'`: ascending energy & BPM trajectory
 * - `'peak-cooldown'`: descending energy & BPM trajectory
 *
 * `constraints` fixes tracks in place: `startUri` opens the set, `endUri` closes it, and each
 * `{ uri, index }` in `fixed` stays at that position (see `fixedSlots` for how clashes resolve).
 * Everything else is ordered around them. With no constraints the whole list is free.
 *
 * When the start is not pinned, several openers are tried (`starts` caps how many, and 1 gives the
 * single greedy run) and the best-scoring order is kept. The first opener tried is the single run's
 * and a later one must beat it outright, so more starts can only match or improve the result, and
 * the same input always gives the same order.
 */
export function orderSet(
  tracks,
  { startUri = null, arc = 'smooth', constraints = null, starts = null }: any = {},
) {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];
  if (tracks.length === 1) return tracks.slice();

  const normalizedArc = arc === 'warmup-peak' || arc === 'peak-cooldown' ? arc : 'smooth';
  const n = tracks.length;
  const slots = resolveSlots(tracks, {
    startUri: constraints?.startUri ?? startUri,
    endUri: constraints?.endUri ?? null,
    fixed: constraints?.fixed ?? null,
  });
  const ctx = makeContext(tracks, normalizedArc);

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
