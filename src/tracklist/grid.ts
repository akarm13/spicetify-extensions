/**
 * Diaton tracklist CSS-grid layout manager.
 *
 * Spotify renders each tracklist header and row as an independent CSS grid whose columns come from
 * client resize variables. Because Spicetify provides no native API for adding a tracklist column,
 * this module discovers active tracklists inside `<main>`, injects a column track (or widens the
 * trailing cell in docked mode) in batched read/write animation frames, and restores Spotify's
 * original inline styles whenever Diaton's cells are hidden or unmounted.
 */

const STYLE_ELEMENT_ID = 'diaton-grid-layout-styles';
const LAYOUT_STAMP_ATTR = 'data-diaton-layout';
const MIN_FLEX_COLUMN_PX = 120;
const DEFAULT_COLUMN_PX = 160;

const POPUP_ANCESTOR_SELECTOR = [
  '[role="listbox"]',
  '[role="dialog"]',
  '[role="menu"]',
  '[role="combobox"]',
  '[data-encore-id="popover"]',
  '[class*="search-searchResult"]',
  'header',
].join(', ');

const TRACKLIST_CONTAINER_SELECTOR = [
  '[data-testid="playlist-tracklist"]',
  '[data-testid="track-list"]',
  '.main-trackList-indexable',
  '[role="grid"]',
  '[role="table"]',
].join(', ');

const HEADER_CANDIDATE_SELECTOR = [
  '.main-trackList-trackListHeaderRow',
  '[data-testid="playlist-tracklist"] [role="row"]',
  '[data-testid="track-list"] [role="row"]',
  '[role="grid"] [role="row"]',
  '[role="table"] [role="row"]',
].join(', ');

const ROW_CANDIDATE_SELECTOR = [
  '[data-testid="tracklist-row"]',
  '.main-trackList-trackListRow',
  '.main-trackList-trackListRowGrid',
  '[data-testid="playlist-tracklist"] [role="row"]',
  '[data-testid="track-list"] [role="row"]',
  '[role="grid"] [role="row"]',
].join(', ');

interface GridRecord {
  node: HTMLElement;
  originalInline: string;
  appliedTemplate: string;
  signature: string;
  strategy: 'css' | 'px' | '';
}

interface PendingGrid {
  node: HTMLElement;
  record: GridRecord;
  candidateTemplate: string | null;
  computedColumns: string;
  strategy: 'css' | 'px' | '';
}

interface TracklistGroup {
  headerGrids: HTMLElement[];
  rowGrids: HTMLElement[];
  headerEndCell: HTMLElement | null;
  widestRowEndCell: HTMLElement | null;
  widestRowRank: number;
  columnCells: HTMLElement[];
}

interface CachedTemplate {
  appliedTemplate: string;
  strategy: 'css' | 'px' | '';
  signature: string;
}

interface GroupLayoutCache {
  nativeVar: string;
  header: CachedTemplate | null;
  row: CachedTemplate | null;
  endMinWidth: number;
  extraWidth: number;
  clientWidth: number;
}

const layoutRecords = new WeakMap<HTMLElement, GridRecord>();
const stylesheetTemplateCache = new Map<string, string | null>();
const watchedStyleNodes = new Set<Element>();
let groupLayouts = new WeakMap<Element, GroupLayoutCache>();

let stylesMounted = false;
let forceRelayout = false;
let fittingNow = false;
let pendingFrame = 0;
let styleMutationFrame = 0;
let observedMainEl: Element | null = null;
let lastMainWidth = -1;
let resizeWatcher: ResizeObserver | null = null;
let styleWatcher: MutationObserver | null = null;

function ensureLayoutStyles() {
  if (stylesMounted || typeof document === 'undefined') return;
  let tag = document.getElementById(STYLE_ELEMENT_ID);
  if (!tag) {
    tag = document.createElement('style');
    tag.id = STYLE_ELEMENT_ID;
    document.head.appendChild(tag);
  }
  tag.textContent = `
    .diaton-end-cell {
      display: flex !important;
      align-items: center !important;
      justify-content: flex-end !important;
      overflow: visible !important;
      min-width: max-content !important;
      justify-self: end !important;
    }
    .crateSeparateCol {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 6px;
      box-sizing: border-box;
      justify-self: center;
      flex-shrink: 0;
      min-width: 0;
      z-index: 10;
    }
  `;
  stylesMounted = true;
}

function isOutsideTracklist(node: Element | null): boolean {
  if (typeof window === 'undefined') return false;
  if (!node || !node.closest('main')) return true;
  return node.closest(POPUP_ANCESTOR_SELECTOR) !== null;
}

function findTrailingCell(row: Element, isHeader: boolean): HTMLElement | null {
  const legacyEnd = row.querySelector<HTMLElement>('.main-trackList-rowSectionEnd');
  if (legacyEnd) return legacyEnd;
  const roleSelector = isHeader ? '[role="columnheader"]' : '[role="gridcell"]';
  const nativeCells = row.querySelectorAll<HTMLElement>(`${roleSelector}:not(.crateSeparateCol)`);
  if (nativeCells.length > 0) return nativeCells[nativeCells.length - 1];
  return row.lastElementChild as HTMLElement | null;
}

function queryHeaderRows(scope: Element | null = null): HTMLElement[] {
  const root =
    scope ?? (typeof document !== 'undefined' ? (document.querySelector?.('main') ?? null) : null);
  if (!root) return [];
  const results: HTMLElement[] = [];
  for (const row of root.querySelectorAll<HTMLElement>(HEADER_CANDIDATE_SELECTOR)) {
    if (isOutsideTracklist(row)) continue;
    if (
      row.classList.contains('main-trackList-trackListHeaderRow') ||
      row.querySelector('[role="columnheader"]') !== null
    ) {
      results.push(row);
    }
  }
  return results;
}

function queryTrackRows(scope: Element | null = null): HTMLElement[] {
  const root =
    scope ?? (typeof document !== 'undefined' ? (document.querySelector?.('main') ?? null) : null);
  if (!root) return [];
  const results: HTMLElement[] = [];
  for (const row of root.querySelectorAll<HTMLElement>(ROW_CANDIDATE_SELECTOR)) {
    if (isOutsideTracklist(row)) continue;
    if (
      row.classList.contains('main-trackList-trackListHeaderRow') ||
      row.querySelector('[role="columnheader"]') !== null
    ) {
      continue;
    }
    if (
      row.dataset.testid === 'tracklist-row' ||
      row.classList.contains('main-trackList-trackListRow') ||
      row.querySelector('[role="gridcell"]') !== null
    ) {
      results.push(row);
    }
  }
  return results;
}

function tokenizeBalanced(input: string, delimiter: (ch: string) => boolean): string[] {
  const parts: string[] = [];
  let nesting = 0;
  let buffer = '';
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '(' || ch === '[') nesting += 1;
    else if (ch === ')' || ch === ']') nesting -= 1;

    if (nesting === 0 && delimiter(ch)) {
      const trimmed = buffer.trim();
      if (trimmed) parts.push(trimmed);
      buffer = '';
    } else {
      buffer += ch;
    }
  }
  const tail = buffer.trim();
  if (tail) parts.push(tail);
  return parts;
}

function scoreSelector(selector: string): number {
  const idCount = (selector.match(/#[\w-]+/g) ?? []).length;
  const attrClassCount = (selector.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+(?:\([^)]*\))?/g) ?? [])
    .length;
  const stripped = selector.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::?[\w-]+(?:\([^)]*\))?/g, ' ');
  const tagCount = (stripped.match(/(^|[\s>+~])[a-z][\w-]*/gi) ?? []).length;
  return idCount * 10000 + attrClassCount * 100 + tagCount;
}

function lookupRuleTemplate(grid: HTMLElement): string | null {
  let matchedTemplate: string | null = null;
  let bestScore = -1;

  const inspectRules = (ruleList: CSSRuleList) => {
    for (let i = 0; i < ruleList.length; i += 1) {
      const rule = ruleList[i] as any;
      if (rule.type === 1) {
        const value = rule.style?.getPropertyValue('grid-template-columns');
        if (!value) continue;
        for (const singleSelector of tokenizeBalanced(rule.selectorText, (c) => c === ',')) {
          let matches = false;
          try {
            matches = grid.matches(singleSelector);
          } catch {
            matches = false;
          }
          if (!matches) continue;
          const rank = scoreSelector(singleSelector);
          if (rank >= bestScore) {
            bestScore = rank;
            matchedTemplate = value;
          }
        }
      } else if (rule.cssRules) {
        if (rule.media && !window.matchMedia(rule.media.mediaText).matches) continue;
        inspectRules(rule.cssRules);
      }
    }
  };

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      inspectRules(sheet.cssRules);
    } catch {
      // Skip cross-origin sheets.
    }
  }
  return matchedTemplate;
}

function unwrapCssVar(expr: string | null, element: HTMLElement): string | null {
  let current = expr;
  for (let step = 0; current && step < 4; step += 1) {
    const match = current.trim().match(/^var\(\s*(--[\w-]+)\s*(?:,([\s\S]*))?\)$/);
    if (!match) break;
    const resolved = getComputedStyle(element).getPropertyValue(match[1]).trim();
    current = resolved || (match[2] ? match[2].trim() : null);
  }
  return current;
}

function buildAdjustedCssTemplate(
  baseSpec: string,
  endMinWidth: number,
  extraWidth: number,
): string | null {
  const tracks = tokenizeBalanced(baseSpec, (c) => /\s/.test(c));
  let trailingTrack = tracks.length - 1;
  while (trailingTrack >= 0 && tracks[trailingTrack].startsWith('[')) trailingTrack -= 1;
  if (trailingTrack < 0) return null;

  let insertBefore = trailingTrack;
  while (insertBefore > 0 && tracks[insertBefore - 1].startsWith('[')) insertBefore -= 1;

  if (endMinWidth > 0) {
    const rawLast = tracks[trailingTrack];
    if (rawLast.startsWith('minmax(') && rawLast.endsWith(')')) {
      const bounds = tokenizeBalanced(rawLast.slice(7, -1), (c) => c === ',');
      if (bounds.length !== 2) return null;
      tracks[trailingTrack] = `minmax(max(${bounds[0]},${endMinWidth}px),${bounds[1]})`;
    } else {
      tracks[trailingTrack] = `minmax(${endMinWidth}px,${rawLast})`;
    }
  }

  if (extraWidth > 0) {
    tracks.splice(insertBefore, 0, '[diaton]', `${extraWidth}px`);
  }

  return tracks.join(' ');
}

function buildFallbackPixelTemplate(
  computed: string,
  endMinWidth: number,
  extraWidth: number,
): string | null {
  const parts = computed.trim().split(/\s+/);
  const pixelIndices: number[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    if (/^[\d.]+px$/.test(parts[i])) pixelIndices.push(i);
  }
  if (pixelIndices.length < 3) return null;

  const endIdx = pixelIndices[pixelIndices.length - 1];
  const currentEnd = parseFloat(parts[endIdx]);
  const endGrowth = Math.max(0, endMinWidth - currentEnd);
  const neededSpace = endGrowth + extraWidth;
  if (neededSpace <= 0.5) return null;

  // Borrow space from the widest interior columns without shrinking any column below MIN_FLEX_COLUMN_PX.
  const donorIndices = pixelIndices
    .slice(1, -1)
    .sort((a, b) => parseFloat(parts[b]) - parseFloat(parts[a]));

  let reclaimed = 0;
  for (const idx of donorIndices) {
    const width = parseFloat(parts[idx]);
    const available = Math.max(0, width - MIN_FLEX_COLUMN_PX);
    const take = Math.min(neededSpace - reclaimed, available);
    if (take > 0) {
      parts[idx] = `${width - take}px`;
      reclaimed += take;
    }
    if (neededSpace - reclaimed <= 0.5) break;
  }
  if (reclaimed <= 0) return null;

  if (extraWidth > 0) {
    const remainingForEnd = Math.max(0, reclaimed - extraWidth);
    parts[endIdx] = `${currentEnd + remainingForEnd}px`;
    parts.splice(endIdx, 0, `${extraWidth}px`);
  } else {
    parts[endIdx] = `${currentEnd + reclaimed}px`;
  }

  return parts.join(' ');
}

function measureTrailingTrackWidth(grid: HTMLElement): number {
  const pxTokens = getComputedStyle(grid)
    .gridTemplateColumns.trim()
    .split(/\s+/)
    .filter((token) => /^[\d.]+px$/.test(token));
  return pxTokens.length > 0 ? parseFloat(pxTokens[pxTokens.length - 1]) : 0;
}

function restoreInlineColumns(grid: HTMLElement, record?: GridRecord) {
  const original = record?.originalInline ?? '';
  if (original) grid.style.setProperty('grid-template-columns', original);
  else grid.style.removeProperty('grid-template-columns');
}

function resetGrid(grid: HTMLElement) {
  const record = layoutRecords.get(grid);
  restoreInlineColumns(grid, record);
  layoutRecords.delete(grid);
  grid.removeAttribute(LAYOUT_STAMP_ATTR);
}

function cacheKeyForGrid(grid: HTMLElement): string {
  const injectedCount = grid.querySelectorAll('.crateSeparateCol').length;
  const nativeChildren = Math.max(0, grid.childElementCount - injectedCount);
  return `${grid.className}|${grid.getAttribute('aria-colcount') ?? ''}|${nativeChildren}`;
}

function applyBatchLayout(grids: HTMLElement[], endMinWidth: number, extraWidth: number) {
  const queue: PendingGrid[] = [];

  // 1. Read pass: collect grids whose geometry or signature changed.
  for (const node of grids) {
    let record = layoutRecords.get(node);
    const inlineNow = node.style.getPropertyValue('grid-template-columns');
    if (!record) {
      record = {
        node,
        originalInline: inlineNow,
        appliedTemplate: '',
        signature: '',
        strategy: '',
      };
      layoutRecords.set(node, record);
    } else if (inlineNow && inlineNow !== record.appliedTemplate) {
      record.originalInline = inlineNow;
    }

    const sig = `${endMinWidth}|${extraWidth}|${record.strategy === 'px' ? Math.round(node.clientWidth) : ''}`;
    if (!forceRelayout && record.signature === sig && inlineNow === record.appliedTemplate) {
      continue;
    }
    queue.push({ node, record, candidateTemplate: null, computedColumns: '', strategy: '' });
  }

  if (queue.length === 0) return;

  // 2. Write pass: restore baseline inline grid templates together.
  for (const item of queue) restoreInlineColumns(item.node, item.record);

  // 3. Read pass: compute adjusted CSS specs or fallback pixel columns, deduplicating per grid key.
  const batchTemplateMemo = new Map<string, string | null>();
  for (const item of queue) {
    let rawSpec: string | null = item.record.originalInline || null;
    const key = rawSpec ? `inline:${rawSpec}` : cacheKeyForGrid(item.node);
    if (batchTemplateMemo.has(key)) {
      item.candidateTemplate = batchTemplateMemo.get(key) ?? null;
    } else {
      if (!rawSpec) {
        if (!stylesheetTemplateCache.has(key)) {
          stylesheetTemplateCache.set(key, lookupRuleTemplate(item.node));
        }
        rawSpec = stylesheetTemplateCache.get(key) ?? null;
      }
      const resolved = unwrapCssVar(rawSpec, item.node);
      item.candidateTemplate =
        resolved && !/^\s*var\(/.test(resolved)
          ? buildAdjustedCssTemplate(resolved, endMinWidth, extraWidth)
          : null;
      batchTemplateMemo.set(key, item.candidateTemplate);
    }

    if (!item.candidateTemplate) {
      item.computedColumns = getComputedStyle(item.node).gridTemplateColumns;
    }
  }

  // 4. Write pass: apply CSS-spec templates.
  const verifyList: PendingGrid[] = [];
  for (const item of queue) {
    if (item.candidateTemplate) {
      item.node.style.setProperty('grid-template-columns', item.candidateTemplate, 'important');
      if (endMinWidth <= 0) {
        // Separate-column mode never widens Spotify's trailing cell, so no trailing-width reflow check is needed.
        item.strategy = 'css';
      } else {
        verifyList.push(item);
      }
    }
  }

  // 5. Read pass (docked mode only): check whether trailing column met endMinWidth.
  const rejected: PendingGrid[] = [];
  if (verifyList.length > 0) {
    const verifiedByTemplate = new Map<string, boolean>();
    for (const item of verifyList) {
      const tpl = item.candidateTemplate!;
      let ok = verifiedByTemplate.get(tpl);
      if (ok === undefined) {
        ok = measureTrailingTrackWidth(item.node) >= endMinWidth - 1;
        verifiedByTemplate.set(tpl, ok);
      }
      if (ok) {
        item.strategy = 'css';
      } else {
        rejected.push(item);
      }
    }
  }

  // 6. Write + Read pass: reset rejected specs and capture natural pixel tracks.
  if (rejected.length > 0) {
    for (const item of rejected) restoreInlineColumns(item.node, item.record);
    for (const item of rejected) {
      item.computedColumns = getComputedStyle(item.node).gridTemplateColumns;
    }
  }

  // 7. Write pass: apply pixel-redistribution fallback where CSS spec was unavailable or too tight.
  for (const item of queue) {
    if (item.strategy) continue;
    const pxSpec = buildFallbackPixelTemplate(item.computedColumns, endMinWidth, extraWidth);
    if (pxSpec) {
      item.node.style.setProperty('grid-template-columns', pxSpec, 'important');
      item.strategy = 'px';
    }
  }

  // 8. Stamp final state.
  for (const item of queue) {
    const { node, record, strategy } = item;
    record.strategy = strategy;
    record.appliedTemplate = node.style.getPropertyValue('grid-template-columns');
    record.signature = `${endMinWidth}|${extraWidth}|${strategy === 'px' ? Math.round(node.clientWidth) : ''}`;
    node.setAttribute(LAYOUT_STAMP_ATTR, strategy || 'none');
  }
}

function hasDiatonCell(container: Element): boolean {
  return container.querySelector('.crateCell, .crateHeaderCol') !== null;
}

function stampGridWithCache(grid: HTMLElement, cached: CachedTemplate) {
  if (!cached.appliedTemplate) return;
  const inlineNow = grid.style.getPropertyValue('grid-template-columns');
  let record = layoutRecords.get(grid);
  if (!record) {
    record = {
      node: grid,
      originalInline: inlineNow !== cached.appliedTemplate ? inlineNow : '',
      appliedTemplate: cached.appliedTemplate,
      signature: cached.signature,
      strategy: cached.strategy,
    };
    layoutRecords.set(grid, record);
  } else {
    if (inlineNow && inlineNow !== record.appliedTemplate && inlineNow !== cached.appliedTemplate) {
      record.originalInline = inlineNow;
    }
    record.appliedTemplate = cached.appliedTemplate;
    record.signature = cached.signature;
    record.strategy = cached.strategy;
  }

  if (inlineNow !== cached.appliedTemplate) {
    grid.style.setProperty('grid-template-columns', cached.appliedTemplate, 'important');
  }
  const stamp = cached.strategy || 'none';
  if (grid.getAttribute(LAYOUT_STAMP_ATTR) !== stamp) {
    grid.setAttribute(LAYOUT_STAMP_ATTR, stamp);
  }
}

function cachedTemplateFromRecord(record?: GridRecord): CachedTemplate | null {
  if (!record?.appliedTemplate) return null;
  return {
    appliedTemplate: record.appliedTemplate,
    strategy: record.strategy,
    signature: record.signature,
  };
}

function syncRowGrid(row: Element, isHeader: boolean) {
  if (typeof document === 'undefined' || !row || !hasDiatonCell(row)) return;
  ensureLayoutStyles();
  const endCell = findTrailingCell(row, isHeader);
  const grid = endCell?.parentElement as HTMLElement | null;
  if (!grid) return;

  const host = row.closest(TRACKLIST_CONTAINER_SELECTOR) ?? document.body;
  const cached = groupLayouts.get(host);
  const template = cached ? (isHeader ? cached.header : cached.row) : null;
  if (template?.appliedTemplate) {
    stampGridWithCache(grid, template);
    return;
  }

  if (!fittingNow && typeof getComputedStyle === 'function') {
    try {
      if (getComputedStyle(grid).display === 'grid') {
        fitGridsNow();
        return;
      }
    } catch {
      // Fall through to scheduled fit.
    }
  }
  scheduleFit();
}

function fitGridsNow() {
  if (typeof document === 'undefined' || fittingNow) return;
  fittingNow = true;
  try {
    ensureLayoutStyles();

    const groups = new Map<Element, TracklistGroup>();
    const staleGrids = new Set<HTMLElement>();

    const getOrCreateGroup = (row: HTMLElement): TracklistGroup => {
      const host = row.closest(TRACKLIST_CONTAINER_SELECTOR) ?? document.body;
      let group = groups.get(host);
      if (!group) {
        group = {
          headerGrids: [],
          rowGrids: [],
          headerEndCell: null,
          widestRowEndCell: null,
          widestRowRank: -1,
          columnCells: [],
        };
        groups.set(host, group);
      }
      return group;
    };

    const inspect = (row: HTMLElement, isHeader: boolean) => {
      const endCell = findTrailingCell(row, isHeader);
      const grid = endCell?.parentElement as HTMLElement | null;
      if (!grid) return;

      if (!hasDiatonCell(row)) {
        if (grid.hasAttribute(LAYOUT_STAMP_ATTR)) staleGrids.add(grid);
        return;
      }

      if (getComputedStyle(grid).display !== 'grid') return;
      const group = getOrCreateGroup(row);
      if (isHeader) group.headerGrids.push(grid);
      else group.rowGrids.push(grid);

      if (group.columnCells.length < 10) {
        const colEl = row.querySelector<HTMLElement>('.crateSeparateCol');
        if (colEl) group.columnCells.push(colEl);
      }

      if (isHeader) {
        if (!group.headerEndCell) group.headerEndCell = endCell;
        return;
      }

      const rank = (endCell.textContent?.length ?? 0) + endCell.childElementCount * 10;
      if (rank > group.widestRowRank) {
        group.widestRowRank = rank;
        group.widestRowEndCell = endCell;
      }
    };

    for (const header of queryHeaderRows()) inspect(header, true);
    for (const row of queryTrackRows()) inspect(row, false);

    const main = document.querySelector('main');
    if (main) {
      for (const stamped of main.querySelectorAll<HTMLElement>(`[${LAYOUT_STAMP_ATTR}]`)) {
        if (!hasDiatonCell(stamped)) staleGrids.add(stamped);
      }
    }

    for (const grid of staleGrids) resetGrid(grid);

    for (const [host, group] of groups.entries()) {
      if (forceRelayout) groupLayouts.delete(host);
      const prev = groupLayouts.get(host);
      const nativeVar =
        (host as HTMLElement).style?.getPropertyValue?.('--grid-template-columns')?.trim() || '';

      let extraWidth = 0;
      if (group.columnCells.length > 0) {
        for (const sample of group.columnCells) {
          const explicit = parseFloat(sample.style?.width || '');
          const w =
            Number.isFinite(explicit) && explicit > 0
              ? Math.ceil(explicit)
              : Math.ceil(sample.getBoundingClientRect().width);
          extraWidth = Math.max(extraWidth, w);
        }
        if (extraWidth <= 0) extraWidth = DEFAULT_COLUMN_PX;
      }

      // Only docked mode (extraWidth === 0) places Diaton inside Spotify's trailing cell.
      // Skipping endMinWidth in separate-column mode eliminates mid-scroll horizontal shifts
      // whenever a row with a wider duration cell scrolls into view.
      let endMinWidth = 0;
      if (extraWidth === 0) {
        let measuredEndMinWidth = 0;
        if (group.headerEndCell) {
          measuredEndMinWidth = Math.max(
            measuredEndMinWidth,
            Math.ceil(group.headerEndCell.getBoundingClientRect().width),
          );
        }
        if (group.widestRowEndCell) {
          measuredEndMinWidth = Math.max(
            measuredEndMinWidth,
            Math.ceil(group.widestRowEndCell.getBoundingClientRect().width),
          );
        }
        endMinWidth =
          !forceRelayout && prev
            ? Math.max(prev.endMinWidth, measuredEndMinWidth)
            : measuredEndMinWidth;
      }

      const firstGrid = group.rowGrids[0] ?? group.headerGrids[0];
      const firstGridWidth = Math.round(firstGrid?.clientWidth ?? 0);
      const headerReady = group.headerGrids.length === 0 || Boolean(prev?.header?.appliedTemplate);
      const rowsReady = group.rowGrids.length === 0 || Boolean(prev?.row?.appliedTemplate);
      const usesPxStrategy = prev?.header?.strategy === 'px' || prev?.row?.strategy === 'px';

      if (
        !forceRelayout &&
        prev &&
        headerReady &&
        rowsReady &&
        prev.nativeVar === nativeVar &&
        prev.endMinWidth === endMinWidth &&
        prev.extraWidth === extraWidth &&
        (!usesPxStrategy || Math.abs(prev.clientWidth - firstGridWidth) <= 1)
      ) {
        if (prev.header) {
          for (const grid of group.headerGrids) stampGridWithCache(grid, prev.header);
        }
        if (prev.row) {
          for (const grid of group.rowGrids) stampGridWithCache(grid, prev.row);
        }
        continue;
      }

      const allGrids = [...group.headerGrids, ...group.rowGrids];
      applyBatchLayout(allGrids, endMinWidth, extraWidth);

      const nextHeader =
        group.headerGrids.length > 0
          ? cachedTemplateFromRecord(layoutRecords.get(group.headerGrids[0]))
          : (prev?.header ?? null);
      const nextRow =
        group.rowGrids.length > 0
          ? cachedTemplateFromRecord(layoutRecords.get(group.rowGrids[0]))
          : (prev?.row ?? null);

      if (nextHeader || nextRow) {
        groupLayouts.set(host, {
          nativeVar,
          header: nextHeader,
          row: nextRow,
          endMinWidth,
          extraWidth,
          clientWidth: firstGridWidth,
        });
      }
    }
  } finally {
    fittingNow = false;
  }
}

function ensureObservers() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const main = document.querySelector('main');
  if (!main) return;

  if (!resizeWatcher && typeof ResizeObserver === 'function') {
    resizeWatcher = new ResizeObserver(() => {
      const nextWidth = Math.round((observedMainEl as HTMLElement | null)?.clientWidth ?? 0);
      if (lastMainWidth >= 0 && Math.abs(nextWidth - lastMainWidth) <= 1) return;
      lastMainWidth = nextWidth;
      stylesheetTemplateCache.clear();
      groupLayouts = new WeakMap();
      scheduleFit(true);
    });
  }

  if (resizeWatcher && observedMainEl !== main) {
    resizeWatcher.disconnect();
    lastMainWidth = Math.round((main as HTMLElement).clientWidth ?? 0);
    resizeWatcher.observe(main);
    observedMainEl = main;
  }

  if (!styleWatcher && typeof MutationObserver === 'function') {
    styleWatcher = new MutationObserver((mutations) => {
      if (styleMutationFrame || fittingNow) return;
      const drifted = mutations.some((m) => {
        const target = m.target as HTMLElement | null;
        if (!target?.style) return false;
        const record = layoutRecords.get(target);
        if (record) {
          return target.style.getPropertyValue('grid-template-columns') !== record.appliedTemplate;
        }
        const cachedGroup = groupLayouts.get(target);
        if (cachedGroup) {
          const currentVar = target.style.getPropertyValue('--grid-template-columns').trim();
          return currentVar !== cachedGroup.nativeVar;
        }
        return false;
      });
      if (!drifted) return;
      styleMutationFrame = requestAnimationFrame(() => {
        styleMutationFrame = 0;
        stylesheetTemplateCache.clear();
        groupLayouts = new WeakMap();
        forceRelayout = true;
        try {
          fitGridsNow();
        } finally {
          forceRelayout = false;
        }
      });
    });
  }

  if (styleWatcher) {
    // Prune disconnected containers so long sessions never accumulate dead observations.
    let disconnected = 0;
    for (const node of watchedStyleNodes) {
      if (!node.isConnected) disconnected += 1;
    }
    if (disconnected > 0) {
      styleWatcher.disconnect();
      for (const node of Array.from(watchedStyleNodes)) {
        if (!node.isConnected) {
          watchedStyleNodes.delete(node);
        } else {
          styleWatcher.observe(node, { attributes: true, attributeFilter: ['style'] });
        }
      }
    }

    // Observe only tracklist containers and header grids (subtree: false) so Spotify's virtualizer
    // updating `transform: translateY(...)` on every scroll frame never wakes the observer.
    for (const root of main.querySelectorAll(TRACKLIST_CONTAINER_SELECTOR)) {
      if (!watchedStyleNodes.has(root)) {
        styleWatcher.observe(root, { attributes: true, attributeFilter: ['style'] });
        watchedStyleNodes.add(root);
      }
    }
    for (const header of queryHeaderRows(main)) {
      const endCell = findTrailingCell(header, true);
      const headerGrid = endCell?.parentElement;
      if (headerGrid && !watchedStyleNodes.has(headerGrid)) {
        styleWatcher.observe(headerGrid, { attributes: true, attributeFilter: ['style'] });
        watchedStyleNodes.add(headerGrid);
      }
    }
  }
}

function scheduleFit(force = false) {
  if (typeof requestAnimationFrame !== 'function') return;
  if (force) {
    forceRelayout = true;
    groupLayouts = new WeakMap();
  }
  ensureObservers();
  if (pendingFrame) cancelAnimationFrame(pendingFrame);
  pendingFrame = requestAnimationFrame(() => {
    pendingFrame = 0;
    try {
      fitGridsNow();
    } catch (err) {
      console.error('Diaton: tracklist grid layout error:', err);
    } finally {
      forceRelayout = false;
    }
  });
}

function cleanup() {
  resizeWatcher?.disconnect();
  styleWatcher?.disconnect();
  watchedStyleNodes.clear();
  if (pendingFrame && typeof cancelAnimationFrame === 'function')
    cancelAnimationFrame(pendingFrame);
  if (styleMutationFrame && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(styleMutationFrame);
  }
  pendingFrame = 0;
  styleMutationFrame = 0;
  observedMainEl = null;
  lastMainWidth = -1;
  groupLayouts = new WeakMap();
}

export const GridCoordinator = {
  isInsideSearchBarDropdown: isOutsideTracklist,
  getRowInsertionPoint: findTrailingCell,
  getHeaderRows: queryHeaderRows,
  getTrackRows: queryTrackRows,
  getAllHeaderRows: () => queryHeaderRows(),
  getAllTrackRows: () => queryTrackRows(),
  syncRowGrid,
  fitGridsNow,
  scheduleFit,
  bindObservers: ensureObservers,
  clearGroupCache: () => {
    groupLayouts = new WeakMap();
  },
  clearSpecCache: () => {
    stylesheetTemplateCache.clear();
    groupLayouts = new WeakMap();
  },
  cleanup,
};
