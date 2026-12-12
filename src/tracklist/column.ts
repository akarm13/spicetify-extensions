import { CONFIG, DEFAULTS, saveConfig, clampColumnWidth, getConfigVersion } from '../config.ts';
import { hasActiveNegativeMiss, onCacheCleared, trackDb } from '../data/trackCache.ts';
import { isInfoComplete } from '../spotify/metadata.ts';
import { isLocalUri, parseTrackId } from '../spotify/uri.ts';
import { getRowTrackUri } from './rows.ts';
import { camelotFromKey, keyName } from '../music/theory.ts';
import { formatBpm, formatKeyLabel, formatMetaStats } from '../music/format.ts';
import { el } from '../utils/dom.ts';
import { UNCERTAIN_KEY_LABEL, createChip, keyIsUncertain } from '../ui/chip.ts';
import { GridCoordinator } from './grid.ts';
import { applyFilterToRow, getFilterState, refreshFilter } from './filter.ts';

const MIN_VIEWPORT_PX = 550;
const MIXING_MAX_WIDTH = 96;
const MAX_SHOWN_TRACKS = 5000;
const DOCKED_CELL_CSS =
  'display:inline-flex;align-items:center;justify-content:center;min-width:110px;margin-right:14px;flex-shrink:0;z-index:10;';
const DOCKED_HEADER_CSS =
  'display:inline-flex;align-items:center;justify-content:center;min-width:110px;margin-right:14px;flex-shrink:0;';

let enqueueTrackLookup: ((id: string, row: Element) => void) | null = null;

// Set per render: true while Spotify's own BPM/Key columns suppress ours.
let mixingHidesBpm = false;
let mixingStateByRoot = new WeakMap<Element, boolean>();
const shownTracks = new Set<string>();

// Tracks whose metadata we already tried to upgrade this session (prevents refetch loops).
const upgradeAttempts = new Set<string>();

onCacheCleared(() => {
  upgradeAttempts.clear();
});

export function setQueueTrackInfo(fn: (id: string, row: Element) => void) {
  enqueueTrackLookup = fn;
}

export function resetColumnState() {
  mixingHidesBpm = false;
  mixingStateByRoot = new WeakMap();
  shownTracks.clear();
  upgradeAttempts.clear();
}

export function effectiveColumnWidth(width: any = CONFIG.columnWidth) {
  return mixingHidesBpm ? Math.min(width, MIXING_MAX_WIDTH) : width;
}

const isTooNarrow = () =>
  typeof window !== 'undefined' && Number.isFinite(window.innerWidth)
    ? window.innerWidth < MIN_VIEWPORT_PX
    : false;

// Spotify's own "mixing" view adds native BPM and Key columns. Detecting localized header labels
// lets Diaton drop duplicate BPM while keeping the Camelot/written key chip and popover.
const NATIVE_MIX_LABELS = new Set([
  'bpm',
  'key',
  'tempo',
  'tonalidad',
  'tonart',
  'tonalité',
  'tom',
  'キー',
  'тональность',
  '키',
]);

function nativeMixingColumnsVisible(root: any = null) {
  const headers = GridCoordinator.getHeaderRows(root);
  if (headers.length === 0) {
    if (root && mixingStateByRoot.has(root)) return mixingStateByRoot.get(root)!;
    return false;
  }
  let found = false;
  for (const header of headers) {
    for (const cell of header.querySelectorAll('[role="columnheader"]')) {
      if (cell.closest('.crateHeaderCol')) continue;
      if (NATIVE_MIX_LABELS.has(cell.textContent.trim().toLowerCase())) {
        found = true;
        break;
      }
    }
    if (found) break;
  }
  if (root) mixingStateByRoot.set(root, found);
  return found;
}

function anyMetaFieldEnabled(config: any = CONFIG) {
  return Boolean(
    config.energy ||
    config.danceability ||
    config.acousticness ||
    config.instrumentalness ||
    config.liveness ||
    config.loudness ||
    config.speechiness ||
    config.valence ||
    config.timeSignature ||
    config.popularity ||
    config.year,
  );
}

function hasAnyDisplayField(showBpm) {
  return Boolean(showBpm || CONFIG.key || CONFIG.camelot || anyMetaFieldEnabled(CONFIG));
}

/**
 * Version signature stored on `data-crate-ver`. Uses the monotonic `getConfigVersion()` counter
 * rather than serializing `CONFIG`, so credentials (`CONFIG.token`, `CONFIG.endpoint`) are never
 * exposed in the DOM, while key/mode/tempo/schema updates always trigger a re-render.
 */
export function buildRenderSig(id, info, { mixing = mixingHidesBpm }: any = {}) {
  return [
    id ?? '',
    info?.key ?? '',
    info?.mode ?? '',
    info?.tempo ?? '',
    // The second reading of the key decides whether the badge carries its "?" mark.
    info?.altKey ?? '',
    info?.altMode ?? '',
    info?.popularity ?? '',
    info?.release_date ?? '',
    info?.v ?? '',
    mixing ? 'mix' : '',
    getConfigVersion(),
  ].join('|');
}

/** Insert Diaton's cell directly before the grid's trailing duration cell. */
function findTrailingAnchor(grid: Element, cell: Element): Element | null {
  const trailing = grid.lastElementChild;
  return trailing && trailing !== cell ? trailing : null;
}

/** Every Diaton cell/header currently in the DOM, except those in recommendations. */
function removeCrateCells(root: any = document) {
  root.querySelectorAll('.crateHeaderCol, .crateCell').forEach((node) => {
    if (!node.closest('[data-testid="recommended-track"]')) node.remove();
  });
}

function removeRecommendationCells(root: any = document) {
  root.querySelectorAll('.crateCell').forEach((node) => node.remove());
}

/** Applies a new column width to anything already rendered and optionally persists it. */
export function setColumnWidth(px, { persist = true }: any = {}) {
  const width = clampColumnWidth(px);
  if (width == null) return null;
  CONFIG.columnWidth = width;
  if (persist) saveConfig();
  const applied = effectiveColumnWidth(width);
  document.querySelectorAll<HTMLElement>('.crateSeparateCol').forEach((cell) => {
    cell.style.width = cell.style.minWidth = `${applied}px`;
  });
  GridCoordinator.scheduleFit(true);
  return width;
}

function attachResizeGrip(headerCol) {
  let grip = headerCol.querySelector('.crate-header-grip');
  if (!CONFIG.separateColumn) {
    grip?.remove();
    return;
  }
  if (grip) return;

  grip = el('span', 'crate-header-grip');
  grip.setAttribute('role', 'separator');
  grip.setAttribute('aria-orientation', 'vertical');
  grip.setAttribute('aria-label', 'Resize Diaton column');
  grip.tabIndex = 0;

  let dragging = false;
  let startX = 0;
  let startWidth = CONFIG.columnWidth;

  const commit = (nextWidth) => {
    setColumnWidth(nextWidth, { persist: true });
    document.dispatchEvent(new CustomEvent('crate-config-changed'));
  };

  grip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    dragging = true;
    startX = event.clientX;
    startWidth = CONFIG.columnWidth;
    grip.classList.add('crate-header-grip--dragging');
    grip.setPointerCapture?.(event.pointerId);
  });

  grip.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    event.preventDefault();
    const nextWidth = clampColumnWidth(startWidth + (event.clientX - startX));
    setColumnWidth(nextWidth, { persist: false });
  });

  const endDrag = (event) => {
    if (!dragging) return;
    dragging = false;
    grip.classList.remove('crate-header-grip--dragging');
    grip.releasePointerCapture?.(event.pointerId);
    commit(CONFIG.columnWidth);
  };

  grip.addEventListener('pointerup', endDrag);
  grip.addEventListener('pointercancel', endDrag);

  grip.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
  });

  grip.addEventListener('dblclick', (event) => {
    event.preventDefault();
    event.stopPropagation();
    commit(DEFAULTS.columnWidth);
  });

  grip.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      commit(CONFIG.columnWidth + 10);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      commit(CONFIG.columnWidth - 10);
    } else if (event.key === 'Home') {
      event.preventDefault();
      commit(DEFAULTS.columnWidth);
    }
  });

  headerCol.appendChild(grip);
}

function mountCellInRow(cell: HTMLElement, trailingCell: HTMLElement, isHeader: boolean) {
  const rowGrid = trailingCell.parentElement;
  if (!rowGrid) return;

  if (CONFIG.separateColumn) {
    // Anchor directly before trailingCell (.main-trackList-rowSectionEnd) when it is a child of
    // rowGrid so full-width Mix rows appended after duration never displace Diaton's column.
    const anchor =
      trailingCell !== cell && trailingCell.parentElement === rowGrid
        ? trailingCell
        : findTrailingAnchor(rowGrid, cell);
    const wasSeparate = cell.classList.contains('crateSeparateCol');
    if (!wasSeparate) {
      cell.classList.add('crateSeparateCol');
      cell.style.cssText = '';
    }
    const role = isHeader ? 'columnheader' : 'gridcell';
    if (cell.getAttribute('role') !== role) {
      cell.setAttribute('role', role);
    }
    const px = `${effectiveColumnWidth(CONFIG.columnWidth)}px`;
    if (cell.style.width !== px) cell.style.width = px;
    if (cell.style.minWidth !== px) cell.style.minWidth = px;
    if (anchor && (cell.parentElement !== rowGrid || cell.nextElementSibling !== anchor)) {
      rowGrid.insertBefore(cell, anchor);
    }
    return;
  }

  cell.classList.remove('crateSeparateCol');
  cell.removeAttribute('role');
  const dockedCss = isHeader ? DOCKED_HEADER_CSS : DOCKED_CELL_CSS;
  if (cell.style.cssText !== dockedCss) {
    cell.style.cssText = dockedCss;
  }
  if (trailingCell.firstElementChild !== cell) {
    trailingCell.insertBefore(cell, trailingCell.firstChild);
  }
}

function buildHeaderText(headerRow: Element, title: string, extraClass: string) {
  const span = el('span', null, title);
  const sample = headerRow.querySelector('[role="columnheader"] span');
  if (sample) {
    span.className = sample.className;
    for (const { name, value } of Array.from(sample.attributes)) {
      if (name !== 'class' && name !== 'style') span.setAttribute(name, value);
    }
  } else {
    span.className = 'encore-text encore-text-body-small';
    span.style.color = 'var(--spice-subtext, #b3b3b3)';
    span.style.fontSize = '12px';
    span.style.fontWeight = '400';
  }
  if (extraClass) span.classList.add(extraClass);
  return span;
}

function ensureHeaderCell(headerRow: Element, { syncGrid = true }: any = {}) {
  const trailing = GridCoordinator.getRowInsertionPoint(headerRow, true);
  if (!trailing) return;
  trailing.classList.add('diaton-end-cell');

  let col = headerRow.querySelector<HTMLElement>('.crateHeaderCol');
  if (!col) {
    col = el('div', 'crateHeaderCol');
    col.appendChild(buildHeaderText(headerRow, 'Diaton', 'crateheader'));
  }
  attachResizeGrip(col);
  mountCellInRow(col, trailing, true);
  if (syncGrid) GridCoordinator.syncRowGrid(headerRow, true);
}

function ensureRowCell(trackRow: Element, { syncGrid = true }: any = {}): HTMLElement | null {
  const trailing = GridCoordinator.getRowInsertionPoint(trackRow, false);
  if (!trailing) return null;
  trailing.classList.add('diaton-end-cell');

  let cell = trackRow.querySelector<HTMLElement>('.crateCell');
  if (!cell) cell = el('div', 'crateCell');
  mountCellInRow(cell, trailing, false);
  if (syncGrid) GridCoordinator.syncRowGrid(trackRow, false);
  return cell;
}

/**
 * Builds the two-line cell: [key chip] [bpm] on top, the selected extra fields below. The column is
 * a scanning surface, so the chip shows the compact notation and the popover carries the detail.
 */
export function renderCell(info, showBpm, { trackUri = '' }: any = {}) {
  // Fade in the first time a track's cell appears, not every time Spotify recycles the row.
  const fresh = Boolean(trackUri) && !shownTracks.has(trackUri);
  if (fresh) {
    if (shownTracks.size >= MAX_SHOWN_TRACKS) {
      const oldest = shownTracks.values().next().value;
      if (oldest !== undefined) shownTracks.delete(oldest);
    }
    shownTracks.add(trackUri);
  }
  const container = el('div', fresh ? 'crate-info crate-animate' : 'crate-info');
  const top = el('div', 'crate-top');

  if (CONFIG.key || CONFIG.camelot) {
    const camelot = camelotFromKey(info.key, info.mode);
    const label = formatKeyLabel(info.key, info.mode, {
      showKey: CONFIG.key,
      showCamelot: CONFIG.camelot,
    });
    const filter = getFilterState();
    const pressed = Boolean(!filter.matchNowPlaying && camelot && filter.code === camelot);
    const uncertain = Boolean(camelot) && keyIsUncertain(info);
    const spoken = camelot ? `${keyName(info.key, info.mode)} (${camelot})` : undefined;
    // Hue only when the Camelot notation is actually shown; otherwise a neutral badge.
    const chip = createChip(CONFIG.camelot && camelot ? camelot : '', label, {
      interactive: Boolean(camelot),
      pressed,
      camelot: camelot || '',
      tempo: info.tempo,
      source: info.source || info.keySource || 'audio-features',
      uri: trackUri,
      uncertain,
      ariaLabel: uncertain ? `${spoken}, ${UNCERTAIN_KEY_LABEL}` : spoken,
    });
    top.appendChild(chip);
  }

  if (showBpm) {
    const bpmText = formatBpm(info.tempo);
    if (bpmText) {
      // The unit is its own span so a narrow column can drop it and keep the number (styles.ts).
      const bpm = el('span', 'crate-bpm');
      bpm.appendChild(el('span', 'crate-bpm__value', bpmText.replace(/ BPM$/, '')));
      if (bpmText.endsWith(' BPM')) bpm.appendChild(el('span', 'crate-bpm__unit', ' BPM'));
      top.appendChild(bpm);
    }
  }

  if (top.childElementCount > 0) container.appendChild(top);

  const stats = formatMetaStats(info, CONFIG);
  if (stats.length > 0) {
    const meta = el('div', 'crate-meta');
    stats.forEach((stat, index) => {
      meta.appendChild(el('span', 'crate-meta__item', stat));
      if (index < stats.length - 1) {
        meta.appendChild(el('span', 'crate-meta__sep', '·'));
      }
    });
    container.appendChild(meta);
  }

  return container;
}

export function addInfoToTrack(
  track,
  isRecommendation: any = false,
  { syncGrid = true, mixing: precomputedMixing, trackUri: knownUri }: any = {},
) {
  if (!track || GridCoordinator.isInsideSearchBarDropdown(track)) return;

  if (!isRecommendation) {
    isRecommendation = track.closest?.('[data-testid="recommended-track"]') !== null;
  }

  if (!isRecommendation && !CONFIG.playlist) {
    track.querySelector?.('.crateCell')?.remove();
    return;
  }
  if (isRecommendation && !CONFIG.recommendations) {
    track.querySelector?.('.crateCell')?.remove();
    return;
  }

  let mixing: boolean;
  if (typeof precomputedMixing === 'boolean') {
    mixing = precomputedMixing;
  } else {
    const tracklistRoot = !isRecommendation ? (track.closest?.(ROOT_SELECTORS) ?? null) : null;
    mixing =
      !isRecommendation && CONFIG.hideWithMixing && nativeMixingColumnsVisible(tracklistRoot);
  }
  mixingHidesBpm = mixing;
  const showBpm = CONFIG.bpm && !mixing;

  if (!hasAnyDisplayField(showBpm)) {
    track.querySelector?.('.crateCell')?.remove();
    return;
  }

  const hasCell = track.querySelector?.('.crate-info') !== null;
  const trackUri = knownUri !== undefined ? knownUri : getRowTrackUri(track);
  const id = !isLocalUri(trackUri) ? parseTrackId(trackUri) : null;
  if (!trackUri || !id) {
    track.dataset.crateSkip = trackUri || 'non-track';
    if (hasCell) track.querySelector?.('.crate-info')?.remove();
    // A recycled row may have been a track a moment ago. Left tagged, the episode or local file
    // now in it would stay dimmed by the filter and keep being treated as that track.
    delete track.dataset.crateUri;
    delete track.dataset.crateVer;
    delete track.dataset.crateQueued;
    track.classList?.remove?.('crate-dimmed');
    return;
  }
  delete track.dataset.crateSkip;

  if (!isRecommendation && isTooNarrow()) return;

  track.dataset.crateUri = trackUri;
  const cell = ensureRowCell(track, { syncGrid });

  const info = trackDb[id];

  if (!info) {
    if (hasCell) track.querySelector?.('.crate-info')?.remove();
    if (hasActiveNegativeMiss(id)) {
      track.dataset.crateVer = 'miss';
      delete track.dataset.crateQueued;
    } else {
      track.dataset.crateQueued = id;
      enqueueTrackLookup?.(id, track);
    }
    if (syncGrid) GridCoordinator.scheduleFit();
    return;
  }

  delete track.dataset.crateQueued;

  if (!isInfoComplete(info) && !upgradeAttempts.has(id)) {
    upgradeAttempts.add(id);
    enqueueTrackLookup?.(id, track);
  }

  const sig = buildRenderSig(id, info, { mixing });
  if (hasCell && track.dataset.crateVer === sig) {
    if (syncGrid) GridCoordinator.scheduleFit();
    return;
  }
  track.dataset.crateVer = sig;

  if (cell) {
    cell.textContent = '';
    cell.appendChild(renderCell(info, showBpm, { trackUri }));
  }

  applyFilterToRow(track);
  if (syncGrid) GridCoordinator.scheduleFit();
}

const ROOT_SELECTORS = [
  'main .main-trackList-indexable',
  'main [data-testid="playlist-tracklist"]',
  'main [data-testid="track-list"]',
  'main [role="grid"]',
].join(', ');

/** Top-level tracklist containers inside `<main>`, excluding popups and nested grids. */
export function findTracklistRoots(): Element[] {
  const candidates = [...document.querySelectorAll(ROOT_SELECTORS)].filter(
    (node) => !GridCoordinator.isInsideSearchBarDropdown(node),
  );
  return candidates.filter(
    (node) => !candidates.some((ancestor) => ancestor !== node && ancestor.contains(node)),
  );
}

export function updateTracklist(tracklist: Element | null, rowObserver: IntersectionObserver) {
  if (!tracklist) return;

  if (!CONFIG.playlist) {
    removeCrateCells(tracklist);
    GridCoordinator.scheduleFit(true);
    return;
  }

  if (isTooNarrow()) {
    removeCrateCells(tracklist);
    GridCoordinator.scheduleFit(true);
    return;
  }

  mixingHidesBpm = CONFIG.hideWithMixing && nativeMixingColumnsVisible(tracklist);
  const showBpm = CONFIG.bpm && !mixingHidesBpm;

  if (!hasAnyDisplayField(showBpm)) {
    removeCrateCells(tracklist);
    GridCoordinator.scheduleFit(true);
    return;
  }

  const headers = GridCoordinator.getHeaderRows(tracklist);
  for (const header of headers) {
    ensureHeaderCell(header, { syncGrid: false });
  }

  const filter = getFilterState();
  if (
    filter.code ||
    filter.matchNowPlaying ||
    tracklist.querySelector('.crate-dimmed, .crateHeaderCol[data-filter-active="true"]')
  ) {
    refreshFilter();
  }

  const rowsToSync = [];
  for (const row of GridCoordinator.getTrackRows(tracklist)) {
    const recommended = row.closest('[data-testid="recommended-track"]') !== null;
    if (recommended && !CONFIG.recommendations) continue;

    const hasCellNode = row.querySelector('.crateCell') !== null;
    const rendered = row.querySelector('.crate-info') !== null;
    const uri = getRowTrackUri(row);
    const id = parseTrackId(uri);

    if (!id) {
      if (row.dataset.crateSkip === (uri || 'non-track')) continue;
    } else if (row.dataset.crateSkip) {
      delete row.dataset.crateSkip;
    }

    const cachedInfo = id ? trackDb[id] : null;
    if (
      hasCellNode &&
      rendered &&
      id &&
      cachedInfo &&
      row.dataset.crateUri === uri &&
      row.dataset.crateVer === buildRenderSig(id, cachedInfo, { mixing: mixingHidesBpm })
    ) {
      rowsToSync.push(row);
      continue;
    }

    // Reserve the column slot and stamp the grid template synchronously before paint so newly
    // virtualized rows never shift columns or wrap onto a second line while scrolling.
    if (id && cachedInfo) {
      addInfoToTrack(row, recommended, {
        syncGrid: false,
        mixing: mixingHidesBpm,
        trackUri: uri,
      });
      rowsToSync.push(row);
      continue;
    }

    if (id) {
      ensureRowCell(row, { syncGrid: false });
      rowsToSync.push(row);
    }

    if (!rendered && id) {
      if (row.dataset.crateQueued === id && !trackDb[id]) continue;
      if (row.dataset.crateVer === 'miss' && hasActiveNegativeMiss(id)) continue;
    }

    const prevId = parseTrackId(row.dataset.crateUri);
    const needsRefresh =
      rendered &&
      ((uri && uri !== row.dataset.crateUri) ||
        (prevId &&
          trackDb[prevId] &&
          row.dataset.crateVer !==
            buildRenderSig(prevId, trackDb[prevId], { mixing: mixingHidesBpm })));

    if (!row.classList.contains('crate-observed') || !rendered || needsRefresh) {
      row.classList.add('crate-observed');
      rowObserver.observe(row);
    }
  }

  for (const header of headers) GridCoordinator.syncRowGrid(header, true);
  for (const row of rowsToSync) GridCoordinator.syncRowGrid(row, false);
}

export function updateRecommendations(section: Element | null, rowObserver: IntersectionObserver) {
  if (!section) return;

  if (!CONFIG.recommendations) {
    removeRecommendationCells(section);
    return;
  }

  const rowsToSync = [];
  const rowNodes = section.querySelectorAll<HTMLElement>(
    '[data-testid="tracklist-row"], .main-trackList-trackListRow, [role="row"]',
  );
  for (const row of rowNodes) {
    if (row.querySelector('[role="columnheader"]')) continue;
    const hasCellNode = row.querySelector('.crateCell') !== null;
    const rendered = row.querySelector('.crate-info') !== null;
    const uri = getRowTrackUri(row);
    const id = parseTrackId(uri);

    if (!id && row.dataset.crateSkip === (uri || 'non-track')) continue;

    const cachedInfo = id ? trackDb[id] : null;
    if (
      hasCellNode &&
      rendered &&
      id &&
      cachedInfo &&
      row.dataset.crateUri === uri &&
      row.dataset.crateVer === buildRenderSig(id, cachedInfo, { mixing: false })
    ) {
      rowsToSync.push(row);
      continue;
    }

    if (id && cachedInfo) {
      addInfoToTrack(row, true, { syncGrid: false, mixing: false, trackUri: uri });
      rowsToSync.push(row);
      continue;
    }

    if (id) {
      ensureRowCell(row, { syncGrid: false });
      rowsToSync.push(row);
    }

    if (!rendered && id && row.dataset.crateQueued === id && !trackDb[id]) continue;
    if (!rendered && id && row.dataset.crateVer === 'miss' && hasActiveNegativeMiss(id)) continue;

    if (!row.classList.contains('crate-observed') || !rendered) {
      row.classList.add('crate-observed');
      rowObserver.observe(row);
    }
  }

  for (const row of rowsToSync) GridCoordinator.syncRowGrid(row, false);
}
