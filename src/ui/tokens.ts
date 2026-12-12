import tokensCssText from '../styles/tokens.css';
import baseCssText from '../styles/base.css';

/**
 * Diaton design tokens and Camelot palette helpers.
 *
 * The raw CSS custom properties and shared primitives live in `src/styles/tokens.css` and
 * `src/styles/base.css` so they get real CSS tooling while still bundling cleanly into one file.
 */

const STYLE_ID = 'crate-tokens';

/**
 * Camelot wheel colours, sampled from the Mixed In Key reference table.
 *
 * These are the pastel fills DJ software puts behind a key code: the A ring runs aqua -> green ->
 * yellow -> peach -> pink -> orchid -> lavender -> periwinkle -> blue -> cyan, and the B ring is the
 * same walk one step more saturated. They are deliberately light, which is why every label on them
 * is dark.
 */
export const KEY_COLORS = {
  '1A': '#7beed1',
  '2A': '#97f1a2',
  '3A': '#b2f288',
  '4A': '#e4e4aa',
  '5A': '#fac6b0',
  '6A': '#f9b2be',
  '7A': '#f8b2cf',
  '8A': '#efb4ee',
  '9A': '#e4b6fa',
  '10A': '#c6d1fb',
  '11A': '#a4e6f8',
  '12A': '#5eeeed',
  '1B': '#1aeac5',
  '2B': '#3dec83',
  '3B': '#87f04e',
  '4B': '#dfca75',
  '5B': '#f6a081',
  '6B': '#f68997',
  '7B': '#f582b3',
  '8B': '#ea82d8',
  '9B': '#cd90f4',
  '10B': '#9fb7f4',
  '11B': '#54d8f2',
  '12B': '#1ce7e5',
};

/** `#RRGGBB` -> `[r, g, b]`. Returns null for anything unparseable so callers can fall back. */
export function toRgb(hex) {
  const value = String(hex ?? '').trim();
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (!match) return null;
  const int = parseInt(match[1], 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

/** `#rrggbb` at an alpha, or a neutral fallback when the input is not a colour. */
export function rgba(hex, alpha) {
  const rgb = toRgb(hex);
  if (!rgb) return `rgba(255, 255, 255, ${alpha})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

/** WCAG relative luminance. */
export function luminance(hex) {
  const rgb = toRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const [light, dark] = la >= lb ? [la, lb] : [lb, la];
  return (light + 0.05) / (dark + 0.05);
}

const INK = '#0a0a0a';
const PAPER = '#ffffff';

/**
 * Label colour for a fill: whichever of near-black or white wins the contrast fight.
 */
export function readableInk(fill) {
  return contrastRatio(INK, fill) >= contrastRatio(PAPER, fill) ? INK : PAPER;
}

/**
 * Everything a chip needs for one Camelot code: the sampled fill, its label colour, and the contrast
 * between them so the tests and reviewers can see the number.
 */
export function chipStyle(code) {
  const fill = KEY_COLORS[String(code ?? '').toUpperCase()];
  if (!fill) return null;
  const ink = readableInk(fill);
  return {
    fill,
    ink,
    contrast: contrastRatio(ink, fill),
    // Used by the tinted and dot chip styles.
    tint: rgba(fill, 0.16),
    edge: rgba(fill, 0.45),
  };
}

/** CSS custom properties consumed by the token layer. */
export function tokenCss() {
  return tokensCssText;
}

/** Primitives every surface reuses. Nothing here is feature specific. */
export function baseCss() {
  return baseCssText;
}

export function initDesign() {
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = tokenCss() + '\n' + baseCss();
}
