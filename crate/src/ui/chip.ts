import { chipStyle } from './tokens.ts';
import { CONFIG } from '../config.ts';
import { el } from '../utils/dom.ts';
import { classifyKeyReadings, keyFromCamelot, keyName, normalizeCamelot } from '../music/theory.ts';

/**
 * The key badge: a solid block of the Camelot wheel colour with the code knocked out of it.
 *
 * The fill is the colour DJ software already uses for that key, so the badge agrees with the wheel
 * in someone's head. The fills are pastel, so the label resolves to dark ink automatically.
 */
export function createChip(code, label: any = code, options: any = {}) {
  const style = chipStyle(code);
  const variant = CONFIG.chipStyle || 'filled';
  const classes = [
    'crate-chip',
    `crate-chip--${variant}`,
    style ? '' : 'crate-chip--muted',
    options.small ? 'crate-chip--sm' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const chip = el('span', classes, label);

  // The two analyses disagree about this key. Said in text, not colour, so it reads the same in
  // every badge style and theme, and adds nothing to the badge's width but the mark itself. The
  // caller's aria-label says it in words, so the glyph is hidden from a screen reader.
  if (options.uncertain) {
    const mark = el('span', 'crate-chip__mark', '?');
    mark.setAttribute('aria-hidden', 'true');
    chip.appendChild(mark);
  }

  if (style) {
    chip.style.setProperty('--crate-chip-hue', style.fill);
    chip.style.setProperty('--crate-chip-ink', style.ink);
    chip.style.setProperty('--crate-chip-tint', style.tint);
    chip.style.setProperty('--crate-chip-edge', style.edge);
  }

  const camelot =
    options.camelot ?? (options.interactive && style ? String(code).toUpperCase() : '');
  if (camelot) {
    chip.dataset.camelot = camelot;
  }
  if (Number.isFinite(options.tempo) && options.tempo > 0) {
    // The stored tempo, to its one decimal: the filter and the popover compute with this, and each
    // rounds only what it prints.
    chip.dataset.crateTempo = String(Math.round(options.tempo * 10) / 10);
  }
  if (options.source) {
    chip.dataset.crateSource = String(options.source);
  }
  if (options.uri) {
    chip.dataset.crateUri = String(options.uri);
  }
  if (options.nowPlaying) {
    chip.dataset.crateNowPlaying = 'true';
  }
  if (options.interactive && camelot) {
    chip.setAttribute('role', 'button');
    chip.tabIndex = 0;
    chip.setAttribute('aria-pressed', String(Boolean(options.pressed)));
    if (options.ariaLabel) {
      chip.setAttribute('aria-label', options.ariaLabel);
    }
  } else if (options.ariaLabel) {
    chip.setAttribute('aria-label', options.ariaLabel);
  }

  return chip;
}

/**
 * Whether a track's badge carries the "?" mark: only when Spotify's two analyses really disagree
 * about the key (not a relative key, not a fifth apart), and only while the setting is on. The
 * popover says what the disagreement is whatever the setting.
 */
export function keyIsUncertain(info) {
  if (!CONFIG.keyConfidence || !info) return false;
  return classifyKeyReadings(info.key, info.mode, info.altKey, info.altMode) === 'other';
}

/** What a badge's accessible label adds when the mark is shown. */
export const UNCERTAIN_KEY_LABEL = 'key uncertain';

/**
 * A key as the compact surfaces print it (set builder and planner rows, the popover's neighbours,
 * Next Up), following the same Key and Camelot settings as the track rows: the Camelot code when
 * that setting is on, the written key ("F♯m") when only Key is on. These are tools about keys, so
 * with both off they still show the code rather than nothing.
 */
export function compactKeyLabel(camelot) {
  const code = normalizeCamelot(camelot);
  if (!code) return '?';
  if (CONFIG.camelot || !CONFIG.key) return code;
  const parsed = keyFromCamelot(code);
  return parsed ? keyName(parsed.key, parsed.mode) : code;
}

/** A compact key badge. Coloured only when the Camelot setting is on, as in the track rows. */
export function keyChip(camelot, options: any = {}) {
  const code = normalizeCamelot(camelot) || '';
  return createChip(CONFIG.camelot ? code : '', compactKeyLabel(code), options);
}
