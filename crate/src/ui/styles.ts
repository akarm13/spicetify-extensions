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
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    padding: var(--crate-s1) var(--crate-s3) var(--crate-s1) var(--crate-s1);
    border-radius: var(--crate-r-md);
    background-color: var(--crate-surface-card);
  }

  /* The text block takes the slack, which pushes Diaton's values to the card's right edge while
     keeping artwork and text together on the left. */
  .crate-np-info {
    flex: 1 1 88px;
    min-width: 64px;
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
    flex: 0 1 auto;
    min-width: 0;
    margin-inline-start: var(--crate-s2);
    margin-inline-end: var(--crate-s2);
    font-family: var(--crate-font);
  }
  .crate-np--left {
    margin-inline-start: var(--crate-s2);
    margin-inline-end: var(--crate-s2);
  }
  .crate-np-native-hidden {
    display: none !important;
  }
  .crate-np__key {
    display: flex;
    align-items: center;
  }
  /* Both dividers are one fixed-height line, centred. As borders they took the height of their own
     group, so the one beside plain text came out shorter than the one beside Next Up's badge. */
  .crate-np__meta::before,
  .crate-nextup::before {
    content: "";
    position: absolute;
    inset-inline-start: 0;
    top: 50%;
    width: 1px;
    height: var(--crate-fs-label);
    transform: translateY(-50%);
    background: var(--crate-border-strong);
  }
  .crate-np__meta {
    position: relative;
    padding-inline-start: var(--crate-s2);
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

  /* Next Up: divider, up-next icon, the next key as a small badge, a fit icon, muted words. */
  .crate-nextup {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: var(--crate-s1);
    padding-inline-start: var(--crate-s2);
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
  .crate-nextup__icon {
    display: inline-flex;
    flex: 0 0 auto;
    color: var(--crate-muted);
  }
  .crate-nextup__icon svg {
    display: block;
  }
  .crate-nextup--great .crate-nextup__icon--fit {
    color: var(--crate-status-ok);
  }
  /* A clash is a heads-up about the next track, so amber, never the error red. */
  .crate-nextup--clash .crate-nextup__icon--fit {
    color: var(--crate-status-warn);
  }
  .crate-nextup__word {
    font-weight: var(--crate-fw-regular);
    color: var(--crate-muted);
    white-space: nowrap;
  }
  @container now-playing-bar-left-container (max-width: 460px) {
    .crate-nextup__word {
      display: none;
    }
  }
  @container now-playing-bar-left-container (max-width: 370px) {
    .crate-np__meta {
      display: none;
    }
  }
  @container now-playing-bar-left-container (max-width: 300px) {
    .crate-nextup {
      display: none;
    }
  }
  @media (max-width: 1480px) {
    .crate-nextup__word {
      display: none;
    }
  }
  @media (max-width: 1180px) {
    .crate-np__meta {
      display: none;
    }
  }
  @media (max-width: 960px) {
    .crate-nextup {
      display: none;
    }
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
    -webkit-app-region: no-drag;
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
  }
  .crate-popover__heading {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .crate-popover__title {
    font-size: var(--crate-fs-label);
    font-weight: var(--crate-fw-bold);
    letter-spacing: -0.01em;
    line-height: 1.25;
  }
  .crate-popover__sub {
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
    font-variant-numeric: tabular-nums;
    line-height: 1.35;
  }

  /* Scale: a one-octave keyboard with the notes lit in the key's colour. */
  .crate-popover__scale {
    margin-top: var(--crate-s3);
  }
  .crate-popover__keys {
    display: block;
    width: 100%;
    height: auto;
  }
  .crate-popover__key {
    fill: var(--crate-text);
    stroke: var(--crate-surface);
  }
  /* Keys outside the scale recede, so the shape of the scale shows even before the dots. */
  .crate-popover__key--off {
    fill: var(--crate-muted);
    opacity: 0.45;
  }
  .crate-popover__black {
    fill: var(--crate-surface-sunken);
    stroke: var(--crate-surface);
  }
  .crate-popover__dot {
    fill: var(--crate-muted);
  }
  .crate-popover__dot--tonic {
    stroke: var(--crate-ink-on-text);
    stroke-width: 1.5;
  }
  .crate-popover__notes-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--crate-s2);
    margin-top: var(--crate-s1);
  }
  .crate-popover__notes {
    color: var(--crate-muted);
    font-size: var(--crate-fs-body);
    letter-spacing: 0.02em;
    word-spacing: 0.2em;
    white-space: pre;
  }
  .crate-btn--done {
    color: var(--crate-status-ok);
  }

  /* Neighbours on the wheel, each named by its move. */
  .crate-popover__section {
    margin-top: var(--crate-s3);
    margin-bottom: var(--crate-s1);
    color: var(--crate-muted);
    font-size: var(--crate-fs-micro);
    font-weight: var(--crate-fw-bold);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .crate-popover__moves {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2px var(--crate-s1);
    margin: 0 calc(var(--crate-s1) * -1);
  }
  .crate-popover__move {
    display: flex;
    align-items: center;
    gap: var(--crate-s2);
    min-width: 0;
    padding: var(--crate-s1);
    border: 0;
    border-radius: var(--crate-r-sm);
    background: transparent;
    color: var(--crate-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .crate-popover__move:hover,
  .crate-popover__move:focus-visible {
    background: var(--crate-hover);
  }
  .crate-popover__move:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: -2px;
  }
  .crate-popover__move .crate-chip {
    min-width: var(--crate-chip-code-w);
  }
  .crate-popover__move-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.25;
  }
  .crate-popover__move-name {
    font-size: var(--crate-fs-body);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .crate-popover__move-kind {
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
  }

  .crate-popover__actions {
    display: flex;
    align-items: center;
    gap: var(--crate-s2);
    margin-top: var(--crate-s3);
  }
  .crate-popover__actions .crate-btn {
    flex: 1 1 auto;
    gap: var(--crate-s1);
    min-height: var(--crate-btn-h-sm);
    padding: 0 var(--crate-s2);
    font-size: var(--crate-fs-body);
  }
  .crate-popover__note {
    display: flex;
    align-items: center;
    gap: var(--crate-s1);
    margin-top: var(--crate-s3);
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
    line-height: 1.4;
  }
  .crate-popover__note svg {
    flex: 0 0 auto;
  }
  .crate-popover__disagree {
    margin-top: var(--crate-s1);
    color: var(--crate-status-warn);
    font-size: var(--crate-fs-small);
    line-height: 1.4;
  }

  /* --- key confidence --------------------------------------------------------- */

  /* The "?" on a badge whose two analyses disagree. It is text in the badge's own ink, so it works
     in every badge style and theme; regular weight keeps it a footnote to the key, not part of it. */
  .crate-chip__mark {
    font-weight: var(--crate-fw-regular);
  }
  /* The dot badge spaces its dot from its label with a gap, which would push the mark away too. */
  .crate-chip--dot .crate-chip__mark {
    margin-inline-start: calc(-1 * var(--crate-s1));
  }
  /* The popover's note can run to two sentences: what the other analysis says about the key, then
     about the tempo. One under the other, beside the icon. */
  .crate-popover__note-lines {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  /* A real disagreement is the one note worth reading, so it takes the text colour. The words say
     what is wrong; the colour only stops it being skimmed past. */
  .crate-popover__note--uncertain {
    color: var(--crate-text);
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
  /* --- settings: status ------------------------------------------------------ */

  /* Each line is a sentence that stands on its own; the mark and its colour only repeat it. */
  .crate-health {
    margin-top: var(--crate-s2);
    padding: var(--crate-s3);
    border: 1px solid var(--crate-border);
    border-radius: var(--crate-r-md);
    background: var(--crate-surface-sunken);
    font-family: var(--crate-font);
  }
  .crate-health__line {
    display: flex;
    align-items: baseline;
    gap: var(--crate-s2);
    padding: var(--crate-s1) 0;
    font-size: var(--crate-fs-body);
    line-height: 1.4;
    color: var(--crate-text);
  }
  .crate-health__mark {
    width: 1em;
    flex: 0 0 auto;
    text-align: center;
    font-weight: var(--crate-fw-bold);
    color: var(--crate-muted);
  }
  .crate-health__line--ok .crate-health__mark {
    color: var(--crate-status-ok);
  }
  .crate-health__line--warn .crate-health__mark {
    color: var(--crate-status-warn);
  }
  .crate-health__line--err .crate-health__mark {
    color: var(--crate-status-err);
  }
  .crate-health__actions {
    display: flex;
    gap: var(--crate-s2);
    margin-top: var(--crate-s2);
  }
  .crate-health .crate-btn {
    min-height: var(--crate-btn-h-sm);
    padding: 0 var(--crate-s2);
    font-size: var(--crate-fs-body);
  }
  .crate-health__text {
    display: block;
    margin: var(--crate-s2) 0 0;
  }
  .crate-health__text[hidden] {
    display: none;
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
    overflow-x: hidden;
    -webkit-app-region: no-drag;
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
  /* The panel takes focus when it opens only as a starting point for Tab; it is not a control. */
  .crate-drawer:focus {
    outline: none;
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
  .crate-drawer__heading {
    flex: 1 1 auto;
    min-width: 0;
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
  /* Set, direction and suggestions read as three parts, each with room above its label. */
  .crate-drawer__section + .crate-drawer__section {
    margin-top: var(--crate-s4);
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
  .crate-drawer__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--crate-s2);
  }
  /* Section labels: the drawer's three parts read as set, direction, suggestions. */
  .crate-drawer__label {
    color: var(--crate-muted);
    font-size: var(--crate-fs-micro);
    font-weight: var(--crate-fw-bold);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .crate-btn--small {
    min-height: var(--crate-btn-h-sm);
    padding: 0 var(--crate-s2);
    font-size: var(--crate-fs-small);
  }

  /* Title over artist, as Spotify's own rows show a track. */
  .crate-track {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.3;
  }
  .crate-track__title,
  .crate-track__sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .crate-track__title {
    color: var(--crate-text);
    font-size: var(--crate-fs-body);
  }
  .crate-track__sub {
    display: flex;
    align-items: center;
    gap: var(--crate-s1);
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
  }
  .crate-track__artist {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Suggestions: key, track, an aligned stats column, then quiet actions. */
  /* The artist gives way first; the move only truncates once the artist is gone. */
  .crate-suggest__move {
    display: inline-flex;
    flex: 0 1 auto;
    align-items: center;
    gap: 3px;
    min-width: 0;
    color: var(--crate-text);
  }
  .crate-suggest__move > span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .crate-suggest__move + .crate-track__artist {
    flex: 0 1000 auto;
  }
  .crate-suggest__move + .crate-track__artist::before {
    content: "· ";
    color: var(--crate-muted);
  }
  .crate-suggest__fit {
    display: inline-flex;
    color: var(--crate-muted);
  }
  .crate-suggest__fit svg {
    width: 12px;
    height: 12px;
  }
  .crate-suggest__fit--great {
    color: var(--crate-status-ok);
  }
  .crate-suggest__fit--clash {
    color: var(--crate-status-warn);
  }
  .crate-suggest__stats {
    display: flex;
    flex: 0 0 auto;
    flex-direction: column;
    align-items: flex-end;
    min-width: 58px;
    font-variant-numeric: tabular-nums;
    line-height: 1.3;
  }
  .crate-suggest__bpm {
    color: var(--crate-text);
    font-size: var(--crate-fs-small);
  }
  .crate-suggest__pitch {
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
  }
  .crate-suggest__add:hover,
  .crate-suggest__add:focus-visible {
    color: var(--crate-status-ok);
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
  .crate-drawer__leftout {
    padding: var(--crate-s2) var(--crate-s3);
    color: var(--crate-muted);
    font-size: var(--crate-fs-label);
    line-height: 1.5;
  }
  .crate-drawer__leftout-summary {
    cursor: pointer;
  }
  .crate-drawer__leftout-list {
    margin: var(--crate-s1) 0 0;
    padding-left: var(--crate-s4);
  }
  .crate-drawer__empty {
    padding: var(--crate-s6) var(--crate-s3);
    text-align: center;
    color: var(--crate-muted);
    font-size: var(--crate-fs-label);
    line-height: 1.5;
  }

  /* Set planner: editable rows. A row's tools take the place of its BPM while it is hovered or
     holds focus, so the title keeps its width the rest of the time; what holds a row in place
     (start, end, lock) stays visible as a flag. A drag marks its row and the edge it will land on. */
  .crate-plan__row {
    user-select: none;
  }
  .crate-plan__row--dragging {
    background: var(--crate-press);
    cursor: grabbing;
  }
  .crate-plan__row--drop-before {
    box-shadow: 0 -2px 0 var(--crate-accent);
  }
  .crate-plan__row--drop-after {
    box-shadow: 0 2px 0 var(--crate-accent);
  }
  .crate-plan__flag {
    display: inline-flex;
    flex: 0 0 auto;
    color: var(--crate-muted);
    font-size: var(--crate-fs-micro);
    font-weight: var(--crate-fw-bold);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .crate-plan__flag:empty,
  .crate-plan__tools,
  .crate-plan__row:hover > .crate-picker__meta,
  .crate-plan__row:focus-within > .crate-picker__meta {
    display: none;
  }
  .crate-plan__row:hover > .crate-plan__tools,
  .crate-plan__row:focus-within > .crate-plan__tools {
    display: inline-flex;
  }
  .crate-plan__tool[aria-pressed="true"] {
    color: var(--crate-accent);
  }
  .crate-plan__notice,
  .crate-source__line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--crate-s3);
    color: var(--crate-muted);
    font-size: var(--crate-fs-body);
    line-height: 1.5;
  }
  .crate-plan__notice {
    padding: var(--crate-s2) var(--crate-s3);
    border-radius: var(--crate-r-md);
    background: var(--crate-surface-field);
  }
  .crate-plan__notice > .crate-btn,
  .crate-source__line > .crate-btn {
    flex: 0 0 auto;
  }
  /* Set builder: where suggestions come from. */
  .crate-source__select {
    width: 100%;
    min-height: var(--crate-btn-h);
    padding: 0 var(--crate-s3);
    border: 0;
    border-radius: var(--crate-r-md);
    background: var(--crate-surface-field);
    color: var(--crate-text);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
    cursor: pointer;
  }
  .crate-source__select:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: 2px;
  }
  .crate-source__line > .crate-picker__meta {
    white-space: normal;
  }
  .crate-source__note {
    margin: 0;
    color: var(--crate-muted);
    font-size: var(--crate-fs-body);
    line-height: 1.5;
  }

  /* Set planner: arc glyphs, compact Options disclosure, segmented controls, and footer bars. */
  .crate-plan__arc-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
    line-height: 1;
  }
  .crate-plan__options-toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--crate-s2);
    width: 100%;
    min-height: var(--crate-btn-h-sm);
    padding: var(--crate-s1) var(--crate-s3);
    border: 1px solid var(--crate-border);
    border-radius: var(--crate-r-md);
    background: var(--crate-surface-field);
    color: var(--crate-text);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-body);
    font-weight: var(--crate-fw-medium);
    text-align: left;
    cursor: pointer;
    transition: background-color var(--crate-dur) var(--crate-ease),
      border-color var(--crate-dur) var(--crate-ease);
  }
  .crate-plan__options-toggle:hover {
    background: var(--crate-hover-strong);
  }
  .crate-plan__options-toggle:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: 2px;
  }
  .crate-plan__options-left {
    display: flex;
    align-items: center;
    gap: var(--crate-s2);
    min-width: 0;
    overflow: hidden;
  }
  .crate-plan__options-title {
    flex: 0 0 auto;
    font-weight: var(--crate-fw-bold);
  }
  .crate-plan__options-summary {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
  }
  .crate-plan__options-chevron {
    flex: 0 0 auto;
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
  }
  .crate-plan__options-panel {
    display: flex;
    flex-direction: column;
    gap: var(--crate-s2);
    padding: var(--crate-s2) var(--crate-s3);
    border: 1px solid var(--crate-border);
    border-radius: var(--crate-r-md);
    background: var(--crate-surface-card);
  }
  .crate-plan__options-panel[hidden] {
    display: none;
  }
  .crate-plan__option-group {
    display: flex;
    flex-direction: column;
    gap: var(--crate-s1);
  }
  .crate-plan__option-label {
    color: var(--crate-muted);
    font-size: var(--crate-fs-micro);
    font-weight: var(--crate-fw-bold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .crate-plan__segmented {
    display: flex;
    flex-wrap: nowrap;
    gap: 2px;
    padding: 2px;
    border-radius: var(--crate-r-md);
    background: var(--crate-surface-segmented);
  }
  .crate-plan__seg-btn {
    flex: 1 1 auto;
    min-width: 0;
    min-height: var(--crate-btn-h-sm);
    padding: 0 var(--crate-s2);
    border: 0;
    border-radius: var(--crate-r-sm);
    background: transparent;
    color: var(--crate-muted);
    font-family: var(--crate-font);
    font-size: var(--crate-fs-small);
    font-weight: var(--crate-fw-medium);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
    transition: background-color var(--crate-dur) var(--crate-ease),
      color var(--crate-dur) var(--crate-ease);
  }
  .crate-plan__seg-btn:hover:not(:disabled) {
    background: var(--crate-hover);
    color: var(--crate-text);
  }
  .crate-plan__seg-btn--active {
    background: var(--crate-text);
    color: var(--crate-ink-on-text);
    font-weight: var(--crate-fw-bold);
  }
  .crate-plan__seg-btn--active:hover:not(:disabled) {
    background: var(--crate-text);
    color: var(--crate-ink-on-text);
  }
  .crate-plan__seg-btn:disabled {
    opacity: var(--crate-dim-opacity);
    cursor: not-allowed;
  }
  .crate-plan__seg-btn:focus-visible {
    outline: 2px solid var(--crate-text);
    outline-offset: 1px;
  }
  .crate-plan__option-note {
    margin: 0;
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
    line-height: 1.4;
  }
  .crate-plan__foot {
    display: flex;
    flex-direction: column;
    gap: var(--crate-s2);
    width: 100%;
  }
  .crate-plan__foot > .crate-drawer__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--crate-s2);
    width: 100%;
  }
  .crate-plan__reorder-bar {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--crate-s2);
    padding: var(--crate-s2) var(--crate-s3);
    border: 1px solid var(--crate-border);
    border-radius: var(--crate-r-md);
    background: var(--crate-surface-field);
    color: var(--crate-text);
    font-size: var(--crate-fs-body);
    line-height: 1.4;
  }
  .crate-plan__dl-status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--crate-s2);
    padding: var(--crate-s2) var(--crate-s3);
    border: 1px solid var(--crate-border);
    border-radius: var(--crate-r-md);
    background: var(--crate-surface-field);
    color: var(--crate-text);
    font-size: var(--crate-fs-body);
    line-height: 1.4;
  }
  .crate-plan__reorder-text {
    min-width: 0;
  }
  .crate-plan__reorder-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--crate-s2);
  }
  .crate-plan__dl-body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1 1 auto;
  }
  .crate-plan__dl-counts {
    color: var(--crate-text);
    font-size: var(--crate-fs-body);
    font-weight: var(--crate-fw-bold);
    font-variant-numeric: tabular-nums;
  }
  .crate-plan__dl-detail {
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* --- floating download progress pill --------------------------------------- */

  .crate-dl-pill {
    position: fixed;
    right: var(--crate-s4);
    bottom: var(--crate-pill-bottom);
    z-index: var(--crate-z-pill);
    -webkit-app-region: no-drag;
    display: flex;
    align-items: center;
    gap: var(--crate-s3);
    max-width: min(360px, calc(100vw - var(--crate-s6)));
    padding: var(--crate-s2) var(--crate-s3);
    border: 1px solid var(--crate-border-strong);
    border-radius: var(--crate-r-lg);
    background: var(--crate-surface);
    color: var(--crate-text);
    box-shadow: var(--crate-shadow-2);
    font-family: var(--crate-font);
    transition: opacity var(--crate-dur) var(--crate-ease),
      transform var(--crate-dur) var(--crate-ease);
  }
  .crate-dl-pill[hidden] {
    display: none;
  }
  .crate-dl-pill__body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1 1 auto;
  }
  .crate-dl-pill__counts {
    color: var(--crate-text);
    font-size: var(--crate-fs-body);
    font-weight: var(--crate-fw-bold);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .crate-dl-pill__detail {
    color: var(--crate-muted);
    font-size: var(--crate-fs-small);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .crate-dl-pill__cancel {
    flex: 0 0 auto;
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
    .crate-drawer__row,
    .crate-plan__options-toggle,
    .crate-plan__seg-btn,
    .crate-dl-pill {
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
