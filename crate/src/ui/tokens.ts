/**
 * Diaton design tokens.
 *
 * One source of truth for every visual decision in the extension, so the tracklist column, the
 * popover, the settings dialog, the drawer and the download flow cannot drift apart.
 *
 * The rules behind the values:
 *
 * 1. Borrow, don't invent. Type sizes, radii, spacing and elevation follow the Spotify client
 *    (Circular type, 4/8/12/16 px rhythm, 8 px popovers, 12 px dialogs). If a value here has no
 *    counterpart in the client's own UI, it does not belong here.
 * 2. Colours come from the theme. Everything reads `--spice-*` first and only falls back to a
 *    hardcoded value, so light themes and custom themes keep working.
 * 3. Contrast is enforced. Every chip fill takes automatically resolved high-contrast ink, and
 *    every inverted control reads theme-aware ink/surface tokens rather than raw literals.
 * 4. Motion is a hint, not an event: 160 ms, one easing curve, opacity/transform only.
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
 *
 * The wheel fills are pastel, so this resolves to dark ink on every one of the 24 codes - the
 * "complementary" label falls out of the palette instead of being fought for hue by hue.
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
  return `
  :root {
    /* Type: inherit Spotify's current Encore font stack first, falling back to legacy CircularSp */
    --crate-font: var(--encore-body-font-stack, var(--font-family, SpotifyMixUI, CircularSp, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif));
    --crate-fs-micro: 11px;
    --crate-fs-small: 11px;
    --crate-fs-body: 12px;
    --crate-fs-label: 14px;
    --crate-fs-title: 16px;
    --crate-fw-regular: 400;
    --crate-fw-medium: 500;
    --crate-fw-bold: 700;

    /* Colour (Encore / Spicetify theme tokens first, hardcoded fallback second) */
    --crate-text: var(--text-base, var(--spice-text, #ffffff));
    --crate-muted: var(--text-subdued, var(--spice-subtext, #b3b3b3));
    --crate-surface: var(--background-elevated-base, var(--spice-card, #1f1f1f));
    --crate-surface-sunken: var(--background-base, var(--spice-main, #121212));
    --crate-ink-on-text: var(--background-base, var(--spice-main, #121212));
    --crate-ink-on-accent: #000000;
    --crate-switch-knob: #ffffff;
    --crate-surface-field: rgba(var(--spice-rgb-text, 255, 255, 255), 0.07);
    --crate-surface-card: rgba(var(--spice-rgb-text, 255, 255, 255), 0.055);
    --crate-surface-chip-muted: rgba(var(--spice-rgb-text, 255, 255, 255), 0.1);
    --crate-surface-segmented: rgba(var(--spice-rgb-text, 255, 255, 255), 0.07);
    --crate-surface-switch: rgba(var(--spice-rgb-text, 255, 255, 255), 0.22);
    --crate-border: rgba(var(--spice-rgb-text, 255, 255, 255), 0.1);
    --crate-border-strong: rgba(var(--spice-rgb-text, 255, 255, 255), 0.22);
    --crate-hover: rgba(var(--spice-rgb-text, 255, 255, 255), 0.08);
    --crate-hover-strong: rgba(var(--spice-rgb-text, 255, 255, 255), 0.12);
    --crate-press: rgba(var(--spice-rgb-text, 255, 255, 255), 0.16);
    --crate-accent: var(--essential-bright-accent, var(--spice-button, #1ed760));
    --crate-status-ok: var(--essential-bright-accent, var(--spice-button, #1ed760));
    --crate-status-warn: var(--essential-warning, var(--spice-notification, #f59b23));
    --crate-status-err: var(--essential-negative, var(--spice-notification-error, #e91429));

    /* Space: 4 px grid */
    --crate-s1: 4px;
    --crate-s2: 8px;
    --crate-s3: 12px;
    --crate-s4: 16px;
    --crate-s5: 20px;
    --crate-s6: 24px;

    --crate-col-px: 6px;
    --crate-col-gap: 6px;

    /* Sizing */
    --crate-field-w: 260px;
    --crate-field-w-sm: 88px;
    --crate-chip-h: 20px;
    --crate-chip-h-sm: 18px;
    --crate-chip-min-w: 28px;
    /* Fits the widest compact label ("12A", "C♯m") so badges in a list share one width. */
    --crate-chip-code-w: 42px;
    --crate-chip-px: 6px;
    --crate-btn-h: 32px;
    --crate-btn-h-sm: 28px;
    --crate-row-h: 44px;
    --crate-row-h-lg: 48px;
    --crate-popover-min-w: 232px;
    --crate-popover-max-w: 288px;
    --crate-drawer-width: 360px;
    --crate-pill-bottom: 96px;

    /* Radius */
    --crate-r-sm: 4px;
    --crate-r-md: 8px;
    --crate-r-lg: 12px;
    --crate-r-pill: 999px;

    /* Elevation */
    --crate-shadow-1: 0 2px 8px rgba(0, 0, 0, 0.35);
    --crate-shadow-2: 0 8px 24px rgba(0, 0, 0, 0.5);

    /* Opacity (matches Spotify's native unavailable/disabled row dimming) */
    --crate-dim-opacity: 0.42;
    --crate-dim-hover-opacity: 0.72;

    /* Motion */
    --crate-dur: 160ms;
    --crate-ease: cubic-bezier(0.3, 0, 0, 1);

    /* Layering */
    --crate-z-pill: 2147482850;
    --crate-z-drawer: 2147482900;
    --crate-z-popover: 2147483000;
  }
`;
}

/** Primitives every surface reuses. Nothing here is feature specific. */
export function baseCss() {
  return `
  .crate-chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    height: var(--crate-chip-h);
    min-width: var(--crate-chip-min-w);
    padding: 0 var(--crate-chip-px);
    border: 0;
    border-radius: var(--crate-r-sm);
    background: var(--crate-chip-hue, transparent);
    color: var(--crate-chip-ink, var(--crate-text));
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
    font-weight: var(--crate-fw-bold);
    line-height: 1;
    letter-spacing: 0.01em;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    /* Never narrower than its label. min-width above replaces flex's own "not below the content"
       floor, so without this a tight cell squeezes the chip and the centred label spills out of
       both sides, dark ink on a dark row: "F♯m (12A)" reads as "#m (12A". */
    flex-shrink: 0;
  }
  .crate-chip[data-camelot],
  .crate-chip[role="button"] {
    cursor: pointer;
    user-select: none;
    transition: transform var(--crate-dur) var(--crate-ease),
      filter var(--crate-dur) var(--crate-ease),
      box-shadow var(--crate-dur) var(--crate-ease);
  }
  .crate-chip[data-camelot]:hover,
  .crate-chip[role="button"]:hover {
    filter: brightness(1.06);
  }
  .crate-chip[data-camelot]:active,
  .crate-chip[role="button"]:active {
    transform: scale(0.96);
  }
  .crate-chip[aria-pressed="true"] {
    box-shadow: 0 0 0 2px var(--crate-text);
  }
  .crate-chip--sm {
    height: var(--crate-chip-h-sm);
    min-width: var(--crate-s6);
    padding: 0 var(--crate-s1);
    font-size: var(--crate-fs-small);
  }

  /* Tinted: the hue only as a wash. Quieter in a dense column, still reads as a code. */
  .crate-chip--tinted {
    background: var(--crate-chip-tint, transparent);
    border: 1px solid var(--crate-chip-edge, var(--crate-border));
    color: var(--crate-text);
  }

  /* Dot: no fill at all, the hue reduced to a mark. For people who want the key to whisper. */
  .crate-chip--dot {
    gap: var(--crate-s1);
    background: transparent;
    border: 1px solid var(--crate-border);
    color: var(--crate-text);
  }
  .crate-chip--dot::before {
    content: "";
    width: 6px;
    height: 6px;
    border-radius: var(--crate-r-pill);
    background: var(--crate-chip-hue, var(--crate-muted));
    box-shadow: 0 0 0 1px var(--crate-border);
    flex: 0 0 auto;
  }

  .crate-chip--muted {
    background: var(--crate-surface-chip-muted);
    color: var(--crate-muted);
  }

  .crate-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--crate-s2);
    min-height: var(--crate-btn-h);
    padding: 0 var(--crate-s3);
    border: 1px solid var(--crate-border-strong);
    border-radius: var(--crate-r-pill);
    background: transparent;
    color: var(--crate-text);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
    font-weight: var(--crate-fw-bold);
    cursor: pointer;
    white-space: nowrap;
    transition: background-color var(--crate-dur) var(--crate-ease),
      border-color var(--crate-dur) var(--crate-ease),
      transform var(--crate-dur) var(--crate-ease);
  }
  .crate-btn:hover {
    background: var(--crate-hover);
    border-color: var(--crate-text);
  }
  .crate-btn:active {
    transform: scale(0.98);
    background: var(--crate-press);
  }
  .crate-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .crate-btn--primary {
    background: var(--crate-accent);
    border-color: transparent;
    color: var(--crate-ink-on-accent);
  }
  .crate-btn--primary:hover {
    background: var(--crate-accent);
    filter: brightness(1.08);
    border-color: transparent;
  }
  /* Square, icon-only: the button is as wide as it is tall. */
  .crate-btn--icon {
    width: var(--crate-btn-h-sm);
    min-height: var(--crate-btn-h-sm);
    padding: 0;
  }
  .crate-btn--ghost {
    border-color: transparent;
    background: transparent;
    color: var(--crate-muted);
  }
  .crate-btn--ghost:hover {
    background: var(--crate-hover);
    border-color: transparent;
    color: var(--crate-text);
  }

  .crate-btn:focus-visible,
  .crate-chip:focus-visible,
  .crate-switch:focus-visible,
  .crate-field:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: 2px;
  }

  .crate-field {
    min-height: var(--crate-btn-h);
    padding: 0 var(--crate-s3);
    border: 1px solid var(--crate-border);
    border-radius: var(--crate-r-sm);
    background: var(--crate-surface-field);
    color: var(--crate-text);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
    transition: border-color var(--crate-dur) var(--crate-ease),
      background-color var(--crate-dur) var(--crate-ease);
  }
  .crate-field:hover {
    border-color: var(--crate-border-strong);
    background: var(--crate-hover-strong);
  }
  .crate-field::placeholder {
    color: var(--crate-muted);
  }
  .crate-select {
    cursor: pointer;
    padding-inline-end: var(--crate-s4);
  }
  .crate-select option {
    background: var(--crate-surface);
    color: var(--crate-text);
  }

  /* Segmented control: matches Spotify's borderless tinted pill bar. */
  .crate-segmented {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
    border-radius: var(--crate-r-pill);
    background: var(--crate-surface-segmented);
  }
  .crate-segmented__item {
    padding: var(--crate-s1) var(--crate-s3);
    border: 0;
    border-radius: var(--crate-r-pill);
    background: transparent;
    color: var(--crate-muted);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
    font-weight: var(--crate-fw-medium);
    cursor: pointer;
    transition: background-color var(--crate-dur) var(--crate-ease),
      color var(--crate-dur) var(--crate-ease);
  }
  .crate-segmented__item:hover {
    color: var(--crate-text);
  }
  .crate-segmented__item[aria-checked="true"] {
    background: var(--crate-text);
    color: var(--crate-ink-on-text);
    font-weight: var(--crate-fw-bold);
  }
  .crate-segmented__item:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: 2px;
  }

  /* Matches Spotify Encore's native toggle (green track + white circular thumb). */
  .crate-switch {
    position: relative;
    width: 36px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: var(--crate-r-pill);
    background: var(--crate-surface-switch);
    cursor: pointer;
    flex: 0 0 auto;
    transition: background-color var(--crate-dur) var(--crate-ease);
  }
  .crate-switch::after {
    content: "";
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: var(--crate-r-pill);
    background: var(--crate-switch-knob);
    transition: transform var(--crate-dur) var(--crate-ease);
  }
  .crate-switch[aria-checked="true"] {
    background: var(--crate-accent);
  }
  .crate-switch[aria-checked="true"]::after {
    transform: translateX(16px);
  }

  .crate-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--crate-s4);
    min-height: var(--crate-row-h-lg);
    padding: var(--crate-s2) 0;
    border-bottom: 1px solid var(--crate-border);
    font-family: var(--crate-font);
  }
  .crate-row:last-child {
    border-bottom: 0;
  }
  .crate-row__text {
    min-width: 0;
  }
  .crate-row__label {
    color: var(--crate-text);
    font-size: var(--crate-fs-label);
    font-weight: var(--crate-fw-regular);
  }
  .crate-row__hint {
    margin-top: 2px;
    color: var(--crate-muted);
    font-size: var(--crate-fs-body);
    line-height: 1.4;
  }
  .crate-row__control {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--crate-s2);
  }

  .crate-section {
    margin: var(--crate-s6) 0 var(--crate-s1);
    color: var(--crate-muted);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-small);
    font-weight: var(--crate-fw-bold);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .crate-section:first-child {
    margin-top: 0;
  }

  .crate-status--ok {
    color: var(--crate-status-ok);
  }
  .crate-status--warn {
    color: var(--crate-status-warn);
  }
  .crate-status--err {
    color: var(--crate-status-err);
  }

  @media (prefers-reduced-motion: reduce) {
    .crate-btn,
    .crate-btn:active,
    .crate-chip[data-camelot],
    .crate-chip[data-camelot]:active,
    .crate-segmented__item,
    .crate-field,
    .crate-switch,
    .crate-switch::after {
      transition: none;
    }
    .crate-btn:active,
    .crate-chip[data-camelot]:active {
      transform: none;
    }
  }
`;
}

export function initDesign() {
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = tokenCss() + baseCss();
}
