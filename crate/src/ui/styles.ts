import { initDesign } from './tokens.ts';

const STYLE_ID = 'crate-styles';

/**
 * Feature CSS. Everything here is built from the tokens in tokens.ts - no raw sizes, colours or
 * durations - so a token change moves the whole product.
 */
export function featureCss() {
  return `
  /* --- tracklist column ------------------------------------------------------- */

  .crateCell {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    box-sizing: border-box;
    min-width: 0;
    padding: 0 var(--crate-col-px);
    flex-shrink: 0;
    z-index: 10;
  }
  .crateHeaderCol {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    box-sizing: border-box;
    padding: 0 var(--crate-col-px);
    flex-shrink: 0;
  }
  .crateHeaderCol[data-filter-active="true"] {
    cursor: pointer;
  }
  .crateHeaderCol[data-filter-active="true"] .crateheader,
  .crateHeaderCol[title] .crateheader {
    color: var(--crate-text);
  }
  .crateHeaderCol[data-filter-active="true"]:hover .crateheader {
    text-decoration: underline;
  }

  .crate-header-grip {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: var(--crate-s2);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: col-resize;
    user-select: none;
    touch-action: none;
  }
  .crate-header-grip::after {
    content: "";
    width: 2px;
    height: var(--crate-s4);
    border-radius: var(--crate-r-pill);
    background: transparent;
    transition: background-color var(--crate-dur) var(--crate-ease);
  }
  .crate-header-grip:hover::after,
  .crate-header-grip--dragging::after,
  .crate-header-grip:focus-visible::after {
    background: var(--crate-border-strong);
  }
  .crate-header-grip:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: -2px;
    border-radius: var(--crate-r-sm);
  }

  .crate-info {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: var(--crate-s1);
    min-width: 0;
    width: 100%;
    font-family: var(--crate-font);
    line-height: normal;
  }
  /* Absolute so the block that the cell centres is the key line alone. Constrained to the cell
     width so extra stats truncate cleanly with ellipsis instead of overflowing across neighbours. */
  .crateCell .crate-meta {
    position: absolute;
    top: calc(100% + var(--crate-s1));
    left: 0;
    right: 0;
    max-width: 100%;
  }
  .crateCell .crate-info {
    align-items: flex-start;
  }

  .crate-top {
    display: flex;
    align-items: center;
    gap: var(--crate-col-gap);
    min-width: 0;
    max-width: 100%;
  }
  /* Narrower than the widest key and tempo pair (a column set below the 170px default, or the
     Recommended rows): drop " BPM" and keep the number, so no row truncates. A container query,
     so every row in the column makes the same choice. Only the separate column has a set width;
     the docked cell sizes to its content, which size containment would collapse. */
  .crateSeparateCol {
    container: crate-cell / inline-size;
  }
  @container crate-cell (max-width: 155px) {
    .crate-bpm__unit {
      display: none;
    }
  }
  /* In a tight cell the tempo gives way, not the key: it truncates while the chip keeps its width. */
  .crate-bpm {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: var(--crate-fs-label);
    font-weight: var(--crate-fw-regular);
    font-variant-numeric: tabular-nums;
    color: var(--crate-muted);
    white-space: nowrap;
  }
  .crate-meta {
    display: flex;
    align-items: center;
    font-size: var(--crate-fs-small);
    font-weight: var(--crate-fw-regular);
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
    color: var(--crate-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .crate-meta__sep {
    padding: 0 var(--crate-s1);
    opacity: 0.6;
    flex: 0 0 auto;
  }
  .crate-meta__item {
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
  }

  /* --- now playing ------------------------------------------------------------ */

  /* One surface around the whole left cluster - art, title, artist, and Diaton's values - with no
     outline: the lifted fill is enough to group them, and a border on top of it made the cluster
     look like a widget sitting in the bar. */
  .crate-np-wrap {
    display: flex;
    align-items: center;
    gap: 0;
    padding: var(--crate-s1) var(--crate-s3) var(--crate-s1) var(--crate-s1);
    border-radius: var(--crate-r-md);
    background-color: var(--crate-surface-card);
  }

  /* The text block takes the slack, which pushes Diaton's values to the card's right edge while
     keeping artwork and text together on the left. */
  .crate-np-info {
    flex: 1 1 auto;
    min-width: 0;
  }
  .crate-np-info > * {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Key, tempo, and Next Up fit in one balanced inline readout with breathing room before the
     Save/Like button. */
  .crate-np {
    display: inline-flex;
    align-items: center;
    gap: var(--crate-s2);
    flex: 0 0 auto;
    margin-inline-start: var(--crate-s4);
    margin-inline-end: var(--crate-s3);
    font-family: var(--crate-font);
  }
  .crate-np--left {
    margin-inline-start: var(--crate-s2);
    margin-inline-end: var(--crate-s3);
  }
  .crate-np-native-hidden {
    display: none !important;
  }
  .crate-np__key {
    display: flex;
    align-items: center;
  }
  .crate-np__meta {
    padding-inline-start: var(--crate-s2);
    border-inline-start: 1px solid var(--crate-border);
    font-size: var(--crate-fs-body);
    font-weight: var(--crate-fw-regular);
    line-height: 1;
    color: var(--crate-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  /* With no tempo there is nothing to divide. */
  .crate-np__meta:empty {
    display: none;
  }

  /* Quiet, accessible Next Up readout: hairline divider, arrow, semantic glyph, Camelot code.
     Only the main key chip carries a filled hue; Next Up stays restrained. */
  .crate-nextup {
    display: inline-flex;
    align-items: center;
    gap: var(--crate-s1);
    padding-inline-start: var(--crate-s2);
    border-inline-start: 1px solid var(--crate-border);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
    font-weight: var(--crate-fw-medium);
    font-variant-numeric: tabular-nums;
    line-height: 1;
    color: var(--crate-text);
    white-space: nowrap;
  }
  .crate-nextup:empty {
    display: none;
  }
  .crate-nextup__label {
    color: var(--crate-muted);
    font-weight: var(--crate-fw-regular);
  }
  .crate-nextup__code {
    color: var(--crate-text);
  }
  .crate-nextup__word {
    font-weight: var(--crate-fw-regular);
    color: var(--crate-muted);
    white-space: nowrap;
  }
  /* "Next 9A · good mix": the same middle dot that separates every other value Diaton prints. */
  .crate-nextup__word::before {
    content: "· ";
    color: var(--crate-muted);
  }
  .crate-nextup--great .crate-nextup__word {
    color: var(--crate-status-ok);
  }
  .crate-nextup--clash .crate-nextup__word {
    color: var(--crate-status-err);
  }

  /* --- compatible-key filter ------------------------------------------------ */

  /* Dim, do not hide: the tracklist is virtualized, so removing rows changes what the client thinks
     it is rendering. Opacity matches Spotify's native unavailable-row dimming so non-matching
     tracks stay legible while compatible rows and chips stand out cleanly. */
  [data-crate-uri].crate-dimmed {
    opacity: var(--crate-dim-opacity);
    transition: opacity var(--crate-dur) var(--crate-ease);
  }
  [data-crate-uri].crate-dimmed .crate-chip {
    filter: saturate(0.35);
    transition: filter var(--crate-dur) var(--crate-ease);
  }
  [data-crate-uri].crate-dimmed:hover,
  [data-crate-uri].crate-dimmed:focus-within {
    opacity: var(--crate-dim-hover-opacity);
  }
  [data-crate-uri].crate-dimmed:hover .crate-chip,
  [data-crate-uri].crate-dimmed:focus-within .crate-chip {
    filter: saturate(0.75);
  }

  /* --- key popover ------------------------------------------------------------ */

  .crate-popover {
    position: fixed;
    top: 0;
    left: 0;
    z-index: var(--crate-z-popover);
    box-sizing: border-box;
    width: max-content;
    min-width: var(--crate-popover-min-w);
    max-width: var(--crate-popover-max-w);
    padding: var(--crate-s3);
    border: 1px solid var(--crate-border);
    border-radius: var(--crate-r-md);
    background-color: var(--crate-surface);
    color: var(--crate-text);
    box-shadow: var(--crate-shadow-2);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
    line-height: 1.5;
    text-align: left;
    cursor: default;
    animation: cratePopoverIn var(--crate-dur) var(--crate-ease);
  }
  @keyframes cratePopoverIn {
    from { opacity: 0; transform: translateY(-2px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .crate-popover__head {
    display: flex;
    align-items: center;
    gap: var(--crate-s2);
    margin-bottom: var(--crate-s2);
  }
  .crate-popover__title {
    font-size: var(--crate-fs-label);
    font-weight: var(--crate-fw-bold);
    letter-spacing: -0.01em;
  }
  .crate-popover__notes {
    margin-bottom: var(--crate-s3);
    padding: var(--crate-s1) var(--crate-s2);
    border-radius: var(--crate-r-sm);
    background-color: var(--crate-surface-field);
    font-size: var(--crate-fs-body);
    letter-spacing: 0.04em;
    font-variant-numeric: tabular-nums;
    white-space: normal;
  }
  .crate-popover__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--crate-s2);
    padding: 2px 0;
  }
  .crate-popover__label {
    color: var(--crate-muted);
    font-size: var(--crate-fs-body);
    white-space: nowrap;
  }
  .crate-popover__value {
    font-size: var(--crate-fs-body);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .crate-popover__chips {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--crate-s1);
  }
  .crate-popover__actions {
    display: flex;
    align-items: center;
    gap: var(--crate-s2);
    margin-top: var(--crate-s3);
  }
  .crate-popover__actions .crate-btn {
    flex: 1 1 auto;
    min-height: var(--crate-btn-h-sm);
    padding: 0 var(--crate-s2);
    font-size: var(--crate-fs-body);
  }
  .crate-popover__note {
    margin-top: var(--crate-s2);
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
    line-height: 1.4;
    opacity: 0.85;
  }
  .crate-popover__disagree {
    margin-top: var(--crate-s1);
    color: var(--crate-status-warn);
    font-size: var(--crate-fs-small);
    line-height: 1.4;
  }

  /* --- shared entrance -------------------------------------------------------- */

  @keyframes crateFadeIn {
    from { opacity: 0; transform: translateY(4px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .crate-animate {
    animation: crateFadeIn var(--crate-dur) var(--crate-ease) both;
  }

  /* --- settings disclosures, status & recent downloads ------------------------ */

  .crate-details {
    border-bottom: 1px solid var(--crate-border);
  }
  .crate-details__summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: var(--crate-row-h);
    padding: var(--crate-s2) 0;
    cursor: pointer;
    color: var(--crate-muted);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-label);
    font-weight: var(--crate-fw-medium);
    list-style: none;
  }
  .crate-details__summary::-webkit-details-marker {
    display: none;
  }
  .crate-details__summary::after {
    content: "\\25B8";
    transition: transform var(--crate-dur) var(--crate-ease);
  }
  .crate-details[open] .crate-details__summary::after {
    transform: rotate(90deg);
  }
  .crate-details__summary:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: 2px;
    border-radius: var(--crate-r-sm);
  }

  .crate-status {
    margin-top: var(--crate-s1);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
    line-height: 1.4;
    color: var(--crate-muted);
  }
  .crate-warning {
    margin-top: var(--crate-s1);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
    line-height: 1.4;
    color: var(--crate-status-warn);
  }

  .crate-downloads {
    margin-top: var(--crate-s3);
    border-top: 1px solid var(--crate-border);
    padding-top: var(--crate-s2);
  }
  .crate-download {
    display: flex;
    align-items: center;
    gap: var(--crate-s2);
    min-height: var(--crate-row-h);
    padding: var(--crate-s1) 0;
    border-bottom: 1px solid var(--crate-border);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
  }
  .crate-download:last-child {
    border-bottom: 0;
  }
  .crate-download__name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--crate-text);
  }
  .crate-download__status {
    flex: 0 0 auto;
    color: var(--crate-muted);
    text-transform: lowercase;
  }
  .crate-download__actions {
    display: inline-flex;
    align-items: center;
    gap: var(--crate-s1);
    flex: 0 0 auto;
  }
  .crate-download .crate-btn {
    min-height: var(--crate-btn-h-sm);
    padding: 0 var(--crate-s2);
    font-size: var(--crate-fs-body);
  }

  /* --- download setup checklist --------------------------------------------- */

  .crate-setup {
    margin-top: var(--crate-s2);
    padding: var(--crate-s3);
    border: 1px solid var(--crate-border);
    border-radius: var(--crate-r-md);
    background: var(--crate-surface-sunken);
    font-family: var(--crate-font);
  }
  .crate-setup__title {
    font-size: var(--crate-fs-label);
    font-weight: var(--crate-fw-bold);
    color: var(--crate-text);
    margin-bottom: var(--crate-s2);
  }
  .crate-setup__title.crate-status--ok {
    color: var(--crate-status-ok);
  }
  .crate-setup__step {
    padding: var(--crate-s1) 0;
  }
  .crate-setup__head {
    display: flex;
    align-items: baseline;
    gap: var(--crate-s2);
    font-size: var(--crate-fs-body);
    color: var(--crate-text);
  }
  .crate-setup__mark {
    width: 1em;
    flex: 0 0 auto;
    text-align: center;
    color: var(--crate-status-warn);
  }
  .crate-setup__step--ok .crate-setup__mark {
    color: var(--crate-status-ok);
  }
  .crate-setup__step--ok .crate-setup__label {
    color: var(--crate-muted);
  }
  .crate-setup__body {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--crate-s1);
    margin: var(--crate-s1) 0 var(--crate-s2) calc(1em + var(--crate-s2));
  }
  .crate-setup__n {
    margin: var(--crate-s1) 0 0;
    font-size: var(--crate-fs-body);
    font-weight: var(--crate-fw-medium);
    color: var(--crate-text);
  }
  .crate-setup__command {
    display: flex;
    align-items: center;
    gap: var(--crate-s2);
    max-width: 100%;
  }
  .crate-code {
    min-width: 0;
    /* Commands wrap rather than scroll, so the whole thing is readable before it is copied. */
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    padding: var(--crate-s1) var(--crate-s2);
    border-radius: var(--crate-r-sm);
    background: var(--crate-surface-field);
    color: var(--crate-text);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: var(--crate-fs-small);
    user-select: all;
  }
  .crate-setup__actions {
    display: flex;
    gap: var(--crate-s2);
    margin-top: var(--crate-s2);
  }
  .crate-setup .crate-btn {
    min-height: var(--crate-btn-h-sm);
    padding: 0 var(--crate-s2);
    font-size: var(--crate-fs-body);
    text-decoration: none;
  }
  .crate-advanced {
    margin-top: var(--crate-s3);
    font-family: var(--crate-font);
  }
  .crate-advanced__summary {
    cursor: pointer;
    font-size: var(--crate-fs-body);
    color: var(--crate-muted);
  }

  /* --- download picker (rendered inside Spicetify's modal) -------------------- */

  .crate-picker {
    display: flex;
    flex-direction: column;
    gap: var(--crate-s1);
    font-family: var(--crate-font);
  }
  .crate-picker__hint {
    margin: 0 0 var(--crate-s3);
    color: var(--crate-muted);
    font-size: var(--crate-fs-body);
    line-height: 1.5;
  }
  .crate-picker__item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--crate-s3);
    min-height: var(--crate-row-h);
    padding: var(--crate-s2) var(--crate-s3);
    border: 0;
    border-radius: var(--crate-r-md);
    background: var(--crate-surface-field);
    color: var(--crate-text);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-label);
    text-align: left;
    cursor: pointer;
    transition: background-color var(--crate-dur) var(--crate-ease);
  }
  .crate-picker__item:hover {
    background: var(--crate-hover-strong);
  }
  .crate-picker__item:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: 2px;
  }
  .crate-picker__item--static {
    cursor: default;
  }
  .crate-picker__item--static:hover {
    background: var(--crate-surface-field);
  }
  .crate-picker__index {
    flex: 0 0 var(--crate-chip-min-w);
    color: var(--crate-muted);
    font-size: var(--crate-fs-body);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .crate-picker__title {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: var(--crate-s2);
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
  }
  /* Ellipsis only works on the element holding the text, not on the flex row around it, so a long
     title used to be cut off mid-letter ("Sodium Nights — H"). The text takes the slack and ends in
     an ellipsis instead; the badge and the index keep their width. */
  .crate-picker__title > :not(.crate-chip):not(.crate-picker__index),
  .crate-picker__title > div > * {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .crate-picker__title > :not(.crate-chip):not(.crate-picker__index) {
    flex: 1 1 auto;
  }
  /* One width for every compact badge in a list, so the titles beside 8A and 12A line up. */
  .crate-drawer .crate-picker__title > .crate-chip {
    min-width: var(--crate-chip-code-w);
  }
  .crate-picker__meta {
    color: var(--crate-muted);
    font-size: var(--crate-fs-body);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* --- slide-over drawer (Set Builder & Set Planner) -------------------------- */

  .crate-drawer {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(var(--crate-drawer-width), 100vw);
    z-index: var(--crate-z-drawer);
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    background: var(--crate-surface);
    color: var(--crate-text);
    border-left: 1px solid var(--crate-border);
    box-shadow: var(--crate-shadow-2);
    font-family: var(--crate-font);
    transform: translateX(100%);
    opacity: 0;
    pointer-events: none;
    transition: transform var(--crate-dur) var(--crate-ease),
      opacity var(--crate-dur) var(--crate-ease);
  }
  .crate-drawer--open {
    transform: translateX(0);
    opacity: 1;
    pointer-events: auto;
  }
  .crate-drawer__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--crate-s2);
    padding: var(--crate-s4);
    border-bottom: 1px solid var(--crate-border);
    flex: 0 0 auto;
  }
  .crate-drawer__title {
    margin: 0;
    color: var(--crate-text);
    font-size: var(--crate-fs-title);
    font-weight: var(--crate-fw-bold);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .crate-drawer__close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--crate-btn-h-sm);
    height: var(--crate-btn-h-sm);
    padding: 0;
    border: 0;
    border-radius: var(--crate-r-pill);
    background: transparent;
    color: var(--crate-muted);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-title);
    line-height: 1;
    cursor: pointer;
    flex: 0 0 auto;
    transition: background-color var(--crate-dur) var(--crate-ease),
      color var(--crate-dur) var(--crate-ease);
  }
  .crate-drawer__close:hover {
    background: var(--crate-hover);
    color: var(--crate-text);
  }
  .crate-drawer__close:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: 2px;
  }
  .crate-drawer__body {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: var(--crate-s3) var(--crate-s4);
    display: flex;
    flex-direction: column;
    gap: var(--crate-s3);
  }
  .crate-drawer__foot {
    flex: 0 0 auto;
    padding: var(--crate-s3) var(--crate-s4);
    border-top: 1px solid var(--crate-border);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--crate-s2);
    background: var(--crate-surface);
  }
  .crate-drawer__section {
    display: flex;
    flex-direction: column;
    gap: var(--crate-s2);
  }
  /* A column of full-width rows, like the suggestions under it, so both lists share one edge. */
  .crate-drawer__trail {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--crate-s1);
    color: var(--crate-muted);
    font-size: var(--crate-fs-body);
    line-height: 1.4;
  }
  .crate-drawer__pills {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--crate-s2);
  }
  /* Borderless tinted pills matching Spotify's Encore preset bar (Auto / Fade / Slam). */
  .crate-drawer__pill {
    display: inline-flex;
    align-items: center;
    gap: var(--crate-s1);
    min-height: var(--crate-btn-h);
    padding: 0 var(--crate-s3);
    border: 0;
    border-radius: var(--crate-r-md);
    background: var(--crate-surface-field);
    color: var(--crate-text);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
    font-weight: var(--crate-fw-medium);
    cursor: pointer;
    transition: background-color var(--crate-dur) var(--crate-ease),
      color var(--crate-dur) var(--crate-ease);
  }
  .crate-drawer__pill:hover {
    background: var(--crate-hover-strong);
  }
  .crate-drawer__pill--active {
    background: var(--crate-text);
    color: var(--crate-ink-on-text);
    font-weight: var(--crate-fw-bold);
  }
  .crate-drawer__pill--active:hover {
    background: var(--crate-text);
    color: var(--crate-ink-on-text);
  }
  .crate-drawer__pill:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: 2px;
  }
  .crate-drawer__list {
    display: flex;
    flex-direction: column;
    gap: var(--crate-s1);
  }
  /* Clean borderless Spotify list rows (tinted surface on hover, elevated press on active). */
  .crate-drawer__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--crate-s2);
    min-height: var(--crate-row-h);
    padding: var(--crate-s2) var(--crate-s3);
    border: 0;
    border-radius: var(--crate-r-md);
    background: transparent;
    color: var(--crate-text);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-label);
    text-align: left;
    cursor: pointer;
    transition: background-color var(--crate-dur) var(--crate-ease);
  }
  .crate-drawer__row:hover {
    background: var(--crate-hover);
  }
  .crate-drawer__row--active {
    background: var(--crate-press);
  }
  .crate-drawer__row:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: 2px;
  }
  .crate-drawer__seam {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--crate-s2);
    padding: 0 var(--crate-s3);
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
    font-variant-numeric: tabular-nums;
    line-height: 1.4;
  }
  .crate-drawer__seam--rough {
    color: var(--crate-status-err);
    font-weight: var(--crate-fw-medium);
  }
  .crate-drawer__actions {
    display: inline-flex;
    align-items: center;
    gap: var(--crate-s1);
    flex: 0 0 auto;
  }
  .crate-drawer__empty {
    padding: var(--crate-s6) var(--crate-s3);
    text-align: center;
    color: var(--crate-muted);
    font-size: var(--crate-fs-label);
    line-height: 1.5;
  }

  @media (prefers-reduced-motion: reduce) {
    .crate-animate,
    .crate-popover {
      animation: none;
    }
    [data-crate-uri].crate-dimmed,
    .crate-header-grip::after,
    .crate-details__summary::after,
    .crate-picker__item,
    .crate-drawer,
    .crate-drawer__close,
    .crate-drawer__pill,
    .crate-drawer__row {
      transition: none;
    }
  }
  `;
}

export function initStyles() {
  initDesign();

  let sheet = document.getElementById(STYLE_ID);
  if (!sheet) {
    sheet = document.createElement('style');
    sheet.id = STYLE_ID;
    document.head.appendChild(sheet);
  }
  sheet.textContent = featureCss();
}
