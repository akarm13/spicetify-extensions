import { CONFIG } from '../config.ts';
import { camelotFromKey, describeCamelot, tempoReadings } from '../music/theory.ts';
import { getTrackSourceComparison } from '../spotify/metadata.ts';
import { setFilter } from '../tracklist/filter.ts';
import { el } from '../utils/dom.ts';
import { compactKeyLabel, keyChip } from './chip.ts';

/**
 * Hover/focus popover for the key chip: written key, the seven scale notes, relative key,
 * clickable Camelot neighbours, Copy notes / Filter / Build set actions, and the honest Spotify
 * accuracy note (plus a lazy disagreement check against AUDIO_ATTRIBUTES_V2).
 *
 * Mounted on `document.body` so virtualized row clipping cannot cut it off, with managed Tab
 * hand-off so keyboard users reach every control inside the dialog.
 */

const POPOVER_ID = 'crate-popover';
const CLOSE_DELAY_MS = 160;
const FOCUSABLE_SELECTOR = 'button:not([disabled]), [tabindex]:not([tabindex="-1"])';

let popover = null;
let activeChip = null;
let closeTimer = null;
let scrollRaf = 0;
let compareController = null;
let listenerController = null;

function focusablesInPopover() {
  if (!popover || popover.hidden) return [];
  return Array.from(popover.querySelectorAll(FOCUSABLE_SELECTOR)) as HTMLElement[];
}

function build() {
  popover = el('div', 'crate-popover');
  popover.id = POPOVER_ID;
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', 'Key details');
  popover.tabIndex = -1;
  popover.hidden = true;
  document.body.appendChild(popover);
  return popover;
}

function sourceNoteText(source) {
  if (source === 'audio-attributes-v2' || source === 'attributes') {
    return 'Key from Spotify mixing attributes — about one track in six is misidentified.';
  }
  return 'Key estimated from Spotify — about one track in six is misidentified.';
}

function createFilterChip(code, tempo) {
  const label = compactKeyLabel(code);
  const chip = keyChip(code, {
    small: true,
    ariaLabel: `Filter tracks mixing with ${label}`,
  });
  chip.setAttribute('role', 'button');
  chip.tabIndex = 0;
  chip.title = `Filter by ${label}`;

  const activate = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setFilter(code, { tempo });
    close();
  };

  chip.addEventListener('click', activate);
  chip.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') activate(event);
  });
  return chip;
}

function render(info, meta) {
  popover.textContent = '';

  const head = el('div', 'crate-popover__head');
  head.append(keyChip(info.code), el('span', 'crate-popover__title', `${info.tonic} ${info.mode}`));
  popover.appendChild(head);

  popover.appendChild(el('div', 'crate-popover__notes', info.notes.join(' · ')));

  const relative = describeCamelot(info.relative);
  const tempo = tempoReadings(meta.tempo);
  const validTempo = tempo.bpm ?? null;
  const tempoText = tempo.bpm
    ? `${tempo.bpm} BPM${tempo.alternate ? ` · ${tempo.alternate.bpm} ${tempo.alternate.label}` : ''}`
    : null;

  const textRows = [
    tempoText && ['Tempo', tempoText],
    [
      'Relative',
      CONFIG.camelot
        ? `${relative?.name ?? info.relative} (${info.relative})`
        : (relative?.name ?? compactKeyLabel(info.relative)),
    ],
  ].filter(Boolean);

  for (const [label, value] of textRows) {
    const row = el('div', 'crate-popover__row');
    row.append(
      el('span', 'crate-popover__label', label),
      el('span', 'crate-popover__value', value),
    );
    popover.appendChild(row);
  }

  // Clickable Camelot neighbours that pivot the tracklist filter immediately.
  const mixRow = el('div', 'crate-popover__row');
  mixRow.appendChild(el('span', 'crate-popover__label', 'Mix with'));
  const mixChips = el('div', 'crate-popover__chips');
  for (const code of info.compatible) {
    mixChips.appendChild(createFilterChip(code, validTempo));
  }
  mixRow.appendChild(mixChips);
  popover.appendChild(mixRow);

  const energyRow = el('div', 'crate-popover__row');
  energyRow.appendChild(el('span', 'crate-popover__label', 'Energy boost'));
  const energyChips = el('div', 'crate-popover__chips');
  energyChips.appendChild(createFilterChip(info.energy, validTempo));
  energyRow.appendChild(energyChips);
  popover.appendChild(energyRow);

  // Quiet action bar: Copy notes, Filter, and (when track URI is known) Build set.
  const actions = el('div', 'crate-popover__actions');

  const copy = el('button', 'crate-btn', 'Copy notes');
  copy.type = 'button';
  copy.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(info.notes.join(' '));
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Copy failed';
    }
    clearTimeout(closeTimer);
    closeTimer = setTimeout(close, 900);
  });
  actions.appendChild(copy);

  const filterBtn = el('button', 'crate-btn', 'Filter');
  filterBtn.type = 'button';
  filterBtn.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    setFilter(info.code, { tempo: validTempo });
    close();
  });
  actions.appendChild(filterBtn);

  if (meta.uri) {
    const buildBtn = el('button', 'crate-btn', 'Build set');
    buildBtn.type = 'button';
    buildBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      close();
      document.dispatchEvent(
        new CustomEvent('crate-open-setbuilder', { detail: { uri: meta.uri } }),
      );
    });
    actions.appendChild(buildBtn);
  }

  popover.appendChild(actions);

  // Honesty note (DESIGN.md): state source and error rate quietly at the point of detail.
  popover.appendChild(el('div', 'crate-popover__note', sourceNoteText(meta.source)));

  // Lazy single-track disagreement check when the cached key came from `audio-features`.
  if (
    meta.uri &&
    meta.uri.startsWith('spotify:track:') &&
    (meta.source === 'audio-features' || meta.source === 'features')
  ) {
    const trackId = meta.uri.split(':')[2];
    if (trackId) {
      compareController = new AbortController();
      const { signal } = compareController;
      const targetChip = activeChip;
      getTrackSourceComparison(trackId, { signal })
        .then((result) => {
          if (signal.aborted || !popover || popover.hidden || activeChip !== targetChip) return;
          if (!result || result.keyMatches !== false || !result.attributes) return;
          const attrCode = camelotFromKey(result.attributes.key, result.attributes.mode);
          if (!attrCode) return;
          const attrBpm = tempoReadings(result.attributes.tempo).bpm;
          const tempoNote =
            result.tempoDiff != null && result.tempoDiff >= 2 && attrBpm ? ` · ${attrBpm} BPM` : '';
          popover.appendChild(
            el(
              'div',
              'crate-popover__disagree',
              `Spotify mixing view reads ${attrCode}${tempoNote}`,
            ),
          );
          position();
        })
        .catch(() => {
          // Silent on abort or network failure; the primary estimate is already displayed.
        });
    }
  }
}

function position() {
  if (!activeChip || !activeChip.isConnected) {
    close();
    return;
  }
  const anchor = activeChip.getBoundingClientRect();
  if (
    anchor.width === 0 ||
    anchor.height === 0 ||
    anchor.bottom < 0 ||
    anchor.top > window.innerHeight
  ) {
    close();
    return;
  }
  const box = popover.getBoundingClientRect();

  let top = anchor.bottom + 6;
  if (top + box.height > window.innerHeight - 8) {
    top = Math.max(8, anchor.top - box.height - 6);
  }
  const left = Math.min(
    Math.max(8, anchor.left - 4),
    Math.max(8, window.innerWidth - box.width - 8),
  );

  popover.style.top = `${Math.round(top)}px`;
  popover.style.left = `${Math.round(left)}px`;
}

function schedulePosition() {
  if (!activeChip || scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    if (activeChip) position();
  });
}

function open(chip) {
  const info = describeCamelot(chip.dataset.camelot);
  if (!info) return;

  clearTimeout(closeTimer);
  if (compareController) {
    compareController.abort();
    compareController = null;
  }

  if (!popover) build();
  if (activeChip && activeChip !== chip) {
    activeChip.removeAttribute('aria-controls');
    activeChip.removeAttribute('aria-expanded');
  }
  activeChip = chip;
  render(info, {
    tempo: Number(chip.dataset.crateTempo),
    source: chip.dataset.crateSource || 'audio-features',
    uri: chip.dataset.crateUri || '',
  });
  popover.hidden = false;
  position();
  chip.setAttribute('aria-controls', POPOVER_ID);
  chip.setAttribute('aria-expanded', 'true');
}

function close({ restoreFocus = false }: any = {}) {
  clearTimeout(closeTimer);
  if (scrollRaf) {
    cancelAnimationFrame(scrollRaf);
    scrollRaf = 0;
  }
  if (compareController) {
    compareController.abort();
    compareController = null;
  }
  if (!popover) return;
  const prevChip = activeChip;
  const focusWasInside = popover.contains(document.activeElement);
  if (prevChip) {
    prevChip.removeAttribute('aria-controls');
    prevChip.removeAttribute('aria-expanded');
  }
  activeChip = null;
  popover.hidden = true;
  if (restoreFocus && focusWasInside && prevChip?.isConnected) {
    prevChip.focus();
  }
}

function scheduleClose() {
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => close(), CLOSE_DELAY_MS);
}

function keepOpen() {
  clearTimeout(closeTimer);
}

function chipFromEvent(event) {
  const target = event.target;
  if (!(target instanceof Element)) return null;
  return target.closest('[data-camelot]');
}

export function initKeyPopover() {
  if (listenerController) return disposeKeyPopover;
  listenerController = new AbortController();
  const { signal } = listenerController;

  document.addEventListener(
    'mouseover',
    (event) => {
      if (!CONFIG.keyPopover) return;
      const chip = chipFromEvent(event);
      if (chip) {
        keepOpen();
        if (chip !== activeChip) open(chip);
        return;
      }
      if (popover && event.target instanceof Node && popover.contains(event.target)) {
        keepOpen();
        return;
      }
      if (activeChip) scheduleClose();
    },
    { signal },
  );

  document.addEventListener(
    'mouseout',
    (event) => {
      if (!activeChip) return;
      const next = event.relatedTarget;
      const leavingChip = chipFromEvent(event) === activeChip;
      const leavingPopover =
        popover && event.target instanceof Node && popover.contains(event.target);

      if (!leavingChip && !leavingPopover) return;

      const enteringPopover = next instanceof Node && popover && popover.contains(next);
      const enteringChip =
        next instanceof Node && (next === activeChip || activeChip.contains(next));
      if (enteringPopover || enteringChip) keepOpen();
      else scheduleClose();
    },
    { signal },
  );

  document.addEventListener(
    'focusin',
    (event) => {
      if (!CONFIG.keyPopover) return;
      if (popover && event.target instanceof Node && popover.contains(event.target)) {
        keepOpen();
        return;
      }
      const chip = chipFromEvent(event);
      if (chip) open(chip);
    },
    { signal },
  );

  document.addEventListener(
    'focusout',
    (event) => {
      if (!activeChip) return;
      const fromChip = event.target === activeChip;
      const fromPopover = popover && event.target instanceof Node && popover.contains(event.target);
      if (!fromChip && !fromPopover) return;

      const next = event.relatedTarget;
      const staysInChip =
        next instanceof Node && (next === activeChip || activeChip.contains(next));
      const staysInPopover = next instanceof Node && popover && popover.contains(next);
      if (!staysInChip && !staysInPopover) close();
    },
    { signal },
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (!activeChip || !popover || popover.hidden) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        close({ restoreFocus: true });
        return;
      }

      if (event.key === 'Tab') {
        const items = focusablesInPopover();
        if (items.length === 0) return;

        // Tab from the anchored chip jumps directly into the popover controls.
        if (event.target === activeChip && !event.shiftKey) {
          event.preventDefault();
          items[0].focus();
          return;
        }

        // Shift+Tab from the first control returns to the anchored chip.
        if (event.target === items[0] && event.shiftKey) {
          event.preventDefault();
          activeChip.focus();
          return;
        }

        // Tab past the last control closes the popover cleanly and returns to the chip.
        if (event.target === items[items.length - 1] && !event.shiftKey) {
          event.preventDefault();
          close({ restoreFocus: true });
        }
      }
    },
    { capture: true, signal },
  );

  // Capturing scroll covers Spotify's inner scroll containers, throttled via rAF.
  window.addEventListener('scroll', schedulePosition, { capture: true, signal });
  window.addEventListener('resize', schedulePosition, { signal });
  window.addEventListener('blur', () => close(), { signal });

  return disposeKeyPopover;
}

export function disposeKeyPopover() {
  close();
  if (listenerController) {
    listenerController.abort();
    listenerController = null;
  }
  popover?.remove();
  popover = null;
}
