import { mixesWith, pitchPercent } from '../music/mixing.ts';
import { camelotFromKey, normalizeCamelot } from '../music/theory.ts';
import { trackDb } from '../data/trackCache.ts';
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
 */

const DIMMED = 'crate-dimmed';
const DEFAULT_PITCH_WINDOW = 6;

let activeCode = null;
let activeTempo = null;
let activePitchWindow = DEFAULT_PITCH_WINDOW;
let matchNowPlaying = false;
let filterController = null;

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

export function setFilter(code, options: any = {}) {
  const normalized = code ? normalizeCamelot(code) || String(code).toUpperCase() : null;
  if (!normalized) {
    activeCode = null;
    activeTempo = null;
    activePitchWindow = DEFAULT_PITCH_WINDOW;
    matchNowPlaying = Boolean(options.keepMatchNowPlaying && matchNowPlaying);
  } else {
    activeCode = normalized;
    activeTempo = normalizeTempo(options.tempo);
    const windowVal = Number(options.pitchWindow);
    activePitchWindow =
      Number.isFinite(windowVal) && windowVal > 0 ? windowVal : DEFAULT_PITCH_WINDOW;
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
  if (keepMatchNowPlaying && matchNowPlaying) return;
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

function formatHeaderText(matchCount, totalRows) {
  if (!activeCode) {
    return matchNowPlaying ? 'Diaton · Now Playing' : 'Diaton';
  }
  // The key the way the badges below print it, so a Key-only setup never sees a Camelot code here.
  const parts = ['Diaton', compactKeyLabel(activeCode)];
  if (activeTempo != null) parts.push(`±${activePitchWindow}%`);
  if (totalRows > 0) parts.push(String(matchCount));
  return parts.join(' · ');
}

function updateHeader(matchCount: any = 0, totalRows: any = 0) {
  const isActive = Boolean(activeCode || matchNowPlaying);
  const text = formatHeaderText(matchCount, totalRows);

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

/** Applies the active filter to a single rendered track row and refreshes the header match count. */
export function applyFilterToRow(row) {
  if (!row) return;
  if (!activeCode) {
    row.classList?.remove?.(DIMMED);
    updateHeader(0, 0);
    updateChipPressedState();
    return;
  }

  const uri = row.dataset?.crateUri;
  const id = uri ? uri.split(':')[2] : null;
  const info = id ? trackDb[id] : null;
  row.classList?.toggle?.(DIMMED, !matchesFilter(info));

  const rows = queryAll(ROW_SELECTOR);
  let matches = 0;
  for (const item of rows) {
    if (!item.classList?.contains?.(DIMMED)) matches += 1;
  }
  updateHeader(matches, rows.length);
  updateChipPressedState();
}

/** Applies the current filter to whatever rows are in the DOM. Safe to call often. */
export function refreshFilter() {
  let totalRows = 0;
  let matchCount = 0;

  if (!activeCode) {
    for (const row of queryAll(`.${DIMMED}`)) {
      row.classList?.remove?.(DIMMED);
    }
  } else {
    const rows = queryAll(ROW_SELECTOR);
    totalRows = rows.length;
    for (const row of rows) {
      const uri = row.dataset?.crateUri;
      const id = uri ? uri.split(':')[2] : null;
      const info = id ? trackDb[id] : null;
      const match = matchesFilter(info);
      row.classList?.toggle?.(DIMMED, !match);
      if (match) matchCount += 1;
    }
  }

  updateHeader(matchCount, totalRows);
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
