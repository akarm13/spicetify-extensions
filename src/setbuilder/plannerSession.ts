import { arcIcon } from '../ui/icons.ts';
import {
  estimateSetDurationMs,
  fixedSlots,
  orderSet,
  scoreSeams,
  selectAndOrderSubset,
} from './sequencer.ts';

/**
 * Pure stateful Set Planner session and option presets (no DOM, no Spicetify).
 */

export const ARC_PRESETS = [
  { id: 'smooth', label: 'Smooth', icon: arcIcon('M1 6 Q5 4 9 6 T17 6') },
  { id: 'warmup-peak', label: 'Warm-up → Peak', icon: arcIcon('M1 10 C6 10 10 4 17 2') },
  { id: 'peak-cooldown', label: 'Peak → Cooldown', icon: arcIcon('M1 2 C8 2 12 8 17 10') },
  { id: 'wave', label: 'Wave', icon: arcIcon('M1 7.5 L6 3 L10 8.5 L14 2 L17 6') },
  { id: 'staircase', label: 'Staircase', icon: arcIcon('M1 10 H5 V7.5 H9 V5 H13 V2.5 H17') },
  { id: 'tempo-ramp', label: 'Tempo ramp', icon: arcIcon('M1 10 L17 2') },
];

export const HARMONIC_STYLE_OPTIONS = [
  { id: 'classic', label: 'Classic' },
  { id: 'dynamic', label: 'Dynamic' },
  { id: 'tempo-first', label: 'Tempo-first' },
];

export const SET_LENGTH_OPTIONS = [
  { id: 'all', value: null, label: 'All' },
  { id: '30', value: 30, label: '30m' },
  { id: '60', value: 60, label: '60m' },
  { id: '90', value: 90, label: '90m' },
];

export const ARTIST_WINDOW_OPTIONS = [
  { id: '0', value: 0, label: 'Off' },
  { id: '1', value: 1, label: 'No repeats' },
  { id: '4', value: 4, label: 'Spread' },
];

export const MOOD_DIRECTION_OPTIONS = [
  { id: 'off', label: 'Off' },
  { id: 'dark-to-bright', label: 'Dark → Bright' },
  { id: 'bright-to-dark', label: 'Bright → Dark' },
];

function normalizeHarmonicStyle(value) {
  return HARMONIC_STYLE_OPTIONS.some((o) => o.id === value) ? value : 'classic';
}

function normalizeTargetMinutes(value) {
  if (value === null || value === undefined || value === 'all' || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function normalizeArtistWindow(value) {
  const num = Number(value);
  return num === 0 || num === 1 || num === 4 ? num : 1;
}

function normalizeMoodDirection(value) {
  return MOOD_DIRECTION_OPTIONS.some((o) => o.id === value) ? value : 'off';
}

export function formatApproxRuntime(ordered) {
  if (!Array.isArray(ordered) || ordered.length === 0) return '';
  const minutes = Math.max(1, Math.round(estimateSetDurationMs(ordered) / 60_000));
  return `~${minutes}m`;
}

export function formatBpmSpan(ordered) {
  if (!Array.isArray(ordered) || ordered.length === 0) return '';
  let min = Infinity;
  let max = -Infinity;
  for (const track of ordered) {
    const bpm = Number(track?.tempo);
    if (!Number.isFinite(bpm) || bpm <= 0) continue;
    if (bpm < min) min = bpm;
    if (bpm > max) max = bpm;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return '';
  const lo = Math.round(min);
  const hi = Math.round(max);
  return lo === hi ? `${lo} BPM` : `${lo}–${hi} BPM`;
}

export function activeOptionSummary(state) {
  const parts = [];
  if (state.harmonicStyle === 'dynamic') parts.push('Dynamic');
  else if (state.harmonicStyle === 'tempo-first') parts.push('Tempo-first');
  if (state.targetMinutes != null) parts.push(`${state.targetMinutes}m`);
  if (state.artistWindow === 0) parts.push('Artist off');
  else if (state.artistWindow === 4) parts.push('Spread');
  if (state.moodAvailable && state.moodDirection === 'dark-to-bright') parts.push('Dark → Bright');
  else if (state.moodAvailable && state.moodDirection === 'bright-to-dark')
    parts.push('Bright → Dark');
  return parts.join(' · ');
}

/** The tracks that cannot be ordered because Spotify has no key or BPM for them. */
export function tracksLeftOut(tracks, candidates) {
  const kept = new Set((candidates || []).map((candidate) => candidate.uri));
  return (tracks || []).filter((track) => track?.uri && !kept.has(track.uri));
}

export function createPlannerSession(
  candidates,
  {
    startUri = null,
    arc = 'smooth',
    harmonicStyle = 'classic',
    targetMinutes = null,
    artistWindow = 1,
    moodDirection = 'off',
  }: any = {},
) {
  const pool = Array.isArray(candidates) ? candidates.slice() : [];
  let currentArc = ARC_PRESETS.some((p) => p.id === arc) ? arc : 'smooth';
  let currentHarmonicStyle = normalizeHarmonicStyle(harmonicStyle);
  let currentTargetMinutes = normalizeTargetMinutes(targetMinutes);
  let currentArtistWindow = normalizeArtistWindow(artistWindow);
  let currentMoodDirection = normalizeMoodDirection(moodDirection);
  let excludeOutliers = false;
  let excludedUris = new Set();
  let pinnedStart = startUri && pool.some((t) => t.uri === startUri) ? startUri : null;
  let pinnedEnd = null;
  const locked = new Set();
  let manual = false;
  let order = [];
  let subsetExcludedCount = 0;
  let overBudgetFloor = false;
  let state;

  const valenceCount = pool.filter(
    (t) => typeof t?.valence === 'number' && Number.isFinite(t.valence),
  ).length;
  const valenceCoverage = pool.length > 0 ? valenceCount / pool.length : 0;
  const moodAvailable = pool.length > 0 && valenceCoverage >= 0.5;

  const activeTracks = () =>
    excludeOutliers ? pool.filter((t) => !excludedUris.has(t.uri)) : pool;
  const isHeld = (uri) => uri === pinnedStart || uri === pinnedEnd || locked.has(uri);
  const constraints = () => ({
    startUri: pinnedStart,
    endUri: pinnedEnd,
    fixed: order
      .map((track, index) => ({ uri: track.uri, index }))
      .filter((entry) => locked.has(entry.uri)),
  });

  const sequence = () => {
    const seqOpts = {
      arc: currentArc,
      harmonicStyle: currentHarmonicStyle,
      artistWindow: currentArtistWindow,
      moodDirection: moodAvailable ? currentMoodDirection : 'off',
      constraints: constraints(),
    };
    if (currentTargetMinutes != null) {
      const result = selectAndOrderSubset(activeTracks(), {
        ...seqOpts,
        targetMinutes: currentTargetMinutes,
      });
      order = result.order;
      subsetExcludedCount = result.excluded.length;
      overBudgetFloor = Boolean(result.overBudgetFloor);
    } else {
      order = orderSet(activeTracks(), seqOpts);
      subsetExcludedCount = 0;
      overBudgetFloor = false;
    }
    manual = false;
  };

  const layOut = (freeSequence) => {
    const slots = fixedSlots(activeTracks(), constraints());
    let next = 0;
    order = slots.map((held) => held ?? freeSequence[next++]).filter(Boolean);
  };

  const excludable = (analysis) => {
    const targets =
      analysis.outlierIndices.length > 0 ? analysis.outlierIndices : analysis.roughIndices;
    const uris = [];
    for (const index of targets) {
      const uri = order[index]?.uri;
      if (!uri || isHeld(uri)) continue;
      if (pool.length - uris.length <= 2) break;
      uris.push(uri);
    }
    return uris;
  };

  const snapshot = () => {
    const analysis = scoreSeams(order);
    const excludableUris = excludeOutliers ? [] : excludable(analysis);
    state = {
      ordered: order,
      analysis,
      arc: currentArc,
      harmonicStyle: currentHarmonicStyle,
      targetMinutes: currentTargetMinutes,
      artistWindow: currentArtistWindow,
      moodDirection: currentMoodDirection,
      moodAvailable,
      valenceCoverage,
      subsetExcludedCount,
      overBudgetFloor,
      estimatedDurationMs: estimateSetDurationMs(order),
      excludeOutliers,
      excludedCount: excludeOutliers ? excludedUris.size : 0,
      excludableUris,
      excludableCount: excludableUris.length,
      manual,
      startUri: pinnedStart,
      endUri: pinnedEnd,
      lockedUris: new Set(locked),
    };
    return state;
  };

  const freePositions = () => {
    const positions = [];
    order.forEach((track, index) => {
      if (!isHeld(track.uri)) positions.push(index);
    });
    return positions;
  };

  const moveToRank = (uri, pickRank) => {
    if (isHeld(uri)) return state;
    const positions = freePositions();
    const rank = positions.indexOf(order.findIndex((track) => track.uri === uri));
    if (rank < 0) return state;
    const target = Math.max(0, Math.min(positions.length - 1, pickRank(rank, positions)));
    if (target === rank) return state;

    const freeSequence = positions.map((index) => order[index]);
    const [moved] = freeSequence.splice(rank, 1);
    freeSequence.splice(target, 0, moved);
    layOut(freeSequence);
    manual = true;
    return snapshot();
  };

  const pin = (uri, which) => {
    if (!uri || !order.some((track) => track.uri === uri)) return state;
    const current = which === 'start' ? pinnedStart : pinnedEnd;
    if (current === uri) {
      if (which === 'start') pinnedStart = null;
      else pinnedEnd = null;
      return snapshot();
    }
    if (which === 'start') {
      if (pinnedEnd === uri) pinnedEnd = null;
      pinnedStart = uri;
    } else {
      if (pinnedStart === uri) pinnedStart = null;
      pinnedEnd = uri;
    }
    locked.delete(uri);
    if (manual) layOut(order.filter((track) => !isHeld(track.uri)));
    else sequence();
    return snapshot();
  };

  sequence();
  snapshot();

  return {
    getState() {
      return state;
    },
    setArc(nextArc) {
      if (!ARC_PRESETS.some((p) => p.id === nextArc)) return state;
      currentArc = nextArc;
      if (!manual) sequence();
      return snapshot();
    },
    setHarmonicStyle(nextStyle) {
      if (!HARMONIC_STYLE_OPTIONS.some((o) => o.id === nextStyle)) return state;
      currentHarmonicStyle = nextStyle;
      if (!manual) sequence();
      return snapshot();
    },
    setTargetMinutes(nextMinutes) {
      currentTargetMinutes = normalizeTargetMinutes(nextMinutes);
      if (!manual) sequence();
      return snapshot();
    },
    setArtistWindow(nextWindow) {
      const parsed = Number(nextWindow);
      if (parsed !== 0 && parsed !== 1 && parsed !== 4) return state;
      currentArtistWindow = parsed;
      if (!manual) sequence();
      return snapshot();
    },
    setMoodDirection(nextMood) {
      if (!MOOD_DIRECTION_OPTIONS.some((o) => o.id === nextMood)) return state;
      currentMoodDirection = nextMood;
      if (!manual) sequence();
      return snapshot();
    },
    reorder() {
      sequence();
      return snapshot();
    },
    move(uri, toIndex) {
      return moveToRank(uri, (_rank, positions) => {
        let nearest = 0;
        for (let i = 1; i < positions.length; i += 1) {
          if (Math.abs(positions[i] - toIndex) < Math.abs(positions[nearest] - toIndex))
            nearest = i;
        }
        return nearest;
      });
    },
    moveBy(uri, delta) {
      return moveToRank(uri, (rank) => rank + delta);
    },
    moveTarget(uri, delta) {
      if (isHeld(uri)) return -1;
      const positions = freePositions();
      const rank = positions.indexOf(order.findIndex((track) => track.uri === uri));
      const target = rank + delta;
      return rank >= 0 && target >= 0 && target < positions.length ? positions[target] : -1;
    },
    toggleLock(uri) {
      if (uri === pinnedStart || uri === pinnedEnd) return state;
      if (!order.some((track) => track.uri === uri)) return state;
      if (locked.has(uri)) locked.delete(uri);
      else locked.add(uri);
      return snapshot();
    },
    setStart(uri) {
      return pin(uri, 'start');
    },
    setEnd(uri) {
      return pin(uri, 'end');
    },
    toggleExcludeOutliers() {
      if (excludeOutliers) {
        const restored = pool.filter((track) => excludedUris.has(track.uri));
        const kept = order.filter((track) => !isHeld(track.uri));
        excludeOutliers = false;
        excludedUris = new Set();
        if (manual) layOut([...kept, ...restored]);
        else sequence();
        return snapshot();
      }

      if (state.excludableUris.length === 0) return state;
      excludeOutliers = true;
      excludedUris = new Set(state.excludableUris);
      if (manual) layOut(order.filter((t) => !isHeld(t.uri) && !excludedUris.has(t.uri)));
      else sequence();
      return snapshot();
    },
  };
}
