import { CONFIG } from '../config.ts';
import { mixesWith, pitchPercent } from '../music/mixing.ts';
import { camelotFromKey, normalizeCamelot } from '../music/theory.ts';
import { trackDb } from '../data/trackCache.ts';
import { loadContextTracks } from '../spotify/contextTracks.ts';
import { parseTrackId } from '../spotify/uri.ts';
import { compactKeyLabel } from '../ui/chip.ts';

/**
 * Compatible-key + tempo filter.
 *
 * Click a key badge and everything that does not mix with it (harmonically and optionally within
 * ±6% BPM, half/double-time aware) dims. Rows are dimmed rather than hidden because the tracklist
 * is virtualized and removing rows changes what the client thinks it is rendering; opacity keeps
 * the layout identical.
 *
 * Clicking the Now Playing key badge toggles live "Match Now Playing" filtering that automatically
 * follows track changes.
 *
 * The header names the active filter and, once the whole list has been read in the background, how
 * many of its tracks match. The rendered rows are never counted: there are only a few dozen of them
 * and the number would change with every scroll.
 */

const DIMMED = 'crate-dimmed';
const DEFAULT_PITCH_WINDOW = 6;

let activeCode = null;
let activeTempo = null;
let activePitchWindow = DEFAULT_PITCH_WINDOW;
let matchNowPlaying = false;
let filterController = null;

// The header's match count is over the whole list, never the few dozen rows the client has
// rendered: `countFor` names the filter and page the number belongs to, `matchCount` is null until
// the full list has been read (and stays null if it cannot be).
let countFor = null;
let matchCount = null;
let countController = null;
let headerTimer = null;

function normalizeTempo(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Track rows Diaton has tagged. Key chips carry `data-crate-uri` too (the popover reads it), so a bare
 * attribute selector would count every matching row twice and dim the chips on top of their rows.
 */
export const ROW_SELECTOR = '[data-crate-uri]:not(.crate-chip)';

function queryAll(selector) {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') {
    return [];
  }
  return Array.from(document.querySelectorAll(selector));
}

function hasBlockingOverlay() {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') {
    return false;
  }
  return Boolean(
    document.querySelector(
      '#crate-popover:not([hidden]), .crate-drawer--open, .GenericModal, [role="dialog"]:not([hidden])',
    ),
  );
}

export function getActiveFilter() {
  return activeCode;
}

export function getFilterState() {
  return {
    code: activeCode,
    tempo: activeTempo,
    pitchWindow: activePitchWindow,
    matchNowPlaying,
  };
}

/** Pure predicate checking whether a cached track record matches the active filter. */
export function matchesFilter(info) {
  if (!activeCode) return true;
  if (!info || typeof info !== 'object') return false;

  const code = camelotFromKey(info.key, info.mode);
  if (!code || !mixesWith(activeCode, code)) return false;

  if (activeTempo != null) {
    const pct = pitchPercent(activeTempo, info.tempo);
    if (pct === null || Math.abs(pct) > activePitchWindow) return false;
  }

  return true;
}

function configuredPitchWindow() {
  const val = Number(CONFIG.pitchWindow);
  return Number.isFinite(val) && val >= 0 ? val : DEFAULT_PITCH_WINDOW;
}

export function setFilter(code, options: any = {}) {
  const normalized = code ? normalizeCamelot(code) || String(code).toUpperCase() : null;
  if (!normalized) {
    activeCode = null;
    activeTempo = null;
    activePitchWindow = configuredPitchWindow() || DEFAULT_PITCH_WINDOW;
    matchNowPlaying = Boolean(options.keepMatchNowPlaying && matchNowPlaying);
  } else {
    activeCode = normalized;
    const explicitWindow = options.pitchWindow !== undefined ? Number(options.pitchWindow) : null;
    const resolvedWindow =
      explicitWindow !== null && Number.isFinite(explicitWindow) && explicitWindow >= 0
        ? explicitWindow
        : configuredPitchWindow();
    if (resolvedWindow === 0) {
      activeTempo = null;
      activePitchWindow = DEFAULT_PITCH_WINDOW;
    } else {
      activeTempo = normalizeTempo(options.tempo);
      activePitchWindow = resolvedWindow > 0 ? resolvedWindow : DEFAULT_PITCH_WINDOW;
    }
    matchNowPlaying = Boolean(options.matchNowPlaying);
  }
  refreshFilter();
}

export function toggleFilter(code, options: any = {}) {
  const normalized = code ? normalizeCamelot(code) || String(code).toUpperCase() : null;
  if (!normalized) {
    clearFilter();
    return;
  }

  if (options.matchNowPlaying) {
    toggleMatchNowPlaying(normalized, options.tempo);
    return;
  }

  const nextTempo = normalizeTempo(options.tempo);
  if (!matchNowPlaying && activeCode === normalized && activeTempo === nextTempo) {
    clearFilter();
  } else {
    setFilter(normalized, { ...options, tempo: nextTempo, matchNowPlaying: false });
  }
}

export function toggleMatchNowPlaying(code, tempo: any = null) {
  if (matchNowPlaying) {
    clearFilter();
    return;
  }
  const normalized = code ? normalizeCamelot(code) || String(code).toUpperCase() : null;
  if (!normalized) return;
  setFilter(normalized, { tempo, matchNowPlaying: true });
}

/** Keeps live "Match Now Playing" synchronized when playback moves to a new track. */
export function syncNowPlayingFilter(code, tempo: any = null) {
  if (!matchNowPlaying) return;
  const normalized = code ? normalizeCamelot(code) || String(code).toUpperCase() : null;
  if (!normalized) {
    activeCode = null;
    activeTempo = null;
    refreshFilter();
    return;
  }
  setFilter(normalized, { tempo, matchNowPlaying: true });
}

export function clearFilter({ keepMatchNowPlaying = false }: any = {}) {
  if (keepMatchNowPlaying && matchNowPlaying) {
    // Navigation keeps Match Now Playing on, but the count belonged to the page just left.
    resetMatchCount();
    return;
  }
  matchNowPlaying = false;
  setFilter(null);
}

function updateChipPressedState() {
  for (const chip of queryAll('.crate-chip[data-camelot]')) {
    const isNowPlayingChip = chip.dataset?.crateNowPlaying === 'true';
    const pressed = matchNowPlaying
      ? isNowPlayingChip
      : Boolean(activeCode && !isNowPlayingChip && chip.dataset?.camelot === activeCode);
    chip.setAttribute?.('aria-pressed', String(pressed));
  }
}

function formatHeaderText() {
  if (!activeCode) {
    return matchNowPlaying ? 'Diaton · Now Playing' : 'Diaton';
  }
  // The key the way the badges below print it, so a Key-only setup never sees a Camelot code here.
  const parts = ['Diaton', compactKeyLabel(activeCode)];
  if (activeTempo != null) parts.push(`±${activePitchWindow}%`);
  if (matchCount != null) parts.push(String(matchCount));
  return parts.join(' · ');
}

function currentPathname() {
  try {
    return String((globalThis as any).Spicetify?.Platform?.History?.location?.pathname ?? '');
  } catch {
    return '';
  }
}

function resetMatchCount() {
  if (countController) {
    countController.abort();
    countController = null;
  }
  countFor = null;
  matchCount = null;
}

/**
 * Counts matches over the whole list in the background, once per filter and page. Cancelled when
 * the filter changes or clears and when the page changes; a failed or partial read shows no number.
 */
function syncMatchCount() {
  if (!activeCode) {
    resetMatchCount();
    return;
  }
  const wanted = [activeCode, activeTempo, activePitchWindow, currentPathname()].join('|');
  if (wanted === countFor) return;

  resetMatchCount();
  countFor = wanted;
  const controller = new AbortController();
  countController = controller;

  // Not an async function: a missing client API must reject here, not throw into the caller.
  Promise.resolve()
    .then(() => loadContextTracks({ signal: controller.signal }))
    .then((tracks) => {
      if (controller.signal.aborted || countFor !== wanted) return;
      countController = null;
      // On a page the client cannot list, the loader hands back only the rendered rows, and
      // counting those would be the number this header must never show.
      if (!Array.isArray(tracks) || tracks.length === 0 || (tracks as any).renderedOnly) return;
      // The same record a row is dimmed by when it is still in memory, else the one it loaded with.
      matchCount = tracks.filter((track) => matchesFilter(trackDb[track.id] ?? track.info)).length;
      updateHeader();
    })
    .catch(() => {
      // Aborted, or the list could not be read: the header keeps its label without a number.
      if (countController === controller) countController = null;
    });
}

/** One header and chip refresh for a burst of row renders, instead of a document query per row. */
function scheduleHeaderUpdate() {
  if (headerTimer !== null) return;
  headerTimer = setTimeout(() => {
    headerTimer = null;
    updateHeader();
    updateChipPressedState();
  }, 0);
}

function updateHeader() {
  const isActive = Boolean(activeCode || matchNowPlaying);
  const text = formatHeaderText();

  for (const label of queryAll('.crateHeaderCol .crateheader')) {
    // Setting identical text still replaces its node and wakes the track-list observer.
    if (label.textContent !== text) label.textContent = text;
  }

  for (const header of queryAll('.crateHeaderCol')) {
    if (isActive) {
      const bpmHint =
        activeTempo != null
          ? ` within ±${activePitchWindow}% of ${Math.round(activeTempo)} BPM`
          : '';
      const modeHint = matchNowPlaying ? ' (Match Now Playing)' : '';
      const title = activeCode
        ? `Showing tracks that mix with ${activeCode}${bpmHint}${modeHint}. Click header or press Esc to clear.`
        : 'Match Now Playing active — waiting for key data. Click header or press Esc to clear.';
      if (header.title !== title) header.title = title;
      header.setAttribute?.('data-filter-active', 'true');
    } else {
      header.removeAttribute?.('title');
      header.removeAttribute?.('data-filter-active');
    }
  }
}

/**
 * Applies the active filter to a single rendered track row. This runs on every row render, so it
 * touches only that row; the header and the chips' pressed state follow in one batched update.
 */
export function applyFilterToRow(row) {
  if (!row) return;
  if (!activeCode) {
    if (row.classList?.contains?.(DIMMED)) {
      row.classList.remove(DIMMED);
    }
    // No active filter: skip scheduling full-document header/chip queries on every row render.
    if (!matchNowPlaying) return;
  } else {
    const id = parseTrackId(row.dataset?.crateUri);
    const info = id ? trackDb[id] : null;
    row.classList?.toggle?.(DIMMED, !matchesFilter(info));
  }
  scheduleHeaderUpdate();
}

/** Applies the current filter to whatever rows are in the DOM. Safe to call often. */
export function refreshFilter() {
  if (!activeCode) {
    for (const row of queryAll(`.${DIMMED}`)) {
      row.classList?.remove?.(DIMMED);
    }
  } else {
    for (const row of queryAll(ROW_SELECTOR)) {
      const uri = row.dataset?.crateUri;
      const id = uri ? uri.split(':')[2] : null;
      const info = id ? trackDb[id] : null;
      row.classList?.toggle?.(DIMMED, !matchesFilter(info));
    }
  }

  syncMatchCount();
  updateHeader();
  updateChipPressedState();
}

function activateChip(chip, { shiftKey = false }: any = {}) {
  const code = chip.dataset?.camelot;
  if (!code) return;
  const tempo = shiftKey ? null : normalizeTempo(chip.dataset?.crateTempo);
  if (chip.dataset?.crateNowPlaying === 'true') {
    toggleMatchNowPlaying(code, tempo);
  } else {
    toggleFilter(code, { tempo });
  }
}

export function disposeKeyFilter() {
  resetMatchCount();
  if (headerTimer !== null) {
    clearTimeout(headerTimer);
    headerTimer = null;
  }
  if (filterController) {
    filterController.abort();
    filterController = null;
  }
}

export function initKeyFilter() {
  disposeKeyFilter();
  filterController = new AbortController();
  const { signal } = filterController;

  document.addEventListener(
    'click',
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      // Ignore clicks inside the key popover; popover handles its own neighbour/action clicks.
      if (target.closest('#crate-popover')) return;

      const chip = target.closest('.crate-chip[data-camelot]');
      if (chip) {
        // The badge lives inside a row: without this the click also starts playback.
        event.preventDefault();
        event.stopPropagation();
        activateChip(chip, { shiftKey: event.shiftKey });
        return;
      }

      // Clicking the active Diaton column header clears the filter (ignoring drag-resize grip).
      if (
        (activeCode || matchNowPlaying) &&
        !target.closest('.crate-header-grip') &&
        target.closest('.crateHeaderCol[data-filter-active="true"]')
      ) {
        event.preventDefault();
        event.stopPropagation();
        clearFilter();
      }
    },
    { capture: true, signal },
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && (activeCode || matchNowPlaying)) {
        if (hasBlockingOverlay()) return;
        clearFilter();
        return;
      }

      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('#crate-popover')) return;

      const chip = target.closest('.crate-chip[data-camelot]');
      if (chip) {
        event.preventDefault();
        event.stopPropagation();
        activateChip(chip, { shiftKey: event.shiftKey });
      }
    },
    { signal },
  );

  return disposeKeyFilter;
}
