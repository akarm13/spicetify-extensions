/**
 * "Order this list as a set" — actionable Set Planner in the slide-over drawer.
 *
 * Non-destructive by default: sequences either the selected tracks or the full paginated playlist
 * under six DJ arc presets and compact Options (harmonic style, timed subset length, artist
 * spacing, and mood direction), highlights transition seams, and lets you preview, queue, save as
 * a brand-new playlist, export (M3U8 / Rekordbox XML / CSV / text), download the set, or opt into
 * reversible in-place playlist reordering backed by an IndexedDB undo journal.
 *
 * The order is editable. A row can be moved by hand, locked where it is, or pinned as the start or
 * the end of the set. The rule that keeps this coherent: a locked or pinned track never moves
 * unless the user moves or releases it, and once anything has been moved by hand the order on
 * screen is kept until the user asks for it to be sequenced again with "Re-order".
 */

import { isBridgeConfigured } from '../config.ts';
import { idb, trackDb } from '../data/trackCache.ts';
import { downloadTracks } from '../download/menu.ts';
import {
  cancelActiveDownloads,
  getDownloadProgress,
  setDownloadDrawerOpen,
  subscribeDownloadProgress,
} from '../download/progress.ts';
import { formatBpm } from '../music/format.ts';
import { transitionWord } from '../music/mixing.ts';
import { tempoReadings } from '../music/theory.ts';
import { downloadedFilesByTrack } from '../spotify/bridge.ts';
import { loadContextTracks, loadPlaylistRawSnapshot } from '../spotify/contextTracks.ts';
import { getTrackInfoBatch } from '../spotify/metadata.ts';
import {
  buildTargetUids,
  checkReorderEligibility,
  computeMinimalMoves,
  getLatestReorderEntry,
  reorderPlaylistInPlace,
  undoPlaylistReorder,
} from '../spotify/playlistReorder.ts';
import { keyChip } from '../ui/chip.ts';
import { el } from '../utils/dom.ts';
import { openDrawer } from './drawer.ts';
import { countLinked, exportCSV, exportM3U8, exportRekordboxXML } from './export.ts';
import {
  estimateSetDurationMs,
  fixedSlots,
  orderSet,
  scoreSeams,
  selectAndOrderSubset,
  toCandidate,
} from './sequencer.ts';

const MAX_ROWS = 250;

const arcSvg = (path) =>
  `<svg viewBox="0 0 18 12" width="16" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

export const ARC_PRESETS = [
  { id: 'smooth', label: 'Smooth', icon: arcSvg('M1 6 Q5 4 9 6 T17 6') },
  { id: 'warmup-peak', label: 'Warm-up → Peak', icon: arcSvg('M1 10 C6 10 10 4 17 2') },
  { id: 'peak-cooldown', label: 'Peak → Cooldown', icon: arcSvg('M1 2 C8 2 12 8 17 10') },
  { id: 'wave', label: 'Wave', icon: arcSvg('M1 7.5 L6 3 L10 8.5 L14 2 L17 6') },
  { id: 'staircase', label: 'Staircase', icon: arcSvg('M1 10 H5 V7.5 H9 V5 H13 V2.5 H17') },
  { id: 'tempo-ramp', label: 'Tempo ramp', icon: arcSvg('M1 10 L17 2') },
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

function formatApproxRuntime(ordered) {
  if (!Array.isArray(ordered) || ordered.length === 0) return '';
  const minutes = Math.max(1, Math.round(estimateSetDurationMs(ordered) / 60_000));
  return `~${minutes}m`;
}

function formatBpmSpan(ordered) {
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

function activeOptionSummary(state) {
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

function notify(message, isError: any = false) {
  if (typeof Spicetify !== 'undefined' && Spicetify?.showNotification) {
    Spicetify.showNotification(message, isError);
  }
}

/** Intentionally start playback on a track for auditioning. */
const PLAY_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M4 2.6v10.8a.6.6 0 0 0 .9.5l8.6-5.4a.6.6 0 0 0 0-1L4.9 2.1a.6.6 0 0 0-.9.5Z"/></svg>';

// Row tools in the set planner. Drawn here, like the play icon, so each stays next to its one use.
const START_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M2 2h1.5v12H2zM5.5 2.9v10.2a.5.5 0 0 0 .78.42l7.6-5.1a.5.5 0 0 0 0-.84l-7.6-5.1a.5.5 0 0 0-.78.42Z"/></svg>';
const END_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M12.5 2H14v12h-1.5zM2 2.9v10.2a.5.5 0 0 0 .78.42l7.6-5.1a.5.5 0 0 0 0-.84l-7.6-5.1A.5.5 0 0 0 2 2.9Z"/></svg>';
const LOCK_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path fill-rule="evenodd" d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h.5ZM6 7h4V5a2 2 0 0 0-4 0v2Z"/></svg>';

// How far the pointer travels before a press on a row becomes a drag and stops being a click.
const DRAG_THRESHOLD = 4;

/**
 * A play-icon Preview button. Icon-only so a drawer row keeps its width for the track name;
 * still named "Preview" for screen readers and on hover.
 */
export function previewButton(uri) {
  const button = el('button', 'crate-btn crate-btn--ghost crate-btn--icon');
  button.type = 'button';
  button.dataset.crateFocus = `preview:${uri}`;
  button.innerHTML = PLAY_ICON;
  button.title = 'Preview';
  button.setAttribute('aria-label', 'Preview');
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    previewTrack(uri);
  });
  return button;
}

export function previewTrack(uri) {
  try {
    if (Spicetify?.Player?.playUri) {
      Spicetify.Player.playUri(uri);
      return true;
    }
    if (Spicetify?.Platform?.PlayerAPI?.play) {
      Spicetify.Platform.PlayerAPI.play({ uri });
      return true;
    }
  } catch (error) {
    notify(`Could not preview: ${error.message}`, true);
  }
  return false;
}

/** Append one or more track URIs to Spotify's playback queue without interrupting playback. */
export async function queueTracks(uris) {
  const list = (Array.isArray(uris) ? uris : [uris]).filter(Boolean);
  if (list.length === 0) return false;
  const payload = list.map((uri) => ({ uri }));
  try {
    if (typeof Spicetify?.Platform?.PlayerAPI?.addToQueue === 'function') {
      await Spicetify.Platform.PlayerAPI.addToQueue(payload);
      return true;
    }
    if (typeof Spicetify?.addToQueue === 'function') {
      await Spicetify.addToQueue(payload);
      return true;
    }
    notify('Queue API is not available in this Spotify client', true);
    return false;
  } catch (error) {
    notify(`Could not queue tracks: ${error.message}`, true);
    return false;
  }
}

/**
 * Take tracks back out of Spotify's playback queue, for undoing an add. Fails soft: an older client
 * without the API leaves the queue as it is and says so.
 */
export async function unqueueTracks(uris) {
  const list = (Array.isArray(uris) ? uris : [uris]).filter(Boolean);
  if (list.length === 0) return false;
  try {
    if (typeof Spicetify?.removeFromQueue === 'function') {
      await Spicetify.removeFromQueue(list.map((uri) => ({ uri })));
      return true;
    }
    notify('This Spotify client cannot remove tracks from the queue; it is still queued', true);
    return false;
  } catch (error) {
    notify(`Could not remove from the queue: ${error.message}`, true);
    return false;
  }
}

/**
 * Create a brand-new Spotify playlist with `uris`. Never mutates an existing playlist.
 */
export async function saveAsNewPlaylist(name, uris) {
  const list = (Array.isArray(uris) ? uris : []).filter(Boolean);
  if (list.length === 0) return null;

  const platform = Spicetify?.Platform;
  try {
    if (
      typeof platform?.RootlistAPI?.createPlaylist === 'function' &&
      typeof platform?.PlaylistAPI?.add === 'function'
    ) {
      const created = await platform.RootlistAPI.createPlaylist(name, { before: 'start' });
      const playlistUri = typeof created === 'string' ? created : created?.uri;
      if (!playlistUri) throw new Error('Spotify did not return a playlist URI');
      await platform.PlaylistAPI.add(playlistUri, list, { after: 'end' });
      notify(`Saved new playlist "${name}" (${list.length} tracks)`);
      return playlistUri;
    }

    if (typeof Spicetify?.CosmosAsync?.post === 'function') {
      const created = await Spicetify.CosmosAsync.post('https://api.spotify.com/v1/me/playlists', {
        name,
        public: false,
      });
      const playlistId = created?.id;
      const playlistUri = created?.uri || (playlistId ? `spotify:playlist:${playlistId}` : null);
      if (!playlistId) throw new Error('Spotify did not return a playlist ID');

      for (let i = 0; i < list.length; i += 100) {
        await Spicetify.CosmosAsync.post(
          `https://api.spotify.com/v1/playlists/${playlistId}/tracks`,
          { uris: list.slice(i, i + 100) },
        );
      }
      notify(`Saved new playlist "${name}" (${list.length} tracks)`);
      return playlistUri;
    }

    notify('Playlist creation is not available in this Spotify client', true);
    return null;
  } catch (error) {
    notify(`Could not save playlist: ${error.message}`, true);
    return null;
  }
}

/** Trigger a client-side file download for text exports (M3U8, Rekordbox XML, CSV). */
export function triggerFileDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = el('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function buildTrackMetaMap(tracks) {
  const map = new Map();
  for (const track of tracks || []) {
    if (!track?.uri) continue;
    map.set(track.uri, track);
  }
  return map;
}

export function hydrateCandidate(track) {
  // The live record when it is still in memory, else the one the list was loaded with: on a long
  // list the memory cache has already evicted the first tracks by the time the last ones arrive.
  const info = (track?.id ? trackDb[track.id] : null) ?? track?.info ?? null;
  const candidate = toCandidate(track, info ?? track);
  if (!candidate) return null;
  return {
    ...candidate,
    album: track.album || '',
    duration_ms: track.duration_ms ?? info?.duration_ms ?? null,
    isrc: track.isrc ?? info?.isrc ?? null,
    year: info?.release_date || track.year || '',
  };
}

function formatLine(index, track) {
  const tempo = tempoReadings(track.tempo);
  return `${index + 1}. ${track.artist ? `${track.artist} — ` : ''}${track.title} · ${track.camelot || '?'} · ${tempo.bpm} BPM`;
}

/** The order as plain text: the thing people actually want to hand to another tool. */
export function setlistText(order) {
  return order.map((track, index) => formatLine(index, track)).join('\n');
}

/**
 * Pure stateful Set Planner session: the order as shown, and everything that can change it.
 *
 * Two kinds of order. A computed one, which follows the arc: switching arc, excluding outliers or
 * pinning a start re-sequences it straight away. And a manual one, from the first time a track is
 * moved by hand: from then on nothing re-sequences it except `reorder()`, so switching arc cannot
 * throw the user's work away. In both, a locked track keeps its position and a pinned track stays
 * first or last, through hand moves and through every re-sequencing; they are never excluded as
 * outliers either, since the user placed them on purpose.
 */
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
  // A locked track is fixed at the position it has in the order on screen right now.
  const constraints = () => ({
    startUri: pinnedStart,
    endUri: pinnedEnd,
    fixed: order
      .map((track, index) => ({ uri: track.uri, index }))
      .filter((entry) => locked.has(entry.uri)),
  });

  /** Sequence the unheld tracks afresh under the current arc and options. */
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

  /** Keep `freeSequence` in the order given, laid out around the held tracks. */
  const layOut = (freeSequence) => {
    const slots = fixedSlots(activeTracks(), constraints());
    let next = 0;
    order = slots.map((held) => held ?? freeSequence[next++]).filter(Boolean);
  };

  /** The tracks "Exclude outliers" would take out: never a held one, never down to under two. */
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

  /** The positions hand moves may use, in order: every one not held by a lock or a pin. */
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
      // Pressing the pin again releases it. The track stays where it is, free to move.
      if (which === 'start') pinnedStart = null;
      else pinnedEnd = null;
      return snapshot();
    }
    // One track cannot open and close the set, and a pin replaces a lock.
    if (which === 'start') {
      if (pinnedEnd === uri) pinnedEnd = null;
      pinnedStart = uri;
    } else {
      if (pinnedStart === uri) pinnedStart = null;
      pinnedEnd = uri;
    }
    locked.delete(uri);
    // A computed order is sequenced again from the new pin; a manual one only has the pinned track
    // carried to its end of the list, everything else as it was.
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
    /** Select an arc. A computed order follows it at once; a manual one waits for `reorder()`. */
    setArc(nextArc) {
      if (!ARC_PRESETS.some((p) => p.id === nextArc)) return state;
      currentArc = nextArc;
      if (!manual) sequence();
      return snapshot();
    },
    /** Select a harmonic weighting preset. Preserves manual order until `reorder()`. */
    setHarmonicStyle(nextStyle) {
      if (!HARMONIC_STYLE_OPTIONS.some((o) => o.id === nextStyle)) return state;
      currentHarmonicStyle = nextStyle;
      if (!manual) sequence();
      return snapshot();
    },
    /** Set target set length in minutes (or null for all tracks). Preserves manual order until `reorder()`. */
    setTargetMinutes(nextMinutes) {
      currentTargetMinutes = normalizeTargetMinutes(nextMinutes);
      if (!manual) sequence();
      return snapshot();
    },
    /** Set artist spacing window (0, 1, or 4). Preserves manual order until `reorder()`. */
    setArtistWindow(nextWindow) {
      const parsed = Number(nextWindow);
      if (parsed !== 0 && parsed !== 1 && parsed !== 4) return state;
      currentArtistWindow = parsed;
      if (!manual) sequence();
      return snapshot();
    },
    /** Set mood direction ('off', 'dark-to-bright', 'bright-to-dark'). Preserves manual order until `reorder()`. */
    setMoodDirection(nextMood) {
      if (!MOOD_DIRECTION_OPTIONS.some((o) => o.id === nextMood)) return state;
      currentMoodDirection = nextMood;
      if (!manual) sequence();
      return snapshot();
    },
    /** Sequence again under the selected arc and options, around locked and pinned tracks. Ends manual order. */
    reorder() {
      sequence();
      return snapshot();
    },
    /**
     * Move a track by hand to `toIndex` (or the nearest position not held by a lock or a pin).
     * Held tracks stay exactly where they are, so a move steps over them.
     */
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
    /** Move a track up (`-1`) or down (`+1`) to the next position that is not held. */
    moveBy(uri, delta) {
      return moveToRank(uri, (rank) => rank + delta);
    },
    /** Where `moveBy` would put the track, or -1 when it cannot move that way. */
    moveTarget(uri, delta) {
      if (isHeld(uri)) return -1;
      const positions = freePositions();
      const rank = positions.indexOf(order.findIndex((track) => track.uri === uri));
      const target = rank + delta;
      return rank >= 0 && target >= 0 && target < positions.length ? positions[target] : -1;
    },
    /** Lock a track at the position it is in, or release it. A pinned track is already held. */
    toggleLock(uri) {
      if (uri === pinnedStart || uri === pinnedEnd) return state;
      if (!order.some((track) => track.uri === uri)) return state;
      if (locked.has(uri)) locked.delete(uri);
      else locked.add(uri);
      return snapshot();
    },
    /** Pin a track as the first of the set; the same track again releases the pin. */
    setStart(uri) {
      return pin(uri, 'start');
    },
    /** Pin a track as the last of the set; the same track again releases the pin. */
    setEnd(uri) {
      return pin(uri, 'end');
    },
    toggleExcludeOutliers() {
      if (excludeOutliers) {
        const restored = pool.filter((track) => excludedUris.has(track.uri));
        const kept = order.filter((track) => !isHeld(track.uri));
        excludeOutliers = false;
        excludedUris = new Set();
        // Back into a manual order they go at the end, where they disturb nothing.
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

/** Title, artist and album for a track, from its row on the page or, failing that, the player. */
export function readDomTrackDetails(uri) {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') {
    return null;
  }
  for (const row of document.querySelectorAll<HTMLElement>('[data-crate-uri]')) {
    if (row?.dataset?.crateUri !== uri) continue;
    const title = row.querySelector?.('a[href*="/track/"]')?.textContent?.trim() || '';
    const artists = Array.from(row.querySelectorAll?.('a[href*="/artist/"]') ?? [])
      .map((node) => node.textContent?.trim())
      .filter(Boolean)
      .join(', ');
    const album = row.querySelector?.('a[href*="/album/"]')?.textContent?.trim() || '';
    return { title, artist: artists, album };
  }
  const playing = (globalThis as any).Spicetify?.Player?.data?.item;
  if (playing?.uri === uri && playing?.name) {
    const artist = (playing.artists || [])
      .map((a) => a?.name)
      .filter(Boolean)
      .join(', ');
    return { title: playing.name, artist, album: playing.album?.name || '' };
  }
  return null;
}

/**
 * Resolve either multi-selected tracks directly (`uris.length > 1`) or the full paginated context.
 */
/** The tracks that cannot be ordered because Spotify has no key or BPM for them. */
export function tracksLeftOut(tracks, candidates) {
  const kept = new Set((candidates || []).map((candidate) => candidate.uri));
  return (tracks || []).filter((track) => track?.uri && !kept.has(track.uri));
}

function leftOutNotice(leftOut) {
  const count = leftOut.length;
  const details = el('details', 'crate-drawer__leftout');
  const summary = el(
    'summary',
    'crate-drawer__leftout-summary',
    `${count} track${count === 1 ? ' is' : 's are'} left out: Spotify has no key or BPM for ${count === 1 ? 'it' : 'them'}`,
  );
  summary.dataset.crateFocus = 'leftout';
  details.appendChild(summary);
  const list = el('ul', 'crate-drawer__leftout-list');
  for (const track of leftOut) {
    list.appendChild(
      el('li', '', track.artist ? `${track.artist} — ${track.title}` : track.title || track.uri),
    );
  }
  details.appendChild(list);
  return details;
}

export async function resolvePlannerTracks(uris, { signal, onProgress }: any = {}) {
  const uniqueSelected = Array.from(
    new Set(
      (Array.isArray(uris) ? uris : []).filter(
        (u) => typeof u === 'string' && u.startsWith('spotify:track:'),
      ),
    ),
  );

  if (uniqueSelected.length > 1) {
    const ids = uniqueSelected.map((uri) => uri.split(':')[2]).filter(Boolean);
    const missingIds = ids.filter((id) => !trackDb[id]);
    if (missingIds.length > 0) {
      onProgress?.({ done: 0, total: missingIds.length });
      await getTrackInfoBatch(missingIds, { signal });
      onProgress?.({ done: missingIds.length, total: missingIds.length });
    }
    if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError');

    return uniqueSelected.map((uri) => {
      const dom = readDomTrackDetails(uri);
      const id = uri.split(':')[2];
      return {
        uri,
        id,
        // Never a raw Spotify ID: it would end up in the drawer and the saved playlist's name.
        title: dom?.title || 'Unknown track',
        artist: dom?.artist || '',
        album: dom?.album || '',
        duration_ms: trackDb[id]?.duration_ms ?? null,
      };
    });
  }

  return loadContextTracks({ signal, onProgress });
}

/**
 * File name for an exported set: the set's own name, so "Diaton Set (Smooth)" saves as
 * `diaton-set-smooth.m3u8` and two exports do not overwrite each other.
 */
export function setFileName(playlistName, ext) {
  const slug = String(playlistName || 'Diaton Set')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'diaton-set'}.${ext}`;
}

/**
 * What an export that points at audio files can honestly claim. Rekordbox and most players load
 * audio from disk, so a track that was never downloaded travels as name, key and BPM only, and the
 * user should hear that from Diaton, not find out from a list of missing files.
 */
export function exportLinkNote(format, linked, total) {
  if (total === 0) return '';
  const app = format === 'xml' ? 'Rekordbox' : 'A player';
  if (linked === total) {
    return `Exported ${total} track${total === 1 ? '' : 's'}, all linked to your downloaded files.`;
  }
  const rest =
    format === 'xml'
      ? 'the rest carry name, key and BPM only'
      : 'the rest are Spotify links, which most players cannot open';
  if (linked === 0) {
    return `None of these ${total} tracks are downloaded. ${app} can only load files on this computer, so ${rest.replace('the rest', 'they')}.`;
  }
  return `Linked ${linked} of ${total} tracks to your downloaded files; ${rest}.`;
}

/** M3U8, Rekordbox XML, CSV and Copy text, the same in the set builder and the set planner. */
export function buildExportButtons(getOrder, playlistName) {
  const actions = el('div', 'crate-drawer__actions');

  // Looks up downloaded files first, so the export can point at them. The lookup never throws and
  // comes back empty without the local helper; the export then links nothing and says so.
  const exportWithFiles = (button, format, build, mimeType) => {
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;
      try {
        const order = getOrder();
        const locations = await downloadedFilesByTrack();
        triggerFileDownload(build(order, locations), setFileName(playlistName, format), mimeType);
        const note = exportLinkNote(format, countLinked(order, locations), order.length);
        if (note) notify(note);
      } finally {
        button.disabled = false;
      }
    });
  };

  const m3uBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'M3U8');
  m3uBtn.type = 'button';
  m3uBtn.dataset.crateFocus = 'export:m3u8';
  exportWithFiles(
    m3uBtn,
    'm3u8',
    (order, locations) => exportM3U8(order, { title: playlistName, locations }),
    'audio/x-mpegurl;charset=utf-8',
  );

  const xmlBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Rekordbox XML');
  xmlBtn.type = 'button';
  xmlBtn.dataset.crateFocus = 'export:xml';
  exportWithFiles(
    xmlBtn,
    'xml',
    (order, locations) => exportRekordboxXML(order, { playlistName, locations }),
    'application/xml;charset=utf-8',
  );

  const csvBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'CSV');
  csvBtn.type = 'button';
  csvBtn.dataset.crateFocus = 'export:csv';
  csvBtn.addEventListener('click', () => {
    triggerFileDownload(
      exportCSV(getOrder()),
      setFileName(playlistName, 'csv'),
      'text/csv;charset=utf-8',
    );
  });

  const copyBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Copy text');
  copyBtn.type = 'button';
  copyBtn.dataset.crateFocus = 'export:text';
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(setlistText(getOrder()));
      copyBtn.textContent = 'Copied';
      setTimeout(() => {
        copyBtn.textContent = 'Copy text';
      }, 1500);
    } catch {
      copyBtn.textContent = 'Copy failed';
    }
  });

  actions.append(m3uBtn, xmlBtn, csvBtn, copyBtn);
  return actions;
}

/** Put keyboard focus on a track's row in the planner list. */
function focusRow(container, uri) {
  for (const node of container?.querySelectorAll?.('[data-crate-focus]') ?? []) {
    if (node.dataset?.crateFocus === `row:${uri}`) {
      node.focus?.();
      return;
    }
  }
}

/**
 * Where a row dragged from `from` lands when the pointer is at height `y`: above the middle of a
 * row means before it, below the middle of the last row means the end. Returned as the index the
 * dragged row itself ends up at.
 */
export function dropIndex(rects, from, y) {
  let slot = rects.length;
  for (let i = 0; i < rects.length; i += 1) {
    if (y < rects[i].top + rects[i].height / 2) {
      slot = i;
      break;
    }
  }
  // Taking the row out first shifts every later slot up by one.
  return Math.max(0, Math.min(rects.length - 1, slot > from ? slot - 1 : slot));
}

/**
 * Pointer drag for one planner row. A press that travels becomes a drag: the row is marked, the
 * row it would land beside shows a line, and letting go reports the landing index to `onDrop`.
 * A press that does not travel stays an ordinary click.
 */
function attachRowDrag(row, index, rows, { onDrop }: any) {
  let drag = null; // { y, active, target }

  const mark = (target) => {
    for (const node of rows)
      node.classList.remove('crate-plan__row--drop-before', 'crate-plan__row--drop-after');
    if (target === null || target === index) return;
    rows[target]?.classList.add(
      target < index ? 'crate-plan__row--drop-before' : 'crate-plan__row--drop-after',
    );
  };
  const finish = () => {
    row.classList.remove('crate-plan__row--dragging');
    mark(null);
    drag = null;
  };

  row.addEventListener('pointerdown', (event) => {
    // Primary button only, and never from one of the row's own buttons.
    if (event.button > 0 || event.target?.closest?.('button')) return;
    drag = { y: event.clientY, active: false, target: index };
    try {
      row.setPointerCapture?.(event.pointerId);
    } catch {
      // Without capture the drag still works while the pointer stays over the list.
    }
  });
  row.addEventListener('pointermove', (event) => {
    if (!drag) return;
    if (!drag.active) {
      if (Math.abs(event.clientY - drag.y) < DRAG_THRESHOLD) return;
      drag.active = true;
      row.classList.add('crate-plan__row--dragging');
    }
    event.preventDefault?.();
    drag.target = dropIndex(
      rows.map((node) => node.getBoundingClientRect()),
      index,
      event.clientY,
    );
    mark(drag.target);
  });
  row.addEventListener('pointerup', () => {
    if (!drag) return;
    const { active, target } = drag;
    finish();
    if (active) onDrop(target);
  });
  row.addEventListener('pointercancel', finish);
}

export async function openSetPlanner(uris) {
  const selected = Array.isArray(uris) ? uris : uris ? [uris] : [];
  const startUri = selected.length === 1 ? selected[0] : null;
  const isSelectionMode = selected.length > 1;

  const pathname = (globalThis as any).Spicetify?.Platform?.History?.location?.pathname || '';
  const [, pathKind, pathId] = pathname.split('/');
  const isPlaylistView = !isSelectionMode && pathKind === 'playlist' && Boolean(pathId);
  const playlistUri = isPlaylistView ? `spotify:playlist:${pathId}` : null;

  let unsubscribeDownload = null;
  let reorderAbortController: AbortController | null = null;
  let renderFn: (() => void) | null = null;
  let dlProgress = getDownloadProgress();

  const drawer = openDrawer({
    title: 'Order as a set',
    subtitle: isSelectionMode ? `${selected.length} selected tracks` : 'Reading the list…',
    body: el('p', 'crate-drawer__empty', 'Reading track list…'),
    onClose: () => {
      if (reorderAbortController && !reorderAbortController.signal.aborted) {
        reorderAbortController.abort(new DOMException('Drawer closed', 'AbortError'));
      }
      unsubscribeDownload?.();
      unsubscribeDownload = null;
      setDownloadDrawerOpen(false);
    },
  });

  setDownloadDrawerOpen(true);
  unsubscribeDownload = subscribeDownloadProgress((snapshot) => {
    dlProgress = snapshot;
    if (!drawer.signal.aborted && renderFn) renderFn();
  });

  let tracks;
  try {
    tracks = await resolvePlannerTracks(selected, {
      signal: drawer.signal,
      onProgress: ({ done, total }: any) => {
        if (drawer.signal.aborted) return;
        if (total > 0) {
          // The count goes in the subtitle, the drawer's live status line, so it is announced.
          drawer.setSubtitle(`Loading track details… ${done} / ${total}`);
          drawer.setBody(el('p', 'crate-drawer__empty', 'Loading track details…'));
        }
      },
    });
  } catch (error) {
    if (error?.name === 'AbortError' || drawer.signal.aborted) return;
    drawer.close();
    notify(`Could not read the list: ${error.message}`, true);
    return;
  }

  if (drawer.signal.aborted) return;

  const candidates = tracks.map(hydrateCandidate).filter(Boolean);
  const leftOut = tracksLeftOut(tracks, candidates);
  if (candidates.length < 2) {
    drawer.setSubtitle('Not enough analysed tracks');
    drawer.setBody(
      el('p', 'crate-drawer__empty', 'Not enough tracks with key and BPM data to order a set.'),
    );
    return;
  }

  const session = createPlannerSession(candidates, { startUri });
  let optionsOpen = false;
  let downloading = false;
  // What the last edit did, for the status line; shown by the next render and then dropped.
  let announcement = '';
  let dragJustEnded = false;

  // In-place playlist reorder state (single-playlist view only).
  let reorderMetaLoading = isPlaylistView;
  let rawSnapshot: any = null;
  let latestReorderEntry: any = null;
  let idbAvailable = false;
  let confirmingReorder = false;
  let reorderRunning = false;
  let reorderActionLabel = 'Reordering';
  let reorderProgress = { done: 0, total: 0 };
  let conflictBackupUris: string[] | null = null;

  const render = () => {
    const state = session.getState();
    const { ordered, analysis, arc, excludeOutliers, excludedCount, manual } = state;
    const roughCount = analysis.roughIndices.length;
    const arcLabel = ARC_PRESETS.find((p) => p.id === arc)?.label || 'Smooth';
    // A set ordered by hand is not the arc's order, so it is not saved under the arc's name.
    const setName = `Diaton Set (${manual ? 'Custom' : arcLabel})`;
    const runtimeLabel = formatApproxRuntime(ordered);
    const bpmSpanLabel = formatBpmSpan(ordered);

    // The subtitle is the drawer's live status line, so what a move or a lock just did is said
    // there, once, after the counts it changed.
    drawer.setSubtitle(
      [
        `${ordered.length} tracks`,
        runtimeLabel,
        bpmSpanLabel,
        leftOut.length > 0 ? `${leftOut.length} left out` : '',
        roughCount === 0
          ? 'every transition mixes'
          : `${roughCount} clash${roughCount === 1 ? '' : 'es'}`,
        manual ? 'your order' : '',
        announcement,
      ]
        .filter(Boolean)
        .join(' · '),
    );
    announcement = '';

    const bodyFrag = el('div');

    // Say which tracks are missing from the set, and why, before anything is saved or exported.
    if (leftOut.length > 0) bodyFrag.appendChild(leftOutNotice(leftOut));

    // Arc preset selector + collapsed Options disclosure.
    const arcSection = el('div', 'crate-drawer__section');
    const pills = el('div', 'crate-drawer__pills');
    for (const preset of ARC_PRESETS) {
      const pill = el(
        'button',
        `crate-drawer__pill${preset.id === arc ? ' crate-drawer__pill--active' : ''}`,
      );
      pill.type = 'button';
      pill.dataset.crateFocus = `arc:${preset.id}`;
      pill.setAttribute('aria-pressed', String(preset.id === arc));
      const glyph = el('span', 'crate-plan__arc-icon');
      glyph.innerHTML = preset.icon;
      pill.append(glyph, el('span', '', preset.label));
      pill.addEventListener('click', () => {
        session.setArc(preset.id);
        render();
      });
      pills.appendChild(pill);
    }
    arcSection.appendChild(pills);

    const optionsSummary = activeOptionSummary(state);
    const optionsToggle = el('button', 'crate-plan__options-toggle');
    optionsToggle.type = 'button';
    optionsToggle.dataset.crateFocus = 'options-toggle';
    optionsToggle.setAttribute('aria-expanded', String(optionsOpen));
    optionsToggle.setAttribute('aria-controls', 'crate-plan-options');
    const optionsLeft = el('span', 'crate-plan__options-left');
    optionsLeft.appendChild(el('span', 'crate-plan__options-title', 'Options'));
    if (optionsSummary) {
      optionsLeft.appendChild(el('span', 'crate-plan__options-summary', optionsSummary));
    }
    const optionsChevron = el('span', 'crate-plan__options-chevron', optionsOpen ? '▴' : '▾');
    optionsChevron.setAttribute('aria-hidden', 'true');
    optionsToggle.append(optionsLeft, optionsChevron);
    optionsToggle.addEventListener('click', () => {
      optionsOpen = !optionsOpen;
      render();
    });
    arcSection.appendChild(optionsToggle);

    const optionsPanel = el('div', 'crate-plan__options-panel');
    optionsPanel.id = 'crate-plan-options';
    optionsPanel.hidden = !optionsOpen;

    const addOptionGroup = (
      groupKey,
      labelText,
      items,
      isSelected,
      onSelect,
      { disabled = false, note = '' }: any = {},
    ) => {
      const group = el('div', 'crate-plan__option-group');
      group.appendChild(el('span', 'crate-plan__option-label', labelText));
      const seg = el('div', 'crate-plan__segmented');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', labelText);
      for (const item of items) {
        const selectedOpt = isSelected(item);
        const btn = el(
          'button',
          `crate-plan__seg-btn${selectedOpt ? ' crate-plan__seg-btn--active' : ''}`,
          item.label,
        );
        btn.type = 'button';
        btn.dataset.crateFocus = `opt:${groupKey}:${item.id}`;
        btn.setAttribute('aria-pressed', String(selectedOpt));
        btn.disabled = disabled;
        btn.addEventListener('click', () => {
          if (btn.disabled) return;
          onSelect(item);
          render();
        });
        seg.appendChild(btn);
      }
      group.appendChild(seg);
      if (note) {
        group.appendChild(el('p', 'crate-plan__option-note', note));
      }
      optionsPanel.appendChild(group);
    };

    addOptionGroup(
      'harmonic',
      'Harmonic style',
      HARMONIC_STYLE_OPTIONS,
      (item) => item.id === state.harmonicStyle,
      (item) => session.setHarmonicStyle(item.id),
    );
    addOptionGroup(
      'length',
      'Set length',
      SET_LENGTH_OPTIONS,
      (item) => item.value === state.targetMinutes,
      (item) => session.setTargetMinutes(item.value),
      {
        note: state.overBudgetFloor
          ? 'Pinned and locked tracks already exceed the target length.'
          : '',
      },
    );
    addOptionGroup(
      'artist',
      'Artist spacing',
      ARTIST_WINDOW_OPTIONS,
      (item) => item.value === state.artistWindow,
      (item) => session.setArtistWindow(item.value),
    );
    addOptionGroup(
      'mood',
      'Mood',
      MOOD_DIRECTION_OPTIONS,
      (item) => item.id === (state.moodAvailable ? state.moodDirection : 'off'),
      (item) => session.setMoodDirection(item.id),
      {
        disabled: !state.moodAvailable,
        note: state.moodAvailable
          ? ''
          : 'Mood needs valence data on at least half of these tracks.',
      },
    );
    arcSection.appendChild(optionsPanel);

    // Once a track has been moved by hand the arc no longer reorders on its own: say so, and offer
    // the one action that does.
    if (manual) {
      const notice = el('div', 'crate-plan__notice');
      notice.appendChild(
        el(
          'span',
          '',
          `You moved tracks by hand, so this order is kept. Re-order sequences it again as ${arcLabel}; locked and pinned tracks stay where they are.`,
        ),
      );
      const reorderBtn = el('button', 'crate-btn crate-btn--small', 'Re-order');
      reorderBtn.type = 'button';
      reorderBtn.dataset.crateFocus = 'reorder';
      reorderBtn.addEventListener('click', () => {
        session.reorder();
        announcement = `re-ordered as ${arcLabel}`;
        render();
      });
      notice.appendChild(reorderBtn);
      arcSection.appendChild(notice);
    }

    if (state.excludableCount > 0 || excludedCount > 0) {
      const controls = el('div', 'crate-drawer__actions');
      const outlierCount = state.excludableCount;
      const outlierLabel = excludeOutliers
        ? `Restore ${excludedCount} excluded`
        : `Exclude ${outlierCount} outlier${outlierCount === 1 ? '' : 's'}`;
      const outlierBtn = el('button', 'crate-btn crate-btn--ghost', outlierLabel);
      outlierBtn.type = 'button';
      outlierBtn.dataset.crateFocus = 'outliers';
      outlierBtn.addEventListener('click', () => {
        session.toggleExcludeOutliers();
        render();
      });
      controls.appendChild(outlierBtn);
      arcSection.appendChild(controls);
    }
    bodyFrag.appendChild(arcSection);

    // Ordered track list with inline transition seams.
    const list = el('div', 'crate-drawer__list');
    const visible = ordered.slice(0, MAX_ROWS);
    const rowNodes = [];

    list.appendChild(
      el(
        'p',
        'crate-picker__hint',
        'Drag or press Alt+↑ / Alt+↓ to move · lock tracks to hold their slot.',
      ),
    );

    const place = (uri) => session.getState().ordered.findIndex((t) => t.uri === uri) + 1;
    const afterEdit = (uri, text) => {
      announcement = text;
      render();
      // The row was rebuilt; keyboard focus goes back to the control it was on, and after a drag,
      // where nothing in the list had it, to the moved row.
      if (!drawer.bodyEl.contains?.(document.activeElement)) focusRow(drawer.bodyEl, uri);
    };
    const moveByKey = (track, delta) => {
      const target = session.moveTarget(track.uri, delta);
      // Only rows on screen can be edited; a move may not carry one past the last of them.
      if (target < 0 || target >= visible.length) return;
      session.moveBy(track.uri, delta);
      afterEdit(track.uri, `${track.title} moved to ${place(track.uri)} of ${ordered.length}`);
    };

    for (let i = 0; i < visible.length; i += 1) {
      if (i > 0) {
        const seam = analysis.seams[i - 1];
        if (seam) {
          const seamEl = el(
            'div',
            `crate-drawer__seam${seam.level === 'clash' ? ' crate-drawer__seam--rough' : ''}`,
            // A clash says what clashes, in Next Up's words; a clean seam just shows the move (and
            // the meter to check, which the summary carries itself).
            seam.level === 'clash' ? `${transitionWord(seam)} · ${seam.summary}` : seam.summary,
          );
          list.appendChild(seamEl);
        }
      }

      const track = visible[i];
      const isStart = state.startUri === track.uri;
      const isEnd = state.endUri === track.uri;
      const isLocked = state.lockedUris.has(track.uri);
      const held = isStart || isEnd || isLocked;

      const row = el(
        'div',
        `crate-drawer__row crate-plan__row${held ? ' crate-plan__row--held' : ''}`,
      );
      // A group, not a button: it holds buttons of its own. Its name is the whole line, with what
      // holds it in place, so a screen reader hears the same thing the row shows.
      row.setAttribute('role', 'group');
      row.setAttribute(
        'aria-label',
        [
          `${i + 1}. ${track.artist ? `${track.title} — ${track.artist}` : track.title}`,
          track.camelot,
          formatBpm(track.tempo),
          isStart ? 'start of the set' : isEnd ? 'end of the set' : isLocked ? 'locked' : '',
        ]
          .filter(Boolean)
          .join(', '),
      );
      row.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
      row.tabIndex = 0;
      row.dataset.crateFocus = `row:${track.uri}`;
      row.title = held
        ? 'Click to preview. Unlock or unpin to move.'
        : 'Click to preview. Drag, or press Alt+↑ or Alt+↓, to move.';

      const indexNode = el('span', 'crate-picker__index', String(i + 1));
      const titleWrap = el('span', 'crate-picker__title');
      titleWrap.append(
        keyChip(track.camelot),
        el('span', null, track.artist ? `${track.title} — ${track.artist}` : track.title),
      );
      const meta = el('span', 'crate-picker__meta', formatBpm(track.tempo));

      // What holds the row, shown whether or not its tools are (they appear on hover and focus).
      const flag = el('span', 'crate-plan__flag');
      if (isStart) flag.textContent = 'Start';
      else if (isEnd) flag.textContent = 'End';
      else if (isLocked) flag.innerHTML = LOCK_ICON;

      const tool = (key, icon, label, pressed, onPress) => {
        const button = el('button', 'crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool');
        button.type = 'button';
        button.dataset.crateFocus = `${key}:${track.uri}`;
        button.innerHTML = icon;
        button.title = label;
        button.setAttribute('aria-label', `${label}: ${track.title}`);
        button.setAttribute('aria-pressed', String(pressed));
        button.addEventListener('click', (event) => {
          // The row itself previews on click; a tool is not a click on the row.
          event.stopPropagation();
          onPress();
        });
        return button;
      };
      const tools = el('span', 'crate-drawer__actions crate-plan__tools');
      const lockBtn = tool(
        'lock',
        LOCK_ICON,
        isLocked ? 'Unlock' : 'Lock in place',
        isLocked,
        () => {
          session.toggleLock(track.uri);
          afterEdit(track.uri, `${track.title} ${isLocked ? 'unlocked' : `locked at ${i + 1}`}`);
        },
      );
      // A pin already holds the track; the lock has nothing to add until the pin is released.
      lockBtn.disabled = isStart || isEnd;
      tools.append(
        tool('start', START_ICON, isStart ? 'Unpin from the start' : 'Start here', isStart, () => {
          session.setStart(track.uri);
          afterEdit(track.uri, `${track.title} ${isStart ? 'unpinned' : 'starts the set'}`);
        }),
        tool('end', END_ICON, isEnd ? 'Unpin from the end' : 'End here', isEnd, () => {
          session.setEnd(track.uri);
          afterEdit(track.uri, `${track.title} ${isEnd ? 'unpinned' : 'ends the set'}`);
        }),
        lockBtn,
      );

      row.append(indexNode, titleWrap, flag, meta, tools);

      const handlePreview = () => previewTrack(track.uri);
      row.addEventListener('click', () => {
        // The click that ends a drag is the drop, not a request to play the track.
        if (dragJustEnded) return;
        handlePreview();
      });
      row.addEventListener('keydown', (event) => {
        // Keys pressed on one of the row's own buttons are that button's.
        if (event.target !== row) return;
        if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
          event.preventDefault();
          event.stopPropagation();
          moveByKey(track, event.key === 'ArrowUp' ? -1 : 1);
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handlePreview();
        }
      });

      if (!held) {
        attachRowDrag(row, i, rowNodes, {
          onDrop: (toIndex) => {
            dragJustEnded = true;
            setTimeout(() => {
              dragJustEnded = false;
            }, 0);
            if (toIndex === i) return;
            session.move(track.uri, toIndex);
            // Dropped where only held tracks are, it has nowhere to go and stays put.
            if (place(track.uri) === i + 1) return;
            afterEdit(
              track.uri,
              `${track.title} moved to ${place(track.uri)} of ${ordered.length}`,
            );
            focusRow(drawer.bodyEl, track.uri);
          },
        });
      }

      rowNodes.push(row);
      list.appendChild(row);
    }

    if (ordered.length > MAX_ROWS) {
      list.appendChild(
        el(
          'p',
          'crate-picker__hint',
          `Showing the first ${MAX_ROWS}; only these can be moved, locked or pinned. Queue, Save, and Export include all ${ordered.length} tracks.`,
        ),
      );
    }
    bodyFrag.appendChild(list);
    drawer.setBody(bodyFrag);

    // Evaluate 9 in-place reorder gates on single-playlist views.
    let plannedTarget = null;
    let plannedMoves = [];
    if (
      isPlaylistView &&
      rawSnapshot &&
      !rawSnapshot.renderedOnly &&
      rawSnapshot.loadedCount === rawSnapshot.totalLength &&
      Array.isArray(rawSnapshot.items) &&
      rawSnapshot.items.every((item) => Boolean(item?.uid)) &&
      !rawSnapshot.hasDuplicateTrackUris
    ) {
      plannedTarget = buildTargetUids(
        rawSnapshot.items,
        ordered.map((t) => t.uri),
      );
      if (plannedTarget.targetUids.length === rawSnapshot.items.length) {
        try {
          plannedMoves = computeMinimalMoves(
            rawSnapshot.items.map((item) => item.uid),
            plannedTarget.targetUids,
          );
        } catch {
          plannedMoves = [];
        }
      }
    }

    const reorderEligibility = isPlaylistView
      ? reorderMetaLoading
        ? { ok: false, reason: 'Checking playlist edit permissions…' }
        : checkReorderEligibility({
            isPlaylist: isPlaylistView,
            snapshot: rawSnapshot,
            setLength: state.targetMinutes == null ? 'all' : `${state.targetMinutes}m`,
            excludeOutliers: state.excludeOutliers,
            moveCount: plannedMoves.length,
            idbAvailable,
          })
      : { ok: false, reason: 'Only available on a single playlist view' };

    if (!reorderEligibility.ok) confirmingReorder = false;

    const playlistTitle = rawSnapshot?.name || 'this playlist';

    // Footer actions: Queue (primary), Save as new playlist (secondary), optional in-place reorder,
    // download progress sync, and exports.
    const footFrag = el('div', 'crate-plan__foot');

    if (dlProgress?.active) {
      const dlBar = el('div', 'crate-plan__dl-status');
      dlBar.setAttribute('role', 'status');
      dlBar.setAttribute('aria-live', 'polite');
      const dlBody = el('div', 'crate-plan__dl-body');
      const currentIndex = Math.min(dlProgress.done + 1, Math.max(1, dlProgress.total));
      dlBody.appendChild(
        el(
          'span',
          'crate-plan__dl-counts',
          `Downloading ${currentIndex} of ${dlProgress.total} (${dlProgress.remaining} left)`,
        ),
      );
      dlBody.appendChild(
        el(
          'span',
          'crate-plan__dl-detail',
          dlProgress.currentTitle
            ? `${dlProgress.stage} · ${dlProgress.currentTitle}`
            : dlProgress.stage,
        ),
      );
      const cancelDlBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Cancel');
      cancelDlBtn.type = 'button';
      cancelDlBtn.dataset.crateFocus = 'download-cancel';
      cancelDlBtn.addEventListener('click', () => {
        cancelActiveDownloads();
      });
      dlBar.append(dlBody, cancelDlBtn);
      footFrag.appendChild(dlBar);
    }

    if (isPlaylistView) {
      if (reorderRunning) {
        const bar = el('div', 'crate-plan__reorder-bar');
        bar.setAttribute('role', 'status');
        bar.setAttribute('aria-live', 'polite');
        const msg =
          reorderProgress.total > 0
            ? `${reorderActionLabel}… ${reorderProgress.done} / ${reorderProgress.total} moves`
            : `${reorderActionLabel}…`;
        bar.appendChild(el('span', 'crate-plan__reorder-text', msg));
        const cancelMoveBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Cancel');
        cancelMoveBtn.type = 'button';
        cancelMoveBtn.dataset.crateFocus = 'reorder-abort';
        cancelMoveBtn.addEventListener('click', () => {
          reorderAbortController?.abort(new DOMException('Cancelled by user', 'AbortError'));
        });
        const barActions = el('div', 'crate-plan__reorder-actions');
        barActions.appendChild(cancelMoveBtn);
        bar.appendChild(barActions);
        footFrag.appendChild(bar);
      } else if (confirmingReorder && reorderEligibility.ok) {
        const bar = el('div', 'crate-plan__reorder-bar');
        const seqCount = plannedTarget?.sequencedCount ?? ordered.length;
        const trailingCount = plannedTarget?.trailingUnsequencedCount ?? 0;
        const trailingNote =
          trailingCount > 0
            ? ` ${trailingCount} unanalyzed item${trailingCount === 1 ? '' : 's'} move to the end.`
            : '';
        bar.appendChild(
          el(
            'span',
            'crate-plan__reorder-text',
            `Reorder ${seqCount} track${seqCount === 1 ? '' : 's'} in "${playlistTitle}"?${trailingNote}`,
          ),
        );
        const barActions = el('div', 'crate-plan__reorder-actions');
        const confirmBtn = el('button', 'crate-btn crate-btn--small', 'Confirm reorder');
        confirmBtn.type = 'button';
        confirmBtn.dataset.crateFocus = 'reorder-confirm';
        confirmBtn.addEventListener('click', async () => {
          const controller = new AbortController();
          reorderAbortController = controller;
          confirmingReorder = false;
          reorderRunning = true;
          reorderActionLabel = 'Reordering';
          reorderProgress = { done: 0, total: plannedMoves.length };
          conflictBackupUris = null;
          render();

          const uidByUri = new Map();
          for (const item of rawSnapshot?.items ?? []) {
            if (item?.kind === 'track' && item?.uid && !uidByUri.has(item.uri)) {
              uidByUri.set(item.uri, item.uid);
            }
          }
          const orderedUids = ordered.map((t) => uidByUri.get(t.uri)).filter(Boolean);

          try {
            const result = await reorderPlaylistInPlace(playlistUri, orderedUids, {
              signal: controller.signal,
              onProgress: ({ done, total }) => {
                reorderProgress = { done, total };
                if (!drawer.signal.aborted) render();
              },
            });
            if (drawer.signal.aborted) return;
            latestReorderEntry = await getLatestReorderEntry(playlistUri).catch(() => null);
            rawSnapshot = await loadPlaylistRawSnapshot(playlistUri, {
              signal: drawer.signal,
            }).catch(() => rawSnapshot);
            notify(
              result.movesExecuted > 0
                ? `Reordered "${playlistTitle}" (${result.movesExecuted} move${result.movesExecuted === 1 ? '' : 's'})`
                : 'Playlist is already in this order',
            );
          } catch (err: any) {
            if (drawer.signal.aborted) return;
            latestReorderEntry = await getLatestReorderEntry(playlistUri).catch(() => null);
            if (err?.name === 'AbortError' || controller.signal.aborted) {
              notify('Playlist reorder cancelled');
            } else {
              notify(`Could not reorder playlist: ${err?.message || err}`, true);
            }
          } finally {
            reorderRunning = false;
            if (reorderAbortController === controller) reorderAbortController = null;
            if (!drawer.signal.aborted) render();
          }
        });

        const cancelConfirmBtn = el(
          'button',
          'crate-btn crate-btn--ghost crate-btn--small',
          'Cancel',
        );
        cancelConfirmBtn.type = 'button';
        cancelConfirmBtn.dataset.crateFocus = 'reorder-cancel';
        cancelConfirmBtn.addEventListener('click', () => {
          confirmingReorder = false;
          render();
        });
        barActions.append(confirmBtn, cancelConfirmBtn);
        bar.appendChild(barActions);
        footFrag.appendChild(bar);
      } else if (conflictBackupUris) {
        const bar = el('div', 'crate-plan__reorder-bar');
        bar.appendChild(
          el(
            'span',
            'crate-plan__reorder-text',
            'Playlist changed since it was reordered. Cannot undo in place.',
          ),
        );
        const barActions = el('div', 'crate-plan__reorder-actions');
        const backupBtn = el(
          'button',
          'crate-btn crate-btn--small',
          'Save original as backup playlist',
        );
        backupBtn.type = 'button';
        backupBtn.dataset.crateFocus = 'reorder-backup';
        backupBtn.addEventListener('click', async () => {
          backupBtn.disabled = true;
          const urisToSave = conflictBackupUris;
          await saveAsNewPlaylist(`${playlistTitle} (Backup)`, urisToSave);
          conflictBackupUris = null;
          if (!drawer.signal.aborted) render();
        });
        const dismissBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Dismiss');
        dismissBtn.type = 'button';
        dismissBtn.dataset.crateFocus = 'reorder-dismiss';
        dismissBtn.addEventListener('click', () => {
          conflictBackupUris = null;
          render();
        });
        barActions.append(backupBtn, dismissBtn);
        bar.appendChild(barActions);
        footFrag.appendChild(bar);
      } else if (latestReorderEntry) {
        const bar = el('div', 'crate-plan__reorder-bar');
        const bannerText =
          latestReorderEntry.status === 'interrupted'
            ? 'Previous reorder was interrupted.'
            : 'Playlist reordered.';
        bar.appendChild(el('span', 'crate-plan__reorder-text', bannerText));
        const undoBtn = el('button', 'crate-btn crate-btn--small', 'Undo reorder');
        undoBtn.type = 'button';
        undoBtn.dataset.crateFocus = 'reorder-undo';
        undoBtn.addEventListener('click', async () => {
          const controller = new AbortController();
          reorderAbortController = controller;
          reorderRunning = true;
          reorderActionLabel = 'Undoing reorder';
          reorderProgress = { done: 0, total: 0 };
          conflictBackupUris = null;
          render();

          try {
            const res: any = await undoPlaylistReorder(playlistUri, {
              signal: controller.signal,
              onProgress: ({ done, total }) => {
                reorderProgress = { done, total };
                if (!drawer.signal.aborted) render();
              },
            });
            if (drawer.signal.aborted) return;
            if (res?.status === 'conflict') {
              conflictBackupUris = Array.isArray(res.originalUris) ? res.originalUris : [];
            } else if (res?.status === 'undone') {
              latestReorderEntry = await getLatestReorderEntry(playlistUri).catch(() => null);
              rawSnapshot = await loadPlaylistRawSnapshot(playlistUri, {
                signal: drawer.signal,
              }).catch(() => rawSnapshot);
              notify('Restored original playlist order');
            }
          } catch (err: any) {
            if (drawer.signal.aborted) return;
            latestReorderEntry = await getLatestReorderEntry(playlistUri).catch(() => null);
            if (err?.name === 'AbortError' || controller.signal.aborted) {
              notify('Undo cancelled');
            } else {
              notify(`Could not undo reorder: ${err?.message || err}`, true);
            }
          } finally {
            reorderRunning = false;
            if (reorderAbortController === controller) reorderAbortController = null;
            if (!drawer.signal.aborted) render();
          }
        });
        const barActions = el('div', 'crate-plan__reorder-actions');
        barActions.appendChild(undoBtn);
        bar.appendChild(barActions);
        footFrag.appendChild(bar);
      }
    }

    const primaryActions = el('div', 'crate-drawer__actions');

    const queueBtn = el('button', 'crate-btn crate-btn--primary', 'Queue in Spotify');
    queueBtn.type = 'button';
    queueBtn.dataset.crateFocus = 'queue';
    queueBtn.addEventListener('click', async () => {
      const ok = await queueTracks(ordered.map((t) => t.uri));
      if (ok) notify(`Queued ${ordered.length} tracks in Spotify`);
    });

    const saveBtn = el('button', 'crate-btn', 'Save as new playlist');
    saveBtn.type = 'button';
    saveBtn.dataset.crateFocus = 'save';
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      await saveAsNewPlaylist(
        setName,
        ordered.map((t) => t.uri),
      );
      saveBtn.disabled = false;
    });

    primaryActions.append(queueBtn, saveBtn);

    if (isPlaylistView) {
      const reorderPlaylistBtn = el(
        'button',
        'crate-btn crate-btn--ghost',
        'Reorder this playlist',
      );
      reorderPlaylistBtn.type = 'button';
      reorderPlaylistBtn.dataset.crateFocus = 'reorder-playlist';
      reorderPlaylistBtn.disabled = !reorderEligibility.ok || reorderRunning || confirmingReorder;
      if (!reorderEligibility.ok && reorderEligibility.reason) {
        reorderPlaylistBtn.title = reorderEligibility.reason;
      }
      reorderPlaylistBtn.addEventListener('click', () => {
        if (reorderPlaylistBtn.disabled) return;
        confirmingReorder = true;
        conflictBackupUris = null;
        render();
      });
      primaryActions.appendChild(reorderPlaylistBtn);
    }

    if (isBridgeConfigured()) {
      const dlActive = Boolean(dlProgress?.active || downloading);
      const dlBtn = el('button', 'crate-btn', dlActive ? 'Downloading…' : 'Download set');
      dlBtn.type = 'button';
      dlBtn.dataset.crateFocus = 'download';
      dlBtn.disabled = dlActive;
      dlBtn.addEventListener('click', async () => {
        downloading = true;
        render();
        try {
          await downloadTracks(
            ordered.map((t) => t.uri),
            {
              trackMetaMap: buildTrackMetaMap(ordered),
            },
          );
        } finally {
          downloading = false;
          if (!drawer.signal.aborted) render();
        }
      });
      primaryActions.appendChild(dlBtn);
    }

    footFrag.append(
      primaryActions,
      buildExportButtons(() => session.getState().ordered, setName),
    );
    drawer.setFooter(footFrag);
  };

  renderFn = render;
  render();

  if (isPlaylistView && playlistUri) {
    Promise.all([
      loadPlaylistRawSnapshot(playlistUri, { signal: drawer.signal }).catch(() => null),
      getLatestReorderEntry(playlistUri).catch(() => null),
      idb.isAvailable().catch(() => false),
    ]).then(([snapshot, latestEntry, hasIdb]) => {
      if (drawer.signal.aborted) return;
      rawSnapshot = snapshot;
      latestReorderEntry = latestEntry;
      idbAvailable = Boolean(hasIdb);
      reorderMetaLoading = false;
      render();
    });
  }
}

export function registerSetlistMenu() {
  const item = new Spicetify.ContextMenu.Item(
    'Order this list as a set',
    (uris) => openSetPlanner(uris),
    (uris) =>
      Array.isArray(uris) &&
      uris.length > 0 &&
      uris.every((uri) => uri.startsWith('spotify:track:')),
    Spicetify.SVGIcons?.queue,
  );
  item.register();

  return () => {
    item.deregister?.();
  };
}
