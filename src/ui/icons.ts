/**
 * Diaton's small interface icons: 16 px, drawn in currentColor so they take the text or status
 * colour around them, in the same weight as the client's own line icons.
 */

const svg = (body: string, size = 16) =>
  `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

/** Up next: a play triangle running into a bar, like the client's skip-forward. */
export const ICON_UP_NEXT = svg(
  '<path d="M3.5 3.5v9l6.5-4.5z" fill="currentColor" stroke="none"/><path d="M12.5 3.5v9"/>',
  14,
);

/** Mixes well. */
export const ICON_FIT_GOOD = svg(
  '<circle cx="8" cy="8" r="6.25"/><path d="M5.25 8.25l1.9 1.9 3.6-3.9"/>',
  14,
);

/** Workable: a level, neither good nor bad. */
export const ICON_FIT_OK = svg('<circle cx="8" cy="8" r="6.25"/><path d="M5.25 8h5.5"/>', 14);

/** Clash: a caution, not an error. */
export const ICON_FIT_CLASH = svg(
  '<path d="M8 2.25l6 10.5H2z"/><path d="M8 6.5v2.75"/><circle cx="8" cy="11.1" r="0.6" fill="currentColor" stroke="none"/>',
  14,
);

export const ICON_COPY = svg(
  '<rect x="5.25" y="5.25" width="8" height="8" rx="1.5"/><path d="M10.75 5.25V3.75a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h1.5"/>',
);

export const ICON_INFO = svg(
  '<circle cx="8" cy="8" r="6.25"/><path d="M8 7.25v3.75"/><circle cx="8" cy="5" r="0.6" fill="currentColor" stroke="none"/>',
  12,
);

/** Show matches: a funnel. */
export const ICON_FILTER = svg('<path d="M2.75 3.5h10.5L9.25 8.5v4l-2.5 1.25V8.5z"/>');

/** Build a set: stacked tracks with a plus. */
export const ICON_SET = svg(
  '<path d="M2.75 4h7.5M2.75 8h7.5M2.75 12h4.5"/><path d="M12 9.75v4.5M9.75 12h4.5"/>',
);

/** Add to the set: a plus in a circle, the client's own "add" shape. */
export const ICON_ADD = svg('<circle cx="8" cy="8" r="6.25"/><path d="M8 5.25v5.5M5.25 8h5.5"/>');

/** Play triangle for auditioning a track inside drawers. */
export const ICON_PLAY =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M4 2.6v10.8a.6.6 0 0 0 .9.5l8.6-5.4a.6.6 0 0 0 0-1L4.9 2.1a.6.6 0 0 0-.9.5Z"/></svg>';

/** Set planner row tools: pin start, pin end, lock in place. */
export const ICON_PIN_START =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M2 2h1.5v12H2zM5.5 2.9v10.2a.5.5 0 0 0 .78.42l7.6-5.1a.5.5 0 0 0 0-.84l-7.6-5.1a.5.5 0 0 0-.78.42Z"/></svg>';

export const ICON_PIN_END =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M12.5 2H14v12h-1.5zM2 2.9v10.2a.5.5 0 0 0 .78.42l7.6-5.1a.5.5 0 0 0 0-.84l-7.6-5.1A.5.5 0 0 0 2 2.9Z"/></svg>';

export const ICON_LOCK =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path fill-rule="evenodd" d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h.5ZM6 7h4V5a2 2 0 0 0-4 0v2Z"/></svg>';

/** Small curve glyph used on Set Planner arc preset pills. */
export const arcIcon = (path: string) =>
  `<svg viewBox="0 0 18 12" width="16" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
