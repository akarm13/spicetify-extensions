/* Diaton v2.0.0 — https://github.com/akarm13/diaton | MIT */
(()=>{function m(e,t,n){let r=document.createElement(e);return t&&(r.className=t),n!=null&&(r.textContent=n),r}function $a(e,t){let n=null,r=(...o)=>{n!==null&&clearTimeout(n),n=setTimeout(()=>{n=null,e(...o)},t)};return r.cancel=()=>{n!==null&&(clearTimeout(n),n=null)},r}var Gs=`/* --- tracklist column ------------------------------------------------------- */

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
  min-width: 0;
  overflow: hidden;
  padding: 0 var(--crate-col-px);
  flex-shrink: 0;
}
.crateHeaderCol .crateheader {
  display: block;
  min-width: 0;
  max-width: 100%;
  padding-inline-end: var(--crate-s2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.crateHeaderCol[data-filter-active='true'] {
  cursor: pointer;
}
.crateHeaderCol[data-filter-active='true'] .crateheader,
.crateHeaderCol[title] .crateheader {
  color: var(--crate-text);
}
.crateHeaderCol[data-filter-active='true']:hover .crateheader {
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
  content: '';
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
  flex: 1 1 96px;
  min-width: 72px;
}
.crate-np-info > * {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Key, tempo, and Next Up fit in one balanced inline readout with breathing room before the
     Save/Like button. Clipped strictly inside its own flex box so text never bleeds over (+). */
.crate-np {
  display: inline-flex;
  align-items: center;
  gap: var(--crate-s2);
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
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
  content: '';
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
  min-width: 0;
  overflow: hidden;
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
  overflow: hidden;
  text-overflow: ellipsis;
}
@container now-playing-bar-left-container (max-width: 540px) {
  .crate-nextup__word {
    display: none;
  }
}
@container now-playing-bar-left-container (max-width: 440px) {
  .crate-np__meta {
    display: none;
  }
}
@container now-playing-bar-left-container (max-width: 340px) {
  .crate-nextup {
    display: none;
  }
}
@media (max-width: 1620px) {
  .crate-nextup__word {
    display: none;
  }
}
@media (max-width: 1260px) {
  .crate-np__meta {
    display: none;
  }
}
@media (max-width: 980px) {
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
  max-height: calc(100vh - var(--crate-s4));
  overflow-y: auto;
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
  from {
    opacity: 0;
    transform: translateY(-2px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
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
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.crate-animate {
  animation: crateFadeIn var(--crate-dur) var(--crate-ease) both;
}

/* --- settings tabs, live preview & dependent rows -------------------------- */

.crate-tabs {
  display: flex;
  gap: 2px;
  padding: 3px;
  margin-bottom: var(--crate-s4);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-segmented);
  font-family: var(--crate-font);
}
.crate-tab {
  flex: 1 1 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--crate-s1);
  min-height: var(--crate-btn-h);
  padding: 0 var(--crate-s3);
  border: 0;
  border-radius: var(--crate-r-sm);
  background: transparent;
  color: var(--crate-muted);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-medium);
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color var(--crate-dur) var(--crate-ease),
    color var(--crate-dur) var(--crate-ease);
}
.crate-tab:hover {
  color: var(--crate-text);
}
.crate-tab[aria-selected='true'] {
  background: var(--crate-text);
  color: var(--crate-ink-on-text);
  font-weight: var(--crate-fw-bold);
}
.crate-tab:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
}
.crate-tab__dot {
  width: 6px;
  height: 6px;
  border-radius: var(--crate-r-pill);
  background: var(--crate-status-warn);
  flex: 0 0 auto;
}
.crate-tab__dot--err {
  background: var(--crate-status-err);
}
.crate-tab-panel[hidden] {
  display: none;
}
.crate-preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s3);
  padding: var(--crate-s3);
  margin-bottom: var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-sunken);
  font-family: var(--crate-font);
}
.crate-preview__track {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}
.crate-preview__title {
  color: var(--crate-text);
  font-size: var(--crate-fs-label);
  font-weight: var(--crate-fw-medium);
}
.crate-preview__artist {
  color: var(--crate-muted);
  font-size: var(--crate-fs-body);
}
.crate-preview__cell {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--crate-s1);
  flex: 0 0 auto;
}
.crate-row--disabled {
  opacity: var(--crate-dim-opacity);
  pointer-events: none;
}
.crate-health-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s2);
  padding: var(--crate-s2) var(--crate-s3);
  margin-bottom: var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-sunken);
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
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
  content: '\\25B8';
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
     title used to be cut off mid-letter ("Sodium Nights \u2014 H"). The text takes the slack and ends in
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
  transition:
    transform var(--crate-dur) var(--crate-ease),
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
  transition:
    background-color var(--crate-dur) var(--crate-ease),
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
  transition:
    background-color var(--crate-dur) var(--crate-ease),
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
  content: '\xB7 ';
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

/* Set planner: editable rows. Row tools overlay the right edge on hover/focus so the track title
     never shifts width as you scan down the list; what holds a row in place (start, end, lock)
     stays visible as a flag. A drag marks its row and the edge it will land on. */
.crate-plan__row {
  position: relative;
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
.crate-plan__flag:empty {
  display: none;
}
.crate-plan__tools {
  position: absolute;
  inset-inline-end: var(--crate-s2);
  top: 50%;
  transform: translateY(-50%);
  padding-inline-start: var(--crate-s2);
  border-radius: var(--crate-r-sm);
  background: var(--crate-surface);
  box-shadow: -8px 0 10px var(--crate-surface);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--crate-dur) var(--crate-ease);
}
.crate-plan__row:hover > .crate-picker__meta,
.crate-plan__row:focus-within > .crate-picker__meta {
  opacity: 0;
}
.crate-plan__row:hover > .crate-plan__tools,
.crate-plan__row:focus-within > .crate-plan__tools {
  opacity: 1;
  pointer-events: auto;
}
.crate-plan__tool[aria-pressed='true'] {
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
  transition:
    background-color var(--crate-dur) var(--crate-ease),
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
  transition:
    background-color var(--crate-dur) var(--crate-ease),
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
  transition:
    opacity var(--crate-dur) var(--crate-ease),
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
  .crate-plan__tools,
  .crate-tab,
  .crate-dl-pill {
    transition: none;
  }
}
`;var Ys=`:root {
  /* Type: inherit Spotify's current Encore font stack first, falling back to legacy CircularSp */
  --crate-font: var(
    --encore-body-font-stack,
    var(
      --font-family,
      SpotifyMixUI,
      CircularSp,
      -apple-system,
      BlinkMacSystemFont,
      'Segoe UI',
      Roboto,
      sans-serif
    )
  );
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
  /* Fits the widest compact label ("12A", "C\u266Fm") so badges in a list share one width. */
  --crate-chip-code-w: 42px;
  --crate-chip-px: 6px;
  --crate-btn-h: 32px;
  --crate-btn-h-sm: 28px;
  --crate-row-h: 44px;
  --crate-row-h-lg: 48px;
  --crate-popover-min-w: 232px;
  --crate-popover-max-w: 288px;
  --crate-drawer-width: 400px;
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
`;var Xs=`.crate-chip {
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
       both sides, dark ink on a dark row: "F\u266Fm (12A)" reads as "#m (12A". */
  flex-shrink: 0;
}
.crate-chip[data-camelot],
.crate-chip[role='button'] {
  cursor: pointer;
  user-select: none;
  transition:
    transform var(--crate-dur) var(--crate-ease),
    filter var(--crate-dur) var(--crate-ease),
    box-shadow var(--crate-dur) var(--crate-ease);
}
.crate-chip[data-camelot]:hover,
.crate-chip[role='button']:hover {
  filter: brightness(1.06);
}
.crate-chip[data-camelot]:active,
.crate-chip[role='button']:active {
  transform: scale(0.96);
}
.crate-chip[aria-pressed='true'] {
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
  content: '';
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
  transition:
    background-color var(--crate-dur) var(--crate-ease),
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
  transition:
    border-color var(--crate-dur) var(--crate-ease),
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
  transition:
    background-color var(--crate-dur) var(--crate-ease),
    color var(--crate-dur) var(--crate-ease);
}
.crate-segmented__item:hover {
  color: var(--crate-text);
}
.crate-segmented__item[aria-checked='true'] {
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
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: var(--crate-r-pill);
  background: var(--crate-switch-knob);
  transition: transform var(--crate-dur) var(--crate-ease);
}
.crate-switch[aria-checked='true'] {
  background: var(--crate-accent);
}
.crate-switch[aria-checked='true']::after {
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
`;var Qs="crate-tokens",op={"1A":"#7beed1","2A":"#97f1a2","3A":"#b2f288","4A":"#e4e4aa","5A":"#fac6b0","6A":"#f9b2be","7A":"#f8b2cf","8A":"#efb4ee","9A":"#e4b6fa","10A":"#c6d1fb","11A":"#a4e6f8","12A":"#5eeeed","1B":"#1aeac5","2B":"#3dec83","3B":"#87f04e","4B":"#dfca75","5B":"#f6a081","6B":"#f68997","7B":"#f582b3","8B":"#ea82d8","9B":"#cd90f4","10B":"#9fb7f4","11B":"#54d8f2","12B":"#1ce7e5"};function nc(e){let t=String(e??"").trim(),n=/^#([0-9a-f]{6})$/i.exec(t);if(!n)return null;let r=parseInt(n[1],16);return[r>>16&255,r>>8&255,r&255]}function Zs(e,t){let n=nc(e);return n?`rgba(${n[0]}, ${n[1]}, ${n[2]}, ${t})`:`rgba(255, 255, 255, ${t})`}function Js(e){let t=nc(e);if(!t)return 0;let[n,r,o]=t.map(i=>{let a=i/255;return a<=.03928?a/12.92:((a+.055)/1.055)**2.4});return .2126*n+.7152*r+.0722*o}function Fa(e,t){let n=Js(e),r=Js(t),[o,i]=n>=r?[n,r]:[r,n];return(o+.05)/(i+.05)}var ec="#0a0a0a",tc="#ffffff";function ap(e){return Fa(ec,e)>=Fa(tc,e)?ec:tc}function so(e){let t=op[String(e??"").toUpperCase()];if(!t)return null;let n=ap(t);return{fill:t,ink:n,contrast:Fa(n,t),tint:Zs(t,.16),edge:Zs(t,.45)}}function ip(){return Ys}function sp(){return Xs}function rc(){let e=document.getElementById(Qs);e||(e=document.createElement("style"),e.id=Qs,document.head.appendChild(e)),e.textContent=ip()+`
`+sp()}var oc="crate-styles";function cp(){return Gs}function ac(){rc();let e=document.getElementById(oc);e||(e=document.createElement("style"),e.id=oc,document.head.appendChild(e)),e.textContent=cp()}var Ot=Math.min,Ze=Math.max,_r=Math.round,kr=Math.floor,dt=e=>({x:e,y:e}),lp={left:"right",right:"left",bottom:"top",top:"bottom"};function cc(e,t,n){return Ze(e,Ot(t,n))}function $n(e,t){return typeof e=="function"?e(t):e}function $t(e){return e.split("-")[0]}function Fn(e){return e.split("-")[1]}function Ba(e){return e==="x"?"y":"x"}function Ua(e){return e==="y"?"height":"width"}function ft(e){let t=e[0];return t==="t"||t==="b"?"y":"x"}function Ha(e){return Ba(ft(e))}function lc(e,t,n){n===void 0&&(n=!1);let r=Fn(e),o=Ha(e),i=Ua(o),a=o==="x"?r===(n?"end":"start")?"right":"left":r==="start"?"bottom":"top";return t.reference[i]>t.floating[i]&&(a=xr(a)),[a,xr(a)]}function uc(e){let t=xr(e);return[co(e),t,co(t)]}function co(e){return e.includes("start")?e.replace("start","end"):e.replace("end","start")}var ic=["left","right"],sc=["right","left"],up=["top","bottom"],dp=["bottom","top"];function fp(e,t,n){switch(e){case"top":case"bottom":return n?t?sc:ic:t?ic:sc;case"left":case"right":return t?up:dp;default:return[]}}function dc(e,t,n,r){let o=Fn(e),i=fp($t(e),n==="start",r);return o&&(i=i.map(a=>a+"-"+o),t&&(i=i.concat(i.map(co)))),i}function xr(e){let t=$t(e);return lp[t]+e.slice(t.length)}function pp(e){var t,n,r,o;return{top:(t=e.top)!=null?t:0,right:(n=e.right)!=null?n:0,bottom:(r=e.bottom)!=null?r:0,left:(o=e.left)!=null?o:0}}function fc(e){return typeof e!="number"?pp(e):{top:e,right:e,bottom:e,left:e}}function an(e){let{x:t,y:n,width:r,height:o}=e;return{width:r,height:o,top:n,left:t,right:t+r,bottom:n+o,x:t,y:n}}function pc(e,t,n){let{reference:r,floating:o}=e,i=ft(t),a=Ha(t),s=Ua(a),c=$t(t),l=i==="y",u=r.x+r.width/2-o.width/2,p=r.y+r.height/2-o.height/2,d=r[s]/2-o[s]/2,f;switch(c){case"top":f={x:u,y:r.y-o.height};break;case"bottom":f={x:u,y:r.y+r.height};break;case"right":f={x:r.x+r.width,y:p};break;case"left":f={x:r.x-o.width,y:p};break;default:f={x:r.x,y:r.y}}let h=Fn(t);return h&&(f[a]+=d*(h==="end"?1:-1)*(n&&l?-1:1)),f}async function mc(e,t){var n;t===void 0&&(t={});let{x:r,y:o,platform:i,rects:a,elements:s,strategy:c}=e,{boundary:l="clippingAncestors",rootBoundary:u="viewport",elementContext:p="floating",altBoundary:d=!1,padding:f=0}=$n(t,e),h=fc(f),v=s[d?p==="floating"?"reference":"floating":p],b=an(await i.getClippingRect({element:(n=await(i.isElement==null?void 0:i.isElement(v)))==null||n?v:v.contextElement||await(i.getDocumentElement==null?void 0:i.getDocumentElement(s.floating)),boundary:l,rootBoundary:u,strategy:c})),T=p==="floating"?{x:r,y:o,width:a.floating.width,height:a.floating.height}:a.reference,x=await(i.getOffsetParent==null?void 0:i.getOffsetParent(s.floating)),S=await(i.isElement==null?void 0:i.isElement(x))&&await(i.getScale==null?void 0:i.getScale(x))||{x:1,y:1},C=an(i.convertOffsetParentRelativeRectToViewportRelativeRect?await i.convertOffsetParentRelativeRectToViewportRelativeRect({elements:s,rect:T,offsetParent:x,strategy:c}):T);return{top:(b.top-C.top+h.top)/S.y,bottom:(C.bottom-b.bottom+h.bottom)/S.y,left:(b.left-C.left+h.left)/S.x,right:(C.right-b.right+h.right)/S.x}}var mp=50,hc=async(e,t,n)=>{let{placement:r="bottom",strategy:o="absolute",middleware:i=[],platform:a}=n,s=a.detectOverflow?a:{...a,detectOverflow:mc},c=await(a.isRTL==null?void 0:a.isRTL(t)),l=await a.getElementRects({reference:e,floating:t,strategy:o}),{x:u,y:p}=pc(l,r,c),d=r,f=0,h={};for(let g=0;g<i.length;g++){let v=i[g];if(!v)continue;let{name:b,fn:T}=v,{x,y:S,data:C,reset:O}=await T({x:u,y:p,initialPlacement:r,placement:d,strategy:o,middlewareData:h,rects:l,platform:s,elements:{reference:e,floating:t}});u=x??u,p=S??p,h[b]={...h[b],...C},O&&f<mp&&(f++,typeof O=="object"&&(O.placement&&(d=O.placement),O.rects&&(l=O.rects===!0?await a.getElementRects({reference:e,floating:t,strategy:o}):O.rects),{x:u,y:p}=pc(l,d,c)),g=-1)}return{x:u,y:p,placement:d,strategy:o,middlewareData:h}};var gc=function(e){return e===void 0&&(e={}),{name:"flip",options:e,async fn(t){var n,r;let{placement:o,middlewareData:i,rects:a,initialPlacement:s,platform:c,elements:l}=t,{mainAxis:u=!0,crossAxis:p=!0,fallbackPlacements:d,fallbackStrategy:f="bestFit",fallbackAxisSideDirection:h="none",flipAlignment:g=!0,...v}=$n(e,t);if((n=i.arrow)!=null&&n.alignmentOffset)return{};let b=$t(o),T=ft(s),x=$t(s)===s,S=await(c.isRTL==null?void 0:c.isRTL(l.floating)),C=d||(x||!g?[xr(s)]:uc(s)),O=h!=="none";!d&&O&&C.push(...dc(s,g,h,S));let F=[s,...C],G=await c.detectOverflow(t,v),Q=[],Z=((r=i.flip)==null?void 0:r.overflows)||[];if(u&&Q.push(G[b]),p){let D=lc(o,a,S);Q.push(G[D[0]],G[D[1]])}if(Z=[...Z,{placement:o,overflows:Q}],!Q.every(D=>D<=0)){var le,q;let D=(((le=i.flip)==null?void 0:le.index)||0)+1,y=F[D];if(y&&(!(p==="alignment"?T!==ft(y):!1)||Z.every($=>ft($.placement)===T?$.overflows[0]>0:!0)))return{data:{index:D,overflows:Z},reset:{placement:y}};let w=(q=Z.filter(P=>P.overflows[0]<=0).sort((P,$)=>P.overflows[1]-$.overflows[1])[0])==null?void 0:q.placement;if(!w)switch(f){case"bestFit":{var z;let P=(z=Z.filter($=>{if(O){let B=ft($.placement);return B===T||B==="y"}return!0}).map($=>[$.placement,$.overflows.filter(B=>B>0).reduce((B,_)=>B+_,0)]).sort(($,B)=>$[1]-B[1])[0])==null?void 0:z[0];P&&(w=P);break}case"initialPlacement":w=s;break}if(o!==w)return{reset:{placement:w}}}return{}}}};var hp=new Set(["left","top"]);async function gp(e,t){let{placement:n,platform:r,elements:o}=e,i=await(r.isRTL==null?void 0:r.isRTL(o.floating)),a=$t(n),s=Fn(n),c=ft(n)==="y",l=hp.has(a)?-1:1,u=i&&c?-1:1,p=$n(t,e),{mainAxis:d,crossAxis:f,alignmentAxis:h}=typeof p=="number"?{mainAxis:p,crossAxis:0,alignmentAxis:null}:{mainAxis:p.mainAxis||0,crossAxis:p.crossAxis||0,alignmentAxis:p.alignmentAxis};return s&&typeof h=="number"&&(f=s==="end"?h*-1:h),c?{x:f*u,y:d*l}:{x:d*l,y:f*u}}var yc=function(e){return e===void 0&&(e=0),{name:"offset",options:e,async fn(t){var n,r;let{x:o,y:i,placement:a,middlewareData:s}=t,c=await gp(t,e);return a===((n=s.offset)==null?void 0:n.placement)&&(r=s.arrow)!=null&&r.alignmentOffset?{}:{x:o+c.x,y:i+c.y,data:{...c,placement:a}}}}},bc=function(e){return e===void 0&&(e={}),{name:"shift",options:e,async fn(t){let{x:n,y:r,placement:o,platform:i}=t,{mainAxis:a=!0,crossAxis:s=!1,limiter:c={fn:T=>{let{x,y:S}=T;return{x,y:S}}},...l}=$n(e,t),u={x:n,y:r},p=await i.detectOverflow(t,l),d=ft(o),f=Ba(d),h=u[f],g=u[d],v=(T,x)=>cc(x+p[T==="y"?"top":"left"],x,x-p[T==="y"?"bottom":"right"]);a&&(h=v(f,h)),s&&(g=v(d,g));let b=c.fn({...t,[f]:h,[d]:g});return{...b,data:{x:b.x-n,y:b.y-r,enabled:{[f]:a,[d]:s}}}}}};var wc=function(e){return e===void 0&&(e={}),{name:"size",options:e,async fn(t){let{placement:n,rects:r,platform:o,elements:i}=t,{apply:a=()=>{},...s}=$n(e,t),c=await o.detectOverflow(t,s),l=$t(n),u=Fn(n),p=ft(n)==="y",{width:d,height:f}=r.floating,h,g;l==="top"||l==="bottom"?(h=l,g=u===(await(o.isRTL==null?void 0:o.isRTL(i.floating))?"start":"end")?"left":"right"):(g=l,h=u==="end"?"top":"bottom");let v=f-c.top-c.bottom,b=d-c.left-c.right,T=Ot(f-c[h],v),x=Ot(d-c[g],b),S=t.middlewareData.shift,C=!S,O=T,F=x;S!=null&&S.enabled.x&&(F=b),S!=null&&S.enabled.y&&(O=v),C&&!u&&(p?F=d-2*Ze(c.left,c.right):O=f-2*Ze(c.top,c.bottom)),await a({...t,availableWidth:F,availableHeight:O});let G=await o.getDimensions(i.floating);return d!==G.width||f!==G.height?{reset:{rects:!0}}:{}}}};function lo(){return typeof window<"u"}function cn(e){return xc(e)?(e.nodeName||"").toLowerCase():"#document"}function De(e){var t;return(e==null||(t=e.ownerDocument)==null?void 0:t.defaultView)||window}function pt(e){var t;return(t=(xc(e)?e.ownerDocument:e.document)||window.document)==null?void 0:t.documentElement}function xc(e){return lo()?e instanceof Node||e instanceof De(e).Node:!1}function Je(e){return lo()?e instanceof Element||e instanceof De(e).Element:!1}function kt(e){return lo()?e instanceof HTMLElement||e instanceof De(e).HTMLElement:!1}function vc(e){return!lo()||typeof ShadowRoot>"u"?!1:e instanceof ShadowRoot||e instanceof De(e).ShadowRoot}function Sr(e){let{overflow:t,overflowX:n,overflowY:r,display:o}=et(e);return/auto|scroll|overlay|hidden|clip/.test(t+r+n)&&o!=="inline"&&o!=="contents"}function _c(e){return/^(table|td|th)$/.test(cn(e))}function Ar(e){try{if(e.matches(":popover-open"))return!0}catch{}try{return e.matches(":modal")}catch{return!1}}var yp=/transform|translate|scale|rotate|perspective|filter/,bp=/paint|layout|strict|content/,sn=e=>!!e&&e!=="none",Wa;function uo(e){let t=Je(e)?et(e):e;return sn(t.transform)||sn(t.translate)||sn(t.scale)||sn(t.rotate)||sn(t.perspective)||!fo()&&(sn(t.backdropFilter)||sn(t.filter))||yp.test(t.willChange||"")||bp.test(t.contain||"")}function kc(e){let t=Ft(e);for(;kt(t)&&!Un(t);){if(uo(t))return t;if(Ar(t))return null;t=Ft(t)}return null}function fo(){return Wa==null&&(Wa=typeof CSS<"u"&&CSS.supports&&CSS.supports("-webkit-backdrop-filter","none")),Wa}function Un(e){return/^(html|body|#document)$/.test(cn(e))}function et(e){return De(e).getComputedStyle(e)}function Cr(e){return Je(e)?{scrollLeft:e.scrollLeft,scrollTop:e.scrollTop}:{scrollLeft:e.scrollX,scrollTop:e.scrollY}}function Ft(e){if(cn(e)==="html")return e;let t=e.assignedSlot||e.parentNode||vc(e)&&e.host||pt(e);return vc(t)?t.host:t}function Sc(e){let t=Ft(e);return Un(t)?(e.ownerDocument||e).body:kt(t)&&Sr(t)?t:Sc(t)}function Bn(e,t,n){var r;t===void 0&&(t=[]),n===void 0&&(n=!0);let o=Sc(e),i=o===((r=e.ownerDocument)==null?void 0:r.body),a=De(o);if(i){let s=po(a);return t.concat(a,a.visualViewport||[],Sr(o)?o:[],s&&n?Bn(s):[])}else return t.concat(o,Bn(o,[],n))}function po(e){return e.parent&&Object.getPrototypeOf(e.parent)?e.frameElement:null}function Ec(e){let t=et(e),n=parseFloat(t.width)||0,r=parseFloat(t.height)||0,o=kt(e),i=o?e.offsetWidth:n,a=o?e.offsetHeight:r,s=_r(n)!==i||_r(r)!==a;return s&&(n=i,r=a),{width:n,height:r,$:s}}function ja(e){return Je(e)?e:e.contextElement}function Hn(e){let t=ja(e);if(!kt(t))return dt(1);let n=t.getBoundingClientRect(),{width:r,height:o,$:i}=Ec(t),a=(i?_r(n.width):n.width)/r,s=(i?_r(n.height):n.height)/o;return(!a||!Number.isFinite(a))&&(a=1),(!s||!Number.isFinite(s))&&(s=1),{x:a,y:s}}var wp=dt(0);function Tc(e){let t=De(e);return!fo()||!t.visualViewport?wp:{x:t.visualViewport.offsetLeft,y:t.visualViewport.offsetTop}}function vp(e,t,n){return t===void 0&&(t=!1),!!n&&t&&n===De(e)}function ln(e,t,n,r){t===void 0&&(t=!1),n===void 0&&(n=!1);let o=e.getBoundingClientRect(),i=ja(e),a=dt(1);t&&(r?Je(r)&&(a=Hn(r)):a=Hn(e));let s=vp(i,n,r)?Tc(i):dt(0),c=(o.left+s.x)/a.x,l=(o.top+s.y)/a.y,u=o.width/a.x,p=o.height/a.y;if(i&&r){let d=De(i),f=Je(r)?De(r):r,h=d,g=po(h);for(;g&&f!==h;){let v=Hn(g),b=g.getBoundingClientRect(),T=et(g),x=b.left+(g.clientLeft+parseFloat(T.paddingLeft))*v.x,S=b.top+(g.clientTop+parseFloat(T.paddingTop))*v.y;c*=v.x,l*=v.y,u*=v.x,p*=v.y,c+=x,l+=S,h=De(g),g=po(h)}}return an({width:u,height:p,x:c,y:l})}function mo(e,t){let n=Cr(e).scrollLeft;return t?t.left+n:ln(pt(e)).left+n}function Mc(e,t){let n=e.getBoundingClientRect(),r=n.left+t.scrollLeft-mo(e,n),o=n.top+t.scrollTop;return{x:r,y:o}}function xp(e){let{elements:t,rect:n,offsetParent:r,strategy:o}=e,i=o==="fixed",a=pt(r),s=t?Ar(t.floating):!1;if(r===a||s&&i)return n;let c={scrollLeft:0,scrollTop:0},l=dt(1),u=dt(0),p=kt(r);if((p||!i)&&((cn(r)!=="body"||Sr(a))&&(c=Cr(r)),p)){let f=ln(r);l=Hn(r),u.x=f.x+r.clientLeft,u.y=f.y+r.clientTop}let d=a&&!p&&!i?Mc(a,c):dt(0);return{width:n.width*l.x,height:n.height*l.y,x:n.x*l.x-c.scrollLeft*l.x+u.x+d.x,y:n.y*l.y-c.scrollTop*l.y+u.y+d.y}}function _p(e){return e.getClientRects?Array.from(e.getClientRects()):[]}function kp(e){let t=Cr(e),n=e.ownerDocument.body,r=Ze(e.scrollWidth,e.clientWidth,n.scrollWidth,n.clientWidth),o=Ze(e.scrollHeight,e.clientHeight,n.scrollHeight,n.clientHeight),i=-t.scrollLeft+mo(e),a=-t.scrollTop;return et(n).direction==="rtl"&&(i+=Ze(e.clientWidth,n.clientWidth)-r),{width:r,height:o,x:i,y:a}}var Sp=25;function Ap(e,t,n){n===void 0&&(n="viewport");let r=n==="layoutViewport",o=De(e),i=pt(e),a=o.visualViewport,s=i.clientWidth,c=i.clientHeight,l=0,u=0;if(a){let d=!fo()||t==="fixed";r?d||(l=-a.offsetLeft,u=-a.offsetTop):(s=a.width,c=a.height,d&&(l=a.offsetLeft,u=a.offsetTop))}if(mo(i)<=0){let d=i.ownerDocument,f=d.body,h=getComputedStyle(f),g=d.compatMode==="CSS1Compat"&&parseFloat(h.marginLeft)+parseFloat(h.marginRight)||0,v=Math.abs(i.clientWidth-f.clientWidth-g),b=getComputedStyle(i).scrollbarGutter==="stable both-edges"?v/2:v;b<=Sp&&(s-=b)}return{width:s,height:c,x:l,y:u}}function Cp(e,t){let n=ln(e,!0,t==="fixed"),r=n.top+e.clientTop,o=n.left+e.clientLeft,i=Hn(e),a=e.clientWidth*i.x,s=e.clientHeight*i.y,c=o*i.x,l=r*i.y;return{width:a,height:s,x:c,y:l}}function Ac(e,t,n){let r;if(t==="viewport"||t==="layoutViewport")r=Ap(e,n,t);else if(t==="document")r=kp(pt(e));else if(Je(t))r=Cp(t,n);else{let o=Tc(e);r={x:t.x-o.x,y:t.y-o.y,width:t.width,height:t.height}}return an(r)}function Ep(e,t){let n=t.get(e);if(n)return n;let r=Bn(e,[],!1).filter(s=>Je(s)&&cn(s)!=="body"),o=null,i=et(e).position==="fixed",a=i?Ft(e):e;for(;Je(a)&&!Un(a);){let s=et(a),c=uo(a),l=o?o.position:i?"fixed":"";!c&&(l==="fixed"||l==="absolute"&&s.position==="static")?r=r.filter(p=>p!==a):o=s,a=Ft(a)}return t.set(e,r),r}function Tp(e){let{element:t,boundary:n,rootBoundary:r,strategy:o}=e,a=[...n==="clippingAncestors"?Ar(t)?[]:Ep(t,this._c):[].concat(n),r],s=Ac(t,a[0],o),c=s.top,l=s.right,u=s.bottom,p=s.left;for(let d=1;d<a.length;d++){let f=Ac(t,a[d],o);c=Ze(f.top,c),l=Ot(f.right,l),u=Ot(f.bottom,u),p=Ze(f.left,p)}return{width:l-p,height:u-c,x:p,y:c}}function Mp(e){let{width:t,height:n}=Ec(e);return{width:t,height:n}}function Lp(e,t,n){let r=kt(t),o=pt(t),i=n==="fixed",a=ln(e,!0,i,t),s={scrollLeft:0,scrollTop:0},c=dt(0);if((r||!i)&&((cn(t)!=="body"||Sr(o))&&(s=Cr(t)),r)){let d=ln(t,!0,i,t);c.x=d.x+t.clientLeft,c.y=d.y+t.clientTop}!r&&o&&(c.x=mo(o));let l=o&&!r&&!i?Mc(o,s):dt(0),u=a.left+s.scrollLeft-c.x-l.x,p=a.top+s.scrollTop-c.y-l.y;return{x:u,y:p,width:a.width,height:a.height}}function za(e){return et(e).position==="static"}function Cc(e,t){if(!kt(e)||et(e).position==="fixed")return null;if(t)return t(e);let n=e.offsetParent;return pt(e)===n&&(n=n.ownerDocument.body),n}function Lc(e,t){let n=De(e);if(Ar(e))return n;if(!kt(e)){let o=Ft(e);for(;o&&!Un(o);){if(Je(o)&&!za(o))return o;o=Ft(o)}return n}let r=Cc(e,t);for(;r&&_c(r)&&za(r);)r=Cc(r,t);return r&&Un(r)&&za(r)&&!uo(r)?n:r||kc(e)||n}var Ip=async function(e){let t=this.getOffsetParent||Lc,n=this.getDimensions,r=await n(e.floating);return{reference:Lp(e.reference,await t(e.floating),e.strategy),floating:{x:0,y:0,width:r.width,height:r.height}}};function Dp(e){return et(e).direction==="rtl"}var Rp={convertOffsetParentRelativeRectToViewportRelativeRect:xp,getDocumentElement:pt,getClippingRect:Tp,getOffsetParent:Lc,getElementRects:Ip,getClientRects:_p,getDimensions:Mp,getScale:Hn,isElement:Je,isRTL:Dp};function Ic(e,t){return e.x===t.x&&e.y===t.y&&e.width===t.width&&e.height===t.height}function Np(e,t,n){let r=null,o,i=pt(e);function a(){var u;clearTimeout(o),(u=r)==null||u.disconnect(),r=null}function s(u,p){u===void 0&&(u=!1),p===void 0&&(p=1),a();let d=e.getBoundingClientRect(),{left:f,top:h,width:g,height:v}=d;if(u||t(),!g||!v)return;let b=kr(h),T=kr(i.clientWidth-(f+g)),x=kr(i.clientHeight-(h+v)),S=kr(f),O={rootMargin:-b+"px "+-T+"px "+-x+"px "+-S+"px",threshold:Ze(0,Ot(1,p))||1},F=!0;function G(Q){let Z=Q[0].intersectionRatio;if(!Ic(d,e.getBoundingClientRect()))return s();if(Z!==p){if(!F)return s();Z?s(!1,Z):o=setTimeout(()=>{s(!1,1e-7)},1e3)}F=!1}try{r=new IntersectionObserver(G,{...O,root:i.ownerDocument})}catch{r=new IntersectionObserver(G,O)}r.observe(e)}let c=De(e),l=()=>s(n);return c.addEventListener("resize",l),s(!0),()=>{c.removeEventListener("resize",l),a()}}function Dc(e,t,n,r){r===void 0&&(r={});let{ancestorScroll:o=!0,ancestorResize:i=!0,elementResize:a=typeof ResizeObserver=="function",layoutShift:s=typeof IntersectionObserver=="function",animationFrame:c=!1}=r,l=ja(e),u=o||i?[...l?Bn(l):[],...t?Bn(t):[]]:[];u.forEach(b=>{o&&b.addEventListener("scroll",n),i&&b.addEventListener("resize",n)});let p=l&&s?Np(l,n,i):null,d=-1,f=null;a&&(f=new ResizeObserver(b=>{let[T]=b;T&&T.target===l&&f&&t&&(f.unobserve(t),cancelAnimationFrame(d),d=requestAnimationFrame(()=>{var x;(x=f)==null||x.observe(t)})),n()}),l&&!c&&f.observe(l),t&&f.observe(t));let h,g=c?ln(e):null;c&&v();function v(){let b=ln(e);g&&!Ic(g,b)&&n(),g=b,h=requestAnimationFrame(v)}return n(),()=>{var b;u.forEach(T=>{o&&T.removeEventListener("scroll",n),i&&T.removeEventListener("resize",n)}),p?.(),(b=f)==null||b.disconnect(),f=null,c&&cancelAnimationFrame(h)}}var Rc=yc;var Nc=bc,Pc=gc,Oc=wc;var $c=(e,t,n)=>{let r=new Map,o=n??{},i={...Rp,...o.platform,_c:r};return hc(e,t,{...o,platform:i})};var Fc="crate-config",ze={playlist:!0,separateColumn:!0,columnWidth:170,nowPlaying:!0,nowPlayingLeft:!1,recommendations:!0,key:!0,camelot:!0,bpm:!0,popularity:!1,year:!1,energy:!1,danceability:!1,acousticness:!1,instrumentalness:!1,liveness:!1,loudness:!1,speechiness:!1,valence:!1,timeSignature:!1,keyPopover:!0,chipStyle:"filled",hideWithMixing:!0,keyConfidence:!0,pitchWindow:6,endpoint:"",token:"",downloadFormat:"flac",saveToDevice:!0,openInBrowser:!0},go=80,yo=400,Wn=[{value:"flac",label:"FLAC (Hi-Res / Max)",shortLabel:"FLAC",ext:"flac",needsFfmpeg:!1,hint:"Best lossless quality (up to 24-bit). Largest files; no ffmpeg needed."},{value:"flac16",label:"FLAC (16-bit CD)",shortLabel:"FLAC 16-bit",ext:"flac",needsFfmpeg:!1,hint:"16-bit/44.1 kHz CD-quality lossless. Smaller than Hi-Res; no ffmpeg needed."},{value:"aiff",label:"AIFF (16-bit CDJ)",shortLabel:"AIFF",ext:"aiff",needsFfmpeg:!0,hint:"16-bit/44.1 kHz AIFF for Pioneer/Rekordbox CDJs. Needs ffmpeg."},{value:"wav",label:"WAV (16-bit PCM)",shortLabel:"WAV",ext:"wav",needsFfmpeg:!0,hint:"Uncompressed 16-bit/44.1 kHz WAV for DAWs and CDJs. Needs ffmpeg."},{value:"mp3",label:"MP3 (320 kbps)",shortLabel:"MP3",ext:"mp3",needsFfmpeg:!0,hint:"320 kbps MP3. Plays everywhere with compact files. Needs ffmpeg."},{value:"m4a",label:"AAC / M4A (320 kbps)",shortLabel:"AAC (M4A)",ext:"m4a",needsFfmpeg:!1,hint:"320 kbps AAC straight from Tidal. Small files; no ffmpeg needed."}],tt=Object.fromEntries(Wn.map(e=>[e.value,e])),Pp=new Set(["filled","tinted","dot"]),Op=new Set(Wn.map(e=>e.value)),$p=new Set([0,3,6,8,10]),k={...ze},ho=1;function Bc(){return ho}function Uc(){return ho+=1,ho}typeof document<"u"&&typeof document.addEventListener=="function"&&document.addEventListener("crate-config-changed",()=>{ho+=1});function bo(e){let t=Math.round(Number(e));return Number.isFinite(t)?Math.min(yo,Math.max(go,t)):ze.columnWidth}function Fp(e){let t={...ze};if(e&&typeof e=="object"&&!Array.isArray(e))for(let n of Object.keys(ze)){if(!(n in e))continue;let r=typeof ze[n];r==="boolean"?typeof e[n]=="boolean"&&(t[n]=e[n]):r==="string"?typeof e[n]=="string"&&(t[n]=e[n]):t[n]=e[n]}return t.columnWidth=bo(t.columnWidth),t.endpoint=String(t.endpoint||"").trim().replace(/\/+$/,""),t.token=String(t.token||"").trim(),Pp.has(t.chipStyle)||(t.chipStyle=ze.chipStyle),Op.has(t.downloadFormat)||(t.downloadFormat=ze.downloadFormat),$p.has(Number(t.pitchWindow))?t.pitchWindow=Number(t.pitchWindow):t.pitchWindow=ze.pitchWindow,t}function Hc(){let e=null;try{e=JSON.parse(Spicetify?.LocalStorage?.get?.(Fc)||"null")}catch{e=null}let t=Fp(e);for(let n of Object.keys(k))delete k[n];return Object.assign(k,t),Uc(),k}function Er(){Uc();try{Spicetify?.LocalStorage?.set?.(Fc,JSON.stringify(k))}catch(e){console.warn("Diaton: failed to persist config",e)}}var Bp=["endpoint","token","downloadFormat","saveToDevice","openInBrowser"];function qa({keepBridge:e=!0}={}){let t=e?Object.fromEntries(Bp.map(n=>[n,k[n]])):{};for(let n of Object.keys(k))delete k[n];return Object.assign(k,ze,t),Er(),k}function Bt(){return!k.endpoint||!!k.token}var Up="crate-tracks",Ka="dj-info-idb",Ee="tracks",Ut="meta",wo="migrated-dj-info-idb";function un(e){return typeof e=="number"&&Number.isFinite(e)?Math.round(100*e):null}function Hp(e){if(e==null||e==="")return null;let t=Number(e);return Number.isFinite(t)?Math.round(10*t)/10:null}function Ya(e){if(typeof e!="number"||!Number.isFinite(e)||e<=0)return null;let t=Math.round(e*10)/10;return t>0?t:null}function Va(e){if(e==null)return"";let t=String(e).trim().split("-")[0];return/^\d{4}$/.test(t)?t:""}var vo=class{static fromQueries(t,n={}){return{v:6,source:"audio-features",fetchedAt:Date.now(),key:Number.isInteger(t.key)?t.key:-1,mode:t.mode===0||t.mode===1?t.mode:-1,tempo:Ya(t.tempo),energy:un(t.energy),danceability:un(t.danceability),acousticness:un(t.acousticness),instrumentalness:un(t.instrumentalness),liveness:un(t.liveness),loudness:Hp(t.loudness),speechiness:un(t.speechiness),valence:un(t.valence),time_signature:Number.isInteger(t.time_signature)&&t.time_signature>0?t.time_signature:null,popularity:Number.isFinite(n?.popularity)?n.popularity:void 0,release_date:Va(n?.release_date),isrc:n?.isrc??null,duration_ms:Number.isFinite(n?.duration_ms)&&n.duration_ms>0?n.duration_ms:null}}};function dn(e){return!!(e&&e.source==="none")}function _o(e,t=Date.now()){return dn(e)?!Number.isFinite(e.fetchedAt)||t-e.fetchedAt>=864e5:!1}var Tr=5e3,Ue=new Map,St=new Map,Ga=new Set;function xo(e,t,n){for(e.has(t)&&e.delete(t),e.set(t,n);e.size>Tr;){let r=e.keys().next().value;if(r===void 0)break;e.delete(r)}}function Wc(e,t){if(!e.has(t))return;let n=e.get(t);return(Tr<=32||e.size>=Math.floor(Tr*.75))&&(e.delete(t),e.set(t,n)),n}function Xa(e,t={}){if(!e)return;let n={v:6,source:"none",fetchedAt:Number.isFinite(t.fetchedAt)?t.fetchedAt:Date.now(),popularity:t.popularity,release_date:t.release_date??"",isrc:t.isrc??null,duration_ms:t.duration_ms??null};return xo(St,e,n),n}function zn(e,t=Date.now()){let n=Wc(St,e);return n?_o(n,t)?(St.delete(e),null):n:null}function Ht(e,t=Date.now()){return zn(e,t)!==null}var ie=new Proxy(Object.create(null),{get(e,t){if(typeof t=="string")return Wc(Ue,t)},set(e,t,n){return typeof t!="string"?!0:n==null?(Ue.delete(t),!0):(St.delete(t),xo(Ue,t,n),!0)},deleteProperty(e,t){return typeof t=="string"&&Ue.delete(t),!0},has(e,t){return typeof t=="string"&&Ue.has(t)},ownKeys(){return Array.from(Ue.keys())},getOwnPropertyDescriptor(e,t){if(!(typeof t!="string"||!Ue.has(t)))return{enumerable:!0,configurable:!0,writable:!0,value:Ue.get(t)}}});function ko(e){return typeof e=="function"&&Ga.add(e),()=>Ga.delete(e)}function zc(e,t,n){return new Promise((r,o)=>{if(typeof indexedDB>"u"){o(new Error("IndexedDB unavailable"));return}let i;try{i=t==null?indexedDB.open(e):indexedDB.open(e,t)}catch(a){o(a);return}n&&(i.onupgradeneeded=a=>{try{n(a.target.result,a)}catch(s){o(s)}}),i.onsuccess=a=>r(a.target.result),i.onerror=a=>o(a?.target?.error||a),i.onblocked=()=>o(new Error(`IndexedDB open blocked for ${e}`))})}async function mt(){if(typeof indexedDB>"u")return null;if(re.db)return re.db;try{return await re.init(),re.db}catch{return null}}var re={db:null,initPromise:null,reset:()=>{try{re.db?.close?.()}catch{}re.db=null,re.initPromise=null},isAvailable:async()=>await mt()!==null,init:()=>re.db?Promise.resolve():(re.initPromise||(re.initPromise=zc(Up,1,e=>{e.objectStoreNames.contains(Ee)||e.createObjectStore(Ee,{keyPath:"id"}),e.objectStoreNames.contains(Ut)||e.createObjectStore(Ut,{keyPath:"key"})}).then(e=>{re.db=e,e.onversionchange=()=>{try{e.close()}catch{}re.db=null,re.initPromise=null},e.onclose=()=>{re.db=null,re.initPromise=null}}).catch(e=>{throw re.db=null,re.initPromise=null,console.warn("Diaton: IndexedDB init failed, falling back to memory cache",e),e})),re.initPromise),clear:async()=>{let e=await mt();if(e)try{await new Promise((t,n)=>{let r=e.transaction([Ee],"readwrite"),i=r.objectStore(Ee).clear();i.onsuccess=()=>t(),i.onerror=a=>n(a?.target?.error||a),r.onabort=a=>n(a?.target?.error||new Error("IDB clear aborted"))})}catch(t){console.warn("Diaton: IndexedDB clear failed",t),re.reset()}},get:async e=>{let t=await mt();if(!t)return null;try{return await new Promise(n=>{let r=t.transaction([Ee],"readonly"),i=r.objectStore(Ee).get(e);i.onsuccess=()=>n(i.result?.val||null),i.onerror=()=>n(null),r.onabort=()=>n(null)})}catch(n){return console.warn("Diaton: IndexedDB get failed",n),re.reset(),null}},getMany:async e=>{if(!e?.length)return[];let t=await mt();if(!t)return[];try{return await new Promise(n=>{let r=t.transaction([Ee],"readonly"),o=r.objectStore(Ee),i=[],a=0,s=!1,c=()=>{s||(s=!0,n(i))};r.onabort=c,r.onerror=c,e.forEach(l=>{let u=o.get(l);u.onsuccess=()=>{u.result?.val&&i.push({id:l,val:u.result.val}),a+=1,a===e.length&&c()},u.onerror=()=>{a+=1,a===e.length&&c()}})})}catch(n){return console.warn("Diaton: IndexedDB getMany failed",n),re.reset(),[]}},setMany:async e=>{if(!e?.length)return!0;let t=await mt();if(!t)return!1;try{return await new Promise(n=>{let r=t.transaction([Ee],"readwrite"),o=r.objectStore(Ee);e.forEach(i=>o.put({id:i.id,val:i.val})),r.oncomplete=()=>n(!0),r.onerror=()=>n(!1),r.onabort=()=>n(!1)})}catch(n){return console.warn("Diaton: IndexedDB setMany failed",n),re.reset(),!1}},deleteMany:async e=>{if(!e?.length)return!0;let t=await mt();if(!t)return!1;try{return await new Promise(n=>{let r=t.transaction([Ee],"readwrite"),o=r.objectStore(Ee);e.forEach(i=>o.delete(i)),r.oncomplete=()=>n(!0),r.onerror=()=>n(!1),r.onabort=()=>n(!1)})}catch(n){return console.warn("Diaton: IndexedDB deleteMany failed",n),re.reset(),!1}},getMeta:async e=>{let t=await mt();if(!t||!t.objectStoreNames.contains(Ut))return null;try{return await new Promise(n=>{let o=t.transaction([Ut],"readonly").objectStore(Ut).get(e);o.onsuccess=()=>n(o.result??null),o.onerror=()=>n(null)})}catch{return null}},setMeta:async(e,t)=>{let n=await mt();if(!n||!n.objectStoreNames.contains(Ut))return!1;try{return await new Promise(r=>{let o=n.transaction([Ut],"readwrite");o.objectStore(Ut).put({key:e,...t}),o.oncomplete=()=>r(!0),o.onerror=()=>r(!1),o.onabort=()=>r(!1)})}catch{return!1}},preload:async()=>{let e=await mt();if(!e||!e.objectStoreNames.contains(Ee))return 0;try{let t=await new Promise(o=>{let i=e.transaction([Ee],"readonly"),a=i.objectStore(Ee);if(typeof a.getAll!="function"){o([]);return}let s=a.getAll();s.onsuccess=()=>o(s.result||[]),s.onerror=()=>o([]),i.onabort=()=>o([])}),n=Date.now(),r=0;for(let o of t){let i=o?.id,a=o?.val;if(!(!i||!a||typeof a!="object")){if(dn(a)){!_o(a,n)&&St.size<Tr&&!St.has(i)&&!Ue.has(i)&&xo(St,i,a);continue}Ue.size<Tr&&!Ue.has(i)&&(St.delete(i),xo(Ue,i,a),r+=1)}}return r}catch(t){return console.warn("Diaton: IndexedDB preload failed",t),0}}};async function Wp(){if(typeof indexedDB>"u"||!await mt()||(await re.getMeta(wo))?.done)return 0;if(typeof indexedDB.databases=="function")try{if(!(await indexedDB.databases()).some(i=>i?.name===Ka))return await re.setMeta(wo,{done:!0,migratedAt:Date.now(),count:0}),0}catch{}let n=null;try{if(n=await zc(Ka,void 0),!n.objectStoreNames.contains(Ee)){n.close(),n=null;try{indexedDB.deleteDatabase?.(Ka)}catch{}return await re.setMeta(wo,{done:!0,migratedAt:Date.now(),count:0}),0}let o=(await new Promise((i,a)=>{let l=n.transaction([Ee],"readonly").objectStore(Ee).getAll();l.onsuccess=()=>i(l.result||[]),l.onerror=u=>a(u?.target?.error||u)})).filter(i=>i&&i.id&&i.val).map(i=>({id:i.id,val:i.val}));return o.length>0&&!await re.setMany(o)?0:(await re.setMeta(wo,{done:!0,migratedAt:Date.now(),count:o.length}),o.length)}catch(r){return console.warn("Diaton: legacy IndexedDB migration failed",r),0}finally{try{n?.close?.()}catch{}}}function zp(e){if(typeof e=="string"){let t=e.split(","),n=r=>t[r]===""||t[r]==null?null:Number(t[r]);return{key:n(0),mode:n(1),tempo:n(2),energy:n(3),danceability:n(4),popularity:n(5),release_date:Va(t[6])}}if(e&&typeof e=="object"){let t=e;return{...t,release_date:Va(t.release_date)}}return null}async function jp(){let e="dj-info-tracks",t=Spicetify?.LocalStorage?.get?.(e);if(!t)return 0;try{let n=JSON.parse(t),r=Object.entries(n).map(([o,i])=>({id:o,val:zp(i)})).filter(o=>o.val!==null);return r.length>0&&!await re.setMany(r)?0:(Spicetify?.LocalStorage?.remove?.(e),r.length)}catch(n){return console.error("Diaton: local storage migration failed",n),0}}function qp(){let e=["dj-info-config","tiddl-dl-config"];for(let r of e)try{Spicetify?.LocalStorage?.get?.(r)!=null&&Spicetify.LocalStorage.remove(r)}catch{}let t=typeof globalThis.localStorage<"u"&&typeof globalThis.localStorage.key=="function"?globalThis.localStorage:typeof Spicetify?.LocalStorage?.key=="function"?Spicetify.LocalStorage:null;if(!t||!Number.isFinite(t.length))return;let n=[];for(let r=0;r<t.length;r+=1){let o=t.key(r);typeof o=="string"&&o.startsWith("djinfo-")&&o!=="dj-info-tracks"&&n.push(o)}n.forEach(r=>{try{Spicetify?.LocalStorage?.remove?.(r),t.removeItem?.(r)}catch{}})}function jc(){return qp(),re.init().then(()=>re.preload()).then(()=>Wp()).then(()=>jp()).catch(e=>{console.warn("Diaton: track DB initialization completed in memory-only mode",e)})}async function qc(){Ue.clear(),St.clear(),await re.clear();for(let e of Ga)try{e()}catch(t){console.warn("Diaton: cache clear hook failed",t)}}var Kc=["C","D","E","F","G","A","B"],Qa={C:0,D:2,E:4,F:5,G:7,A:9,B:11},Gc=[0,2,3,5,7,8,10],Yc=[0,2,4,5,7,9,11],Za={"1A":["A",-1],"2A":["E",-1],"3A":["B",-1],"4A":["F",0],"5A":["C",0],"6A":["G",0],"7A":["D",0],"8A":["A",0],"9A":["E",0],"10A":["B",0],"11A":["F",1],"12A":["C",1],"1B":["B",0],"2B":["F",1],"3B":["D",-1],"4B":["A",-1],"5B":["E",-1],"6B":["B",-1],"7B":["F",0],"8B":["C",0],"9B":["G",0],"10B":["D",0],"11B":["A",0],"12B":["E",0]},Kp={C:0,"B#":0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,Fb:4,F:5,"E#":5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11,Cb:11};function pe(e){let t=/^(\d{1,2})([AB])$/i.exec(String(e??"").trim());if(!t)return null;let n=Number(t[1]);return n<1||n>12?null:`${n}${t[2].toUpperCase()}`}function Xc(e){let t=String(e??"").trim().replace(/♯/g,"#").replace(/♭/g,"b"),n=/^([A-Ga-g])([#bB]?)(?:-?\d+)?$/.exec(t);if(!n)return null;let r=n[1].toUpperCase(),o=n[2]==="B"?"b":n[2];return Kp[r+o]??null}function Qc(e){return!Number.isInteger(e)||e===0?"":e<0?"\u266D".repeat(Math.abs(e)):"\u266F".repeat(e)}function jn(e,t){return Number.isInteger(e)&&e>=0&&e<=11&&(t===0||t===1)}function ge(e,t){return jn(e,t)?`${(7*e+(t===0?4:7))%12+1}${t===0?"A":"B"}`:null}function At(e){let t=pe(e);if(!t)return null;let n=parseInt(t,10),r=t.endsWith("A")?0:1,o=r===0?4:7;return{key:7*((n-1-o+12)%12)%12,mode:r}}function Zc(e){let t=pe(e);if(!t)return null;let n=Za[t];return n[0]+Qc(n[1])}function So(e){return e===2?" (double-time)":e===.5?" (half-time)":""}function Re(e,t){let n=ge(e,t);if(!n)return"XX";let r=Zc(n);return r?r+(t===0?"m":""):"XX"}function Ct(e,{precise:t=!1}={}){if(!Number.isFinite(e)||e<=0)return{bpm:null,alternate:null};let n=Math.round(e);if(n<=0)return{bpm:null,alternate:null};let r=t&&!Number.isInteger(Vc(e)),o=a=>r?Vc(a):Math.round(a),i=o(e);return n>=120?{bpm:i,alternate:{bpm:o(e/2),label:"half-time"}}:n<90?{bpm:i,alternate:{bpm:o(e*2),label:"double-time"}}:{bpm:i,alternate:null}}function Vc(e){return Math.round(e*10)/10}function Ao(e,t,n,r){let o=ge(e,t),i=ge(n,r);if(!o||!i)return"single";if(o===i)return"same";let a=parseInt(o,10),s=parseInt(i,10);if(a===s)return"relative";if(o.slice(-1)!==i.slice(-1))return"other";let c=(s-a+12)%12;return c===1||c===11?"fifth":"other"}function Jc(e,t,n=1){let r=i=>typeof i=="number"&&Number.isFinite(i)&&i>0;if(!r(e)||!r(t))return"single";let o=(i,a)=>Math.abs(i-a)<=n+1e-9;return o(e,t)?"same":o(e,t/2)?"double":o(e/2,t)?"half":"other"}function Ja(e){let t=pe(e);if(!t)return[];let n=Za[t],[r,o]=n,a=t.endsWith("A")?Gc:Yc,s=(Qa[r]+o+12)%12,c=Kc.indexOf(r);return a.map((l,u)=>{let p=Kc[(c+u)%7],f=(((s+l)%12-Qa[p])%12+12)%12;return f>6&&(f-=12),p+Qc(f)})}function el(e){let t=pe(e);if(!t)return[];let[n,r]=Za[t],o=(Qa[n]+r+12)%12;return(t.endsWith("A")?Gc:Yc).map(a=>(o+a)%12)}function Vp(e){let t=pe(e);return t?`${parseInt(t,10)}${t.endsWith("A")?"B":"A"}`:null}function Mr(e){let t=pe(e);if(!t)return null;let n=parseInt(t,10),r=t.slice(-1),o=i=>(i-1+12)%12+1;return{adjacent:[`${o(n-1)}${r}`,`${o(n+1)}${r}`],relative:Vp(t),energy:`${o(n+2)}${r}`}}function ei(e){let t=pe(e);if(!t)return null;let n=At(t),r=Mr(t);return{code:t,tonic:Zc(t),mode:n.mode===0?"minor":"major",name:Re(n.key,n.mode),notes:Ja(t),relative:r.relative,compatible:[r.adjacent[0],t,r.adjacent[1],r.relative],energy:r.energy}}var Gp=["C","C\u266F","D","D\u266F","E","F","F\u266F","G","G\u266F","A","A\u266F","B"];function Yp(e,t,n){return jn(e,t)?n?Gp[e]+(t===0?"m":""):Re(e,t):"XX"}function ht(e,t,{showKey:n=!0,showCamelot:r=!0,useSharp:o=!1,fallback:i="XX"}={}){if(!n&&!r)return"";let a=ge(e,t);if(!a)return i;let s=Yp(e,t,o);return n&&r?`${s} (${a})`:r?a:s}function je(e,{showHalfDouble:t=!1}={}){if(typeof e!="number"||!Number.isFinite(e)||e<=0)return"";let n=Ct(e);return n.bpm?t&&n.alternate?`${n.bpm} (${n.alternate.bpm}) BPM`:`${n.bpm} BPM`:""}function Xp(e){if(typeof e!="number"||!Number.isFinite(e)||e<=0)return"";let{bpm:t}=Ct(e,{precise:!0});return t?String(t):""}function tl(e,{showKey:t=!0,showCamelot:n=!0}={}){let r=Ao(e?.key,e?.mode,e?.altKey,e?.altMode),o=Jc(e?.tempo,e?.altTempo),i=r==="single"?"":ht(e.altKey,e.altMode,{showKey:t,showCamelot:n||!t}),a;if(r==="same")a="Spotify's two analyses agree on this key \xB7 still an estimate";else if(r==="relative"){let c=e.altMode===0?"minor":"major";a=`Spotify's other analysis says ${i}: the relative ${c}, same notes`}else r==="fifth"?a=`Spotify's other analysis says ${i}, a fifth away: a common mix-up, trust your ears`:r==="other"?a=`Spotify's other analysis says ${i}: treat this key as uncertain`:a=`Only ${e?.keySource==="attributes"?"Spotify's mixing data":e?.keySource==="features"?"Spotify's older analysis":"one of Spotify's analyses"} has a key for this track \xB7 still an estimate`;let s="";if(o==="double"||o==="half"||o==="other"){let c=o==="other"?"":`, ${o}-time`;s=`The other analysis reads the tempo as ${Xp(e.altTempo)} BPM${c}`}return{keyClass:r,tempoClass:o,text:a,tempoText:s}}function nt(e){return typeof e=="number"&&Number.isFinite(e)}function qn(e,t={}){if(!e||typeof e!="object")return[];let n=[];if(t.energy&&nt(e.energy)&&n.push(`E ${Math.round(e.energy)}`),t.danceability&&nt(e.danceability)&&n.push(`D ${Math.round(e.danceability)}`),t.acousticness&&nt(e.acousticness)&&n.push(`A ${Math.round(e.acousticness)}`),t.instrumentalness&&nt(e.instrumentalness)&&n.push(`I ${Math.round(e.instrumentalness)}`),t.liveness&&nt(e.liveness)&&n.push(`L ${Math.round(e.liveness)}`),t.loudness&&nt(e.loudness)&&n.push(`dB ${Math.round(e.loudness*10)/10}`),t.speechiness&&nt(e.speechiness)&&n.push(`S ${Math.round(e.speechiness)}`),t.valence&&nt(e.valence)&&n.push(`V ${Math.round(e.valence)}`),t.timeSignature&&nt(e.time_signature)&&e.time_signature>0&&n.push(`${Math.round(e.time_signature)}/4`),t.popularity&&nt(e.popularity)&&n.push(`\u2665 ${Math.round(e.popularity)}`),t.year&&e.release_date!=null){let r=typeof e.release_date=="number"?nt(e.release_date)&&e.release_date>0?String(Math.round(e.release_date)):"":String(e.release_date).trim();r&&r!=="NaN"&&r!=="undefined"&&!r.startsWith("-")&&n.push(r)}return n}var Qp=new TextEncoder,Zp=new TextDecoder,Wt=0,ni=1,xe=2,ri=5;function fn(e,t,n=e.length){let r=Math.min(n,e.length);if(t<0||t>=r)return[0,r];let o=0,i=0,a=0,s=0;for(;t<r&&s<10;){let c=e[t++];if(a<28?o|=(c&127)<<a:a===28?(o|=(c&15)<<28,i|=(c&112)>>>4):i|=(c&127)<<a-32,a+=7,s+=1,(c&128)===0)return[(i>>>0)*4294967296+(o>>>0),t]}return[0,r]}function nl(e,t,n=e.length){let r=Math.min(n,e.length);if(t<0||t>=r)return[0,r];let o=0,i=0,a=0;for(;t<r&&a<10;){let s=e[t++];if(i<32&&(o|=(s&127)<<i),i+=7,a+=1,(s&128)===0)return[o|0,t]}return[0,r]}function Co(e){return e>>>1^-(e&1)}function rl(e,t,n=e.length){let r=Math.min(n,e.length);return t<0||t+8>r?[NaN,r]:[new DataView(e.buffer,e.byteOffset+t,8).getFloat64(0,!0),t+8]}function ol(e,t,n=e.length){let r=Math.min(n,e.length);return t<0||t+4>r?[NaN,r]:[new DataView(e.buffer,e.byteOffset+t,4).getFloat32(0,!0),t+4]}function Oe(e,t,n=e.length){let r=Math.min(n,e.length),[o,i]=fn(e,t,r);if(i>=r||!Number.isFinite(o)||o<=0)return[i,i,i];let a=Math.min(i+o,r);return[i,a,a]}function zt(e,t,n=e.length){let[r,o,i]=Oe(e,t,n);return o<=r?["",i]:[Zp.decode(e.subarray(r,o)),i]}function Jp(e,t,n,r=e.length){let o=Math.min(r,e.length);return t>=o?o:n===Wt?fn(e,t,o)[1]:n===ni?Math.min(t+8,o):n===xe?Oe(e,t,o)[2]:n===ri?Math.min(t+4,o):o}function He(e,t,n,r){let o=Math.min(n,e.length),i=Math.max(0,t);for(;i<o;){let a=i,[s,c]=fn(e,i,o);if(c<=a||s===0)break;let l=s>>>3,u=s&7;if(l===0)break;let p=r(l,u,c,o);if(p==null&&(p=Jp(e,c,u,o)),!Number.isFinite(p)||p<=a)break;i=Math.min(p,o)}}function oi(e,t){let n=Math.floor(e);if(!Number.isFinite(n)||n<0){let r=BigInt.asUintN(64,BigInt(Math.trunc(e||0)));for(;r>=0x80n;)t.push(Number(r&0x7fn|0x80n)),r>>=7n;t.push(Number(r));return}for(;n>=128;)t.push(n&127|128),n=Math.floor(n/128);t.push(n&127)}function al(e,t,n){oi(e<<3|t,n)}function il(e,t,n){al(e,Wt,n),oi(t>>>0,n)}function Eo(e,t,n){al(e,xe,n),oi(t.length,n);for(let r=0;r<t.length;r+=1)n.push(t[r])}function To(e,t,n){if(t==null)return;let r=Qp.encode(String(t));Eo(e,r,n)}function Mo(e,t,n){let r=[];t(r),Eo(e,r,n)}function sl(e){return Uint8Array.from(e)}function em(e,t,n){let r="",o="";return He(e,t,n,(i,a,s,c)=>{if(a===xe&&i===1){let[l,u]=zt(e,s,c);return r=l,u}if(a===xe&&i===2){let[l,u]=zt(e,s,c);return o=l,u}}),{type:r,id:o}}function tm(e,t,n){let r=0,o=1,i=1;return He(e,t,n,(a,s,c,l)=>{if(s===Wt&&(a===1||a===2||a===3)){let[u,p]=fn(e,c,l),d=Co(u);return a===1?r=d:a===2?o=d:a===3&&(i=d),p}}),{year:r,month:o,day:i}}function nm(e,t,n){let r=null;return He(e,t,n,(o,i,a,s)=>{if(o===6&&i===xe){let[c,l,u]=Oe(e,a,s);return r=tm(e,c,l),u}}),r}function rm(e,t,n){let r=null,o=null,i=null,a=null;return He(e,t,n,(s,c,l,u)=>{if(s===3&&c===xe){let[p,d,f]=Oe(e,l,u);return o=nm(e,p,d),f}if(s===7&&c===Wt){let[p,d]=fn(e,l,u),f=Co(p);return f>0&&(i=f),d}if(s===8&&c===Wt){let[p,d]=fn(e,l,u),f=Co(p);return f>=0&&(r=f),d}if(s===10&&c===xe){let[p,d,f]=Oe(e,l,u),h=em(e,p,d);return h.type.toLowerCase()==="isrc"&&h.id.trim()&&(a=h.id.trim()),f}}),{popularity:r,releaseDate:o,durationMs:i,isrc:a}}function om(e,t,n){let r=null;return He(e,t,n,(o,i,a,s)=>{if(o===2&&i===xe){let[c,l,u]=Oe(e,a,s);return r={start:c,end:l},u}}),r}function cl(e,t,n){let r="",o=null;if(He(e,t,n,(s,c,l,u)=>{if(s===2&&c===xe){let[p,d]=zt(e,l,u);return r=p,d}if(s===3&&c===xe){let[p,d,f]=Oe(e,l,u);return o=om(e,p,d),f}}),!r||!o)return null;let i=r.split(":"),a=i[0]==="spotify"&&i[2]?i[2]:null;return a?{entityUri:r,id:a,start:o.start,end:o.end}:null}function am(e,t,n,r){He(e,t,n,(o,i,a,s)=>{if(o===3&&i===xe){let[c,l,u]=Oe(e,a,s),p=cl(e,c,l);return p&&r.push(p),u}})}function ai(e){if(!(e instanceof Uint8Array)||e.length===0)return[];let t=[];return He(e,0,e.length,(n,r,o,i)=>{if(n===2&&r===xe){let[a,s,c]=Oe(e,o,i);return am(e,a,s,t),c}if(n===3&&r===xe){let[a,s,c]=Oe(e,o,i),l=cl(e,a,s);return l&&t.push(l),c}}),t}function ll(e){let t=ai(e),n=[];for(let r of t){let o=rm(e,r.start,r.end),i=o.releaseDate,a=i&&i.year>0?`${i.year}-${String(i.month||1).padStart(2,"0")}-${String(i.day||1).padStart(2,"0")}`:"";n.push({id:r.id,popularity:o.popularity??0,release_date:a,isrc:o.isrc,duration_ms:o.durationMs})}return n}var Lo={TRACK_V4:10,AUDIO_ATTRIBUTES_V2:222};function ul({country:e="US",catalogue:t="premium",taskId:n,entityUris:r=[],extensionKind:o}){let i=[];Mo(1,a=>{e&&To(1,e,a),t&&To(2,t,a),n&&n.length>0&&Eo(3,n,a)},i);for(let a of r)Mo(2,s=>{To(1,a,s),Mo(2,c=>{il(1,o,c)},s)},i);return sl(i)}var gl="Diaton could not recognise the tracks on this page. Spotify may have changed its layout: check for a Diaton update. Diaton settings has the details.";var ui=()=>({seen:0,identified:0,fiber:0,attribute:0,link:0,unidentified:0}),dl=()=>({outcome:"unknown",at:null,until:null,status:null}),si=new WeakMap,jt={key:"",counts:ui()},di=!1,fi={extendedMetadata:dl(),audioFeatures:dl()};function ci(e,t,n){t!=="other"&&(e.seen+=n,t==="none"?e.unidentified+=n:(e.identified+=n,e[t]+=n))}function yl(e,t,n=""){if(!e||typeof e!="object")return;n!==jt.key&&(jt={key:n,counts:ui()});let r=si.get(e);r&&r.page===n&&r.method===t||(r&&r.page===n&&ci(jt.counts,r.method,-1),ci(jt.counts,t,1),si.set(e,{method:t,page:n}))}function im(e){if(!e)return{...jt.counts};let t=ui();for(let n of e){let r=n&&typeof n=="object"?si.get(n):null;r&&ci(t,r.method,1)}return t}function sm(e=jt.counts){return e.seen>=10&&e.identified===0}function pi(){return!di&&sm()}function bl(e=jt.key){return e!==jt.key||!pi()?!1:(di=!0,!0)}function Io(e,t=Date.now()){fi[e]={outcome:"ok",at:t,until:null,status:null}}function Lr(e,t,n,r=Date.now()){if(t?.name==="AbortError"||t?.code==="RATE_LIMITED")return t;let o=Number.isInteger(t?.status)?t.status:null,i=typeof n=="number"&&n>r?n:null,a=(s,c=null)=>{fi[e]={outcome:s,at:r,until:c,status:o}};if(t?.code==="NO_TOKEN")a("no-token");else if(o===429){let s=t?.retryAfterMs>0?t.retryAfterMs:6e4;a("rate-limited",i!==null&&Number.isFinite(i)?i:r+s)}else i===Number.POSITIVE_INFINITY?a("off"):o===401?a("no-token",i):a("failed");return t}function fl(e){return{...fi[e]}}var pl=(e,t)=>`${e} ${t}${e===1?"":"s"}`;function mi(e){let t=Math.max(0,e)/1e3;if(t<60)return`${Math.max(10,Math.ceil(t/10)*10)} seconds`;let n=Math.round(t/60);return n<60?pl(n,"minute"):pl(Math.round(n/60),"hour")}function li(e){return e<6e4?"less than a minute ago":`${mi(e)} ago`}function cm(e,{columnOff:t=!1}={}){let{seen:n,identified:r,unidentified:o}=e;if(n===0)return t?{level:"info",text:"Track rows: not checked, because the Diaton column is switched off under Display."}:{level:"info",text:"Track rows: none found on this page. If a tracklist is showing without Diaton's column, Spotify may have changed its layout: check for a Diaton update."};if(r===0)return{level:"err",text:n===1?"Diaton could not recognise the track on this page. Spotify may have changed its layout: check for a Diaton update.":`Diaton could not recognise any of the ${n} tracks on this page. Spotify may have changed its layout: check for a Diaton update.`};if(o>0)return{level:"warn",text:`Diaton recognised ${r} of the ${n} tracks on this page. The other ${o} ${o===1?"stays":"stay"} blank.`};let i=e.attribute+e.link;return i>0?{level:"warn",text:`Track rows: working, but ${i} of ${n} needed a fallback. Spotify may be changing its layout: check for a Diaton update if rows go blank.`}:{level:"ok",text:"Track rows: working."}}var lm={extendedMetadata:{label:"Key data",thing:"Spotify's key data",aside:"Rows fill in when it responds."},audioFeatures:{label:"Energy and the other descriptors",thing:"Spotify's audio-features data",aside:"Key and BPM do not depend on it."}};function ml(e,t,n){let{label:r,thing:o,aside:i}=lm[e],a=e==="extendedMetadata"?"":`${r}: `,s=t.at===null?0:n-t.at;switch(t.outcome){case"ok":return{level:"ok",text:`${r}: working.`};case"rate-limited":return t.until!==null&&t.until>n?{level:"warn",text:`${a}Spotify is limiting requests; Diaton will try again in about ${mi(t.until-n)}.`}:{level:"info",text:`${a}Spotify was limiting requests. Diaton asks again as rows come into view.`};case"failed":return{level:"err",text:`${o} could not be reached (last tried ${li(s)}). ${i}`};case"no-token":return{level:"warn",text:`${a}Diaton had no valid Spotify sign-in token for its last request (${li(s)}). Spotify renews it by itself; rows fill in when it does.`};case"off":return{level:"info",text:e==="audioFeatures"?`${r}: Spotify has switched this source off for the session. ${i}`:`${r}: switched off for this session. Restart Spotify to try again.`};default:return{level:"info",text:`${r}: not asked for yet this session.`}}}function wl({rows:e,columnOff:t=!1}={}){return{rows:im(e),columnOff:!!t,extendedMetadata:fl("extendedMetadata"),audioFeatures:fl("audioFeatures"),layoutNoticeShown:di}}function hi(e,t=Date.now()){return[cm(e.rows,{columnOff:e.columnOff}),ml("extendedMetadata",e.extendedMetadata,t),ml("audioFeatures",e.audioFeatures,t)]}function hl(e,t){if(e.outcome==="unknown")return"not asked yet";let n=[e.outcome==="off"?"switched off for the session":e.outcome];return e.status!==null&&n.push(`HTTP ${e.status}`),e.at!==null&&n.push(li(t-e.at)),e.until!==null&&e.until>t&&Number.isFinite(e.until)&&n.push(`retry in about ${mi(e.until-t)}`),n.join(", ")}function ii(e){let t=typeof e=="string"||typeof e=="number"?String(e).trim():"";return/^[\w.+-]{1,40}$/.test(t)?t:""}function vl({version:e,spotifyVersion:t,helper:n,snapshot:r,now:o=Date.now()}){let{rows:i}=r,a=[`Diaton ${ii(e)||"unknown"}`,`Spotify client: ${ii(t)||"unknown"}`];if(n){let s=n.kind==="bridge"?"Remote bridge":"Download helper";a.push(`${s}: ${ii(n.version)||"version not readable"}`)}return a.push(r.columnOff&&i.seen===0?"Track rows: column switched off":`Track rows: ${i.seen} seen, ${i.identified} recognised (fiber ${i.fiber}, attribute ${i.attribute}, link ${i.link}), ${i.unidentified} not recognised`,`Key data (extended-metadata): ${hl(r.extendedMetadata,o)}`,`Audio features: ${hl(r.audioFeatures,o)}`,`Layout notice shown this session: ${r.layoutNoticeShown?"yes":"no"}`),a.join(`
`)}var um="https://spclient.wg.spotify.com/extended-metadata/v0/extended-metadata",xl=15e3,dm=6e4,Ir=0;function fm(e=Date.now()){return e<Ir}var _l="US",kl="premium";async function Sl(){try{let e=await Spicetify.Platform.ProductStateAPI.getValues();_l=e.country??"US",kl=e.catalogue??"premium"}catch{}}function gi(e){if(!e)return null;let t=Number(e);if(Number.isFinite(t)&&t>=0)return t*1e3;let n=Date.parse(e);return Number.isFinite(n)?Math.max(0,n-Date.now()):null}function We(e,t=xl){let n=typeof AbortSignal<"u"&&typeof AbortSignal.timeout=="function"?AbortSignal.timeout(t):null;if(!e&&n)return{signal:n,cleanup:()=>{}};if(e&&n&&typeof AbortSignal.any=="function")return{signal:AbortSignal.any([e,n]),cleanup:()=>{}};let r=new AbortController,o=setTimeout(()=>r.abort(new DOMException("Timeout","TimeoutError")),t),i=()=>r.abort(e.reason);return e&&(e.aborted?(clearTimeout(o),r.abort(e.reason)):e.addEventListener("abort",i,{once:!0})),{signal:r.signal,cleanup:()=>{clearTimeout(o),e&&e.removeEventListener("abort",i)}}}function yi(e={}){let t=Spicetify?.Platform?.AuthorizationAPI?.getState?.()?.token?.accessToken;if(!t){let r=new Error("Diaton: missing Spotify access token");throw r.code="NO_TOKEN",r}let n={Authorization:`Bearer ${t}`,...e};return Spicetify?.Platform?.version&&(n["Spotify-App-Version"]=Spicetify.Platform.version),Spicetify?.Platform?.PlatformData?.app_platform&&(n["App-Platform"]=Spicetify.Platform.PlatformData.app_platform),n}async function Do(e,t,{signal:n,timeoutMs:r=xl}={}){if(fm()){let c=new Error(`extended-metadata (kind ${t}) skipped: rate-limited, retrying later`);throw c.status=429,c.code="RATE_LIMITED",c.retryAfterMs=Ir-Date.now(),c}let o=new Uint8Array(16);globalThis.crypto?.getRandomValues&&globalThis.crypto.getRandomValues(o);let i=ul({country:_l,catalogue:kl,taskId:o,entityUris:e,extensionKind:t}),{signal:a,cleanup:s}=We(n,r);try{let c=await fetch(um,{method:"POST",body:i,headers:yi({"Content-Type":"application/protobuf"}),signal:a});if(!c.ok){let l=new Error(`extended-metadata (kind ${t}) failed with HTTP ${c.status}`);if(l.status=c.status,l.retryAfterMs=gi(c.headers?.get?.("retry-after")),c.status===429){let u=Math.max(l.retryAfterMs||0,dm);Ir=Math.max(Ir,Date.now()+u)}throw l}return Io("extendedMetadata"),new Uint8Array(await c.arrayBuffer())}catch(c){throw Lr("extendedMetadata",c,Ir)}finally{s()}}var pm=Lo.AUDIO_ATTRIBUTES_V2,Al=100;function mm(e,t,n){let r="",o="";return He(e,t,n,(i,a,s,c)=>{if(i===1&&a===xe){let[l,u]=zt(e,s,c);return r=l,u}if(i===2&&a===xe){let[l,u]=zt(e,s,c);return o=l,u}}),{value:r,color:o}}function hm(e,t,n){let r="",o=null,i=null;return He(e,t,n,(a,s,c,l)=>{if(a===1&&s===xe){let[u,p]=zt(e,c,l);return r=u,p}if(a===2&&s===Wt){let[u,p]=nl(e,c,l);return o=u,p}if(a===3&&s===xe){let[u,p,d]=Oe(e,c,l);return i=mm(e,u,p),d}}),{key:r,mode:o,camelot:i}}function gm(e,t,n){let r=null,o=null;return He(e,t,n,(i,a,s,c)=>{if(i===1&&a===ni){let[l,u]=rl(e,s,c);return Number.isFinite(l)&&l>0&&(r=l),u}if(i===1&&a===ri){let[l,u]=ol(e,s,c);return Number.isFinite(l)&&l>0&&(r=l),u}if(i===2&&a===xe){let[l,u,p]=Oe(e,s,c);return o=hm(e,l,u),p}}),{bpm:r,key:o}}function ym(e){if(!e)return null;let t=At(e.key?.camelot?.value);if(t)return t;let n=Xc(e.key?.key),r=e.key?.mode,o=r===1?0:r===2?1:null;return n!==null&&o!==null?{key:n,mode:o}:null}function bm(e){let t=ai(e),n=[];for(let r of t){let o=gm(e,r.start,r.end),i=Number.isFinite(o.bpm)&&o.bpm>0?o.bpm:null,a=ym(o);i===null&&!a||n.push({id:r.id,tempo:i,key:a?.key??null,mode:a?.mode??null,source:"attributes"})}return n}async function bi(e,{signal:t}={}){let n=[],r=new Set;if(!e?.length)return{entries:n,failedIds:r};for(let o=0;o<e.length;o+=Al){let i=e.slice(o,o+Al);if(t?.aborted){for(let a of i)r.add(a);continue}try{let a=await Do(i.map(s=>`spotify:track:${s}`),pm,{signal:t});n.push(...bm(a))}catch(a){for(let s of i)r.add(s);a?.name!=="AbortError"&&a?.code!=="RATE_LIMITED"&&console.warn("Diaton: audio attributes fallback failed",a)}}return{entries:n,failedIds:r}}async function wm(e,{signal:t}={}){return(await bi(e,{signal:t})).entries}async function Cl(e,{signal:t}={}){return e?(await wm([e],{signal:t})).find(r=>r.id===e)??null:null}var Il=100,vm=15e3,xm=300*1e3,_m=60*1e3,km=60*1e3,Sm=600*1e3,Am=new Set([401,403,404,429]),qt=0,Kn=new Map,El=!1;function Cm(e=Date.now()){return e<qt}async function Dl(e){await re.setMany(e)||El||(El=!0,console.warn("Diaton: could not save track data to IndexedDB; it is kept in memory for this session only"))}function Em(e,t){if(e===429){let n=Math.max(t||xm,_m);qt=Math.max(qt,Date.now()+n);return}if(e===401){qt=Math.max(qt,Date.now()+km);return}qt=Number.POSITIVE_INFINITY}function Tl(){return qt===Number.POSITIVE_INFINITY}var Rl=(e,t)=>{let n=[];for(let r=0;r<e.length;r+=t)n.push(e.slice(r,r+t));return n};function Et(e){return!!(e&&Number.isInteger(e.key)&&e.key>=0&&e.key<=11&&(e.mode===0||e.mode===1))}function Tt(e){return!!(e&&typeof e.tempo=="number"&&Number.isFinite(e.tempo)&&e.tempo>0)}function Tm(e){if(!e)return"";let t=String(e).trim().split("-")[0];return/^\d{4}$/.test(t)?t:""}var Mm=["tempo","key","mode","danceability","energy","acousticness","instrumentalness","liveness","loudness","speechiness","valence","time_signature"];function Lm(e,t){if(!e||e.error)return null;let n=e.audio_features?.[0]??e;if(!n||n.error)return null;let r=typeof n.tempo=="number"&&Number.isFinite(n.tempo)&&n.tempo>0,o=Number.isInteger(n.key)&&n.key>=0&&(n.mode===0||n.mode===1);if(!r&&!o&&n.tempo==null)return null;let i={id:n.id??t};for(let a of Mm)i[a]=n[a];return i}async function Im(e,{signal:t}={}){let{signal:n,cleanup:r}=We(t,vm);try{let o=await fetch(e,{headers:yi({Accept:"application/json"}),signal:n});if(!o.ok){let i=new Error(`GET ${e} failed with ${o.status}`);throw i.status=o.status,i.retryAfterMs=gi(o.headers?.get?.("retry-after")),i}return o.json()}finally{r()}}async function Dm(e,{signal:t}={}){if(t?.aborted)return{features:[],answered:!1};if(Cm())return{features:[],answered:Tl()};try{let n=await Im(`https://spclient.wg.spotify.com/audio-attributes/v1/audio-features?ids=${e.join(",")}`,{signal:t});return Io("audioFeatures"),Array.isArray(n?.audio_features)?{features:n.audio_features.map((r,o)=>Lm(r,e[o])),answered:!0}:{features:[],answered:!0}}catch(n){return n?.name==="AbortError"?{features:[],answered:!1}:Am.has(n?.status)?(Em(n.status,n.retryAfterMs),Lr("audioFeatures",n,qt),console.warn(`Diaton: audio-features returned ${n.status}; switching to AUDIO_ATTRIBUTES_V2`),{features:[],answered:Tl()}):(Lr("audioFeatures",n),console.warn("Diaton: batch audio features request failed:",n),{features:[],answered:!1})}}async function Rm(e,{signal:t}={}){let n=[],r=new Set;if(!e?.length)return{features:n,unanswered:r};for(let o of Rl(e,Il)){let i=await Dm(o,{signal:t});if(n.push(...i.features),!i.answered)for(let a of o)r.add(a)}return{features:n,unanswered:r}}async function Nm(e,{signal:t}={}){if(!e?.length)return[];let n=Rl(e,Il),r=[];for(let o of n){if(t?.aborted)break;let i=await Do(o.map(a=>`spotify:track:${a}`),Lo.TRACK_V4,{signal:t});r.push(...ll(i))}return r}function pn(e,t=Date.now()){return!e||dn(e)||e.partial&&!(t-e.fetchedAt<Sm)?!1:e.v>=6?e.source==="audio-features"||e.source==="audio-attributes-v2":!1}function Ml(e,t){if(!e)return null;let n=e.keySource??(e.source==="audio-features"?"features":null);if(!n)return null;let r=n===t?{key:e.key,mode:e.mode}:{key:e.altKey,mode:e.altMode};return Et(r)?r:null}function Ll(e,t){if(!e?.tempoSource)return null;let n={tempo:e.tempoSource===t?e.tempo:e.altTempo};return Tt(n)?n.tempo:null}function Nl(e,t,n,r,o,i){let a=t&&!dn(t)?t:null,s;n?(s=vo.fromQueries(n,o??{}),Et(s)&&(s.keySource="features"),Tt(s)&&(s.tempoSource="features")):a?s={...a,v:6,fetchedAt:i}:s={v:6,source:"none",fetchedAt:i,key:-1,mode:-1,tempo:null,energy:null,danceability:null,acousticness:null,instrumentalness:null,liveness:null,loudness:null,speechiness:null,valence:null,time_signature:null,popularity:void 0,release_date:"",isrc:null,duration_ms:null};let c=n?s:null,l=Et(c)?{key:c.key,mode:c.mode}:Ml(a,"features"),u=Et(r)?{key:r.key,mode:r.mode}:Ml(a,"attributes"),p=Tt(c)?c.tempo:Ll(a,"features"),d=Tt(r)?Ya(r.tempo):Ll(a,"attributes");if(delete s.altKey,delete s.altMode,u?(s.key=u.key,s.mode=u.mode,s.keySource="attributes",l&&(s.altKey=l.key,s.altMode=l.mode)):l?(s.key=l.key,s.mode=l.mode,s.keySource="features"):Et(a)&&(s.key=a.key,s.mode=a.mode,delete s.keySource),delete s.altTempo,d?(s.tempo=d,s.tempoSource="attributes",p&&(s.altTempo=p)):p?(s.tempo=p,s.tempoSource="features"):Tt(a)&&(s.tempo=a.tempo,delete s.tempoSource),o){Number.isFinite(o.popularity)&&(s.popularity=o.popularity);let v=Tm(o.release_date);v&&(s.release_date=v),o.isrc&&(s.isrc=o.isrc),Number.isFinite(o.duration_ms)&&o.duration_ms>0&&(s.duration_ms=o.duration_ms)}let f=Et(s),h=Tt(s);f||delete s.keySource,h||delete s.tempoSource;let g=f?s.keySource:s.tempoSource;return!f&&!h?s.source="none":g==="attributes"?s.source="audio-attributes-v2":g==="features"?s.source="audio-features":s.source=a?.source==="audio-attributes-v2"?"audio-attributes-v2":"audio-features",s.v=6,s.fetchedAt=i,s}async function Pm(e,{signal:t}={}){if(!e.length||t?.aborted)return;let[n,r,o]=await Promise.allSettled([Rm(e,{signal:t}),Nm(e,{signal:t}),bi(e,{signal:t})]);if(t?.aborted)return;let i=new Map;if(n.status==="fulfilled")for(let f of n.value.features)f?.id&&i.set(f.id,f);let a=new Map;if(r.status==="fulfilled"&&Array.isArray(r.value))for(let f of r.value)f?.id&&a.set(f.id,f);let s=new Map;if(o.status==="fulfilled")for(let f of o.value.entries)f?.id&&s.set(f.id,f);let c=f=>n.status==="fulfilled"&&!n.value.unanswered.has(f),l=f=>o.status==="fulfilled"&&!o.value.failedIds.has(f),u=r.status==="fulfilled";if(t?.aborted)return;let p=Date.now(),d=[];for(let f of e){let h=Nl(f,ie[f],i.get(f)??null,s.get(f)??null,a.get(f)??null,p),g=c(f)&&l(f);if(h.source==="none"){if(!g)continue;let v=Xa(f,h);d.push({id:f,val:v})}else g&&u?delete h.partial:h.partial=!0,ie[f]=h,d.push({id:f,val:h})}d.length>0&&await Dl(d)}async function mn(e,{signal:t}={}){if(!e?.length)return[];let n=Array.from(new Set(e.filter(Boolean))),r=Date.now(),o=n.filter(l=>!(pn(ie[l])||zn(l,r)||Kn.has(l)));if(o.length>0&&!t?.aborted){let l=await re.getMany(o),u=[];for(let p of l)dn(p.val)?_o(p.val,r)?u.push(p.id):Xa(p.id,p.val):(pn(p.val)||!ie[p.id])&&(ie[p.id]=p.val);u.length>0&&await re.deleteMany(u)}let i=[],a=[],s=[];for(let l of n){if(pn(ie[l])||zn(l,r))continue;let u=Kn.get(l);u?(i.push(u),s.push(l)):a.push(l)}let c=l=>{let u=(async()=>{try{await Pm(l,{signal:t})}catch(p){p?.name!=="AbortError"&&console.error("Diaton: Error fetching batch track info:",p)}finally{for(let p of l)Kn.delete(p)}})();for(let p of l)Kn.set(p,u);return u};if(a.length>0&&!t?.aborted&&i.push(c(a)),i.length>0&&await Promise.allSettled(i),s.length>0&&!t?.aborted){let l=Date.now(),u=new Set,p=[];for(let d of s)pn(ie[d])||zn(d,l)||(Kn.has(d)?u.add(Kn.get(d)):p.push(d));p.length>0&&u.add(c(p)),u.size>0&&await Promise.allSettled([...u])}return e.map(l=>ie[l]??null)}async function wi(e,{signal:t}={}){if(!e)return null;if(pn(ie[e]))return ie[e];if(zn(e))return null;let[n]=await mn([e],{signal:t});return n??null}async function Pl(e,{signal:t}={}){if(!e)return null;let n=ie[e]??null,r=await Cl(e,{signal:t}),o=n&&r&&Et(n)&&Et(r)?n.key===r.key&&n.mode===r.mode:null,i=n&&r&&Tt(n)&&Tt(r)?Math.round(Math.abs(n.tempo-r.tempo)*10)/10:null,a=ie[e];if(r&&a&&!dn(a)){let s=Et(r)&&a.keySource!=="attributes",c=Tt(r)&&a.tempoSource!=="attributes";if(s||c){let l=Nl(e,a,null,r,null,Date.now());l.fetchedAt=a.fetchedAt,l.v=a.v,ie[e]=l,await Dl([{id:e,val:l}])}}return{id:e,cached:n,attributes:r,keyMatches:o,tempoDiff:i}}var Ol=/^spotify:track:([A-Za-z0-9_-]+)$/,Om=/^spotify:(?:user:[^:]+:)?playlist:([A-Za-z0-9_-]+)$/,$m=/\/track\/([A-Za-z0-9]{22})/;function $l(e){try{let t=globalThis.Spicetify?.URI;if(typeof t?.fromString=="function")return t.fromString(e)}catch{}return null}function _e(e){if(typeof e!="string"||!e)return null;let t=e.trim(),n=Ol.exec(t);if(n)return n[1];let r=$l(t);if(r&&r.type==="track"&&typeof r.id=="string"&&r.id)return r.id;let o=$m.exec(t);return o?o[1]:null}function rt(e){return typeof e=="string"&&Ol.test(e.trim())}function Ro(e){return typeof e=="string"&&e.trim().startsWith("spotify:local:")}function Fl(e){if(typeof e!="string"||!e)return null;let t=e.trim(),n=Om.exec(t);if(n)return n[1];let r=$l(t);return r&&(r.type==="playlist"||r.type==="playlist-v2")&&typeof r.id=="string"&&r.id?r.id:null}var Fm=[1,2,.5],Bm=.96,Hl=.12;function No(e){let t=pe(e);return t?{number:parseInt(t,10),letter:t.slice(-1)}:null}function vi(e){return!e||typeof e!="object"?null:pe(e.camelot)??ge(e.key,e.mode)}function Um(e){let t=vi(e);return t?{number:parseInt(t,10),letter:t.slice(-1)}:null}function Bl(e){return typeof e=="number"&&Number.isFinite(e)&&e>0}function xi(e,t){if(!Bl(e)||!Bl(t))return null;let n=1,r=t/e,o=Math.abs(Math.log2(r));for(let i of Fm){let a=t*i/e,s=Math.abs(Math.log2(a));s<o-1e-12&&(o=s,n=i,r=a)}return{factor:n,ratio:r,pitchPct:(r-1)*100}}function Oo(e,t){let n=xi(e,t);return n?n.pitchPct:null}function Hm(e){let t=pe(e);if(!t)return[];let n=Mr(t);return[t,...n.adjacent,n.relative,n.energy]}function _i(e,t){let n=Hm(e),r=pe(t);return n.length===0||!r?!1:n.includes(r)}function Wl(e,t,n){return e.letter==="A"&&t.letter==="B"&&n===3||e.letter==="B"&&t.letter==="A"&&n===9}function Wm(e,t){return ki(No(e),No(t))}function ki(e,t){if(!e||!t)return 0;let n=(t.number-e.number+12)%12,r=Math.min(n,12-n),o=e.letter===t.letter;return r===0&&o?1:r===0?.9:o&&r===1?.85:o&&r===2?.7:e.letter==="B"&&t.letter==="A"&&n===1||e.letter==="A"&&t.letter==="B"&&n===11?.65:Wl(e,t,n)?.55:!o&&r===1?.48:!o&&r===2?.45:o&&n===7?.35:r===3?.3:r===4?.22:r===5?.18:.1}var zm={key:.6,tempo:.25,energy:.15};function zl(e,t,{pitchWindow:n=6,maxPitch:r=10}={}){let o=xi(e,t);if(!o)return .5;let i=Math.abs(o.pitchPct),a=0;return i<=n?a=1-.65*(i/n):i<r&&(a=.35*(1-(i-n)/(r-n))),o.factor!==1&&(a*=Bm),Math.max(0,Math.min(1,a))}function Si(e,t,n){if(n!=="build"&&n!=="cooldown"||!e||!t||e.letter!==t.letter)return 0;let r=(t.number-e.number+12)%12;return n==="build"&&(r===1||r===2||r===7)||n==="cooldown"&&(r===11||r===10)?.04:0}function Ai(e,t,n){if(typeof e!="number"||!Number.isFinite(e)||typeof t!="number"||!Number.isFinite(t))return .5;let r=t-e;return n==="build"?Math.max(0,1-Math.abs(r-10)/100):n==="cooldown"?Math.max(0,1-Math.abs(r+10)/100):Math.max(0,1-Math.abs(r)/100)}function Dr(e){let t=e?.time_signature??e?.timeSignature;return typeof t=="number"&&Number.isFinite(t)&&t>0?Math.round(t):null}function jm(e,t){let n=Dr(e),r=Dr(t);return n!==null&&r!==null&&n!==r}function Po(e){return{key:Um(e),tempo:e?.tempo,energy:e?.energy,meter:Dr(e)}}function Rr(e,t,{pitchWindow:n=6,maxPitch:r=10}={}){return{keyBase:ki(e.key,t.key),tempo:zl(e.tempo,t.tempo,{pitchWindow:n,maxPitch:r}),meterPenalty:e.meter!==null&&t.meter!==null&&e.meter!==t.meter?Hl:0}}function qm(e,t,{pitchWindow:n=6,maxPitch:r=10,bias:o="steady"}={}){let i=Math.min(1,ki(e.key,t.key)+Si(e.key,t.key,o)),a=zl(e.tempo,t.tempo,{pitchWindow:n,maxPitch:r}),s=Ai(e.energy,t.energy,o),c=zm,l=i*c.key+a*c.tempo+s*c.energy;return e.meter!==null&&t.meter!==null&&e.meter!==t.meter&&(l=Math.max(0,l-Hl)),l}function Ci(e,t,n={}){return qm(Po(e),Po(t),n)}function Ei(e,t){let n=No(e),r=No(t);if(!n||!r)return"unknown key";let o=(r.number-n.number+12)%12,i=n.letter===r.letter;if(o===0&&i)return"same key";if(o===0)return"relative";if(i&&o===1)return"+1";if(i&&o===11)return"\u22121";if(i&&o===2)return"+2 energy";if(i&&o===10)return"\u22122 energy";if(!i&&o===1)return"diagonal +1";if(!i&&o===11)return"diagonal \u22121";if(Wl(n,r,o))return"mood switch";if(i&&o===7)return"semitone boost (+7)";let a=o<=6?o:o-12,s=`${a>0?"+":"\u2212"}${Math.abs(a)}`;return i?`${s} steps`:`diagonal ${s}`}function Kt(e,t){let n=vi(e),r=vi(t),o=Ei(n,r),i=xi(e?.tempo,t?.tempo),a=i?Math.round(i.pitchPct*10)/10:null,s=i?i.factor:null,c=Ci(e,t),l,u=null,p=jm(e,t);if(!n||!r)l="unknown";else{let f=Wm(n,r),h=i?Math.abs(i.pitchPct):0,g=_i(n,r)&&(i===null||h<=6);f<.45||i!==null&&h>8?(l="clash",u=f<.45?"key":"tempo"):p?(l=g?"ok":"clash",u="meter"):l=g?"great":"ok"}let d=[o];if(a!==null){let f=a>0?"+":"",h=So(s);d.push(`${f}${a}%${h}`)}return p&&d.push(`check the meter (${Dr(e)}/4\u2192${Dr(t)}/4)`),{level:l,reason:u,score:c,move:o,pitchPct:a,tempoFactor:s,summary:d.join(" \xB7 ")}}var Ul={great:"good mix",ok:"workable",clash:"clash"},Km={meter:"meter clash",key:"key clash",tempo:"tempo clash"},Vm="check the meter";function $o(e){return e?e.level==="clash"?Km[e.reason]||Ul.clash:e.level==="ok"&&e.reason==="meter"?Vm:Ul[e.level]||"":""}var jl=100,ql=200,Gm=100,Ym=5,Ti=2e3,Kl="spotify:collection:tracks",Xm=3,Fo=null,Gn=new Map;function Le(e){if(e?.aborted)throw e.reason??new DOMException("Aborted","AbortError")}function Mi(e,t=""){let n=e?.track??e,r=n?.uri;if(typeof r!="string"||!r.startsWith("spotify:track:"))return null;let o=Array.isArray(n.artists)?n.artists.map(a=>a?.name).filter(Boolean).join(", "):n.artist||"",i=n.duration?.milliseconds??(Number.isFinite(n.duration_ms)?n.duration_ms:null);return{uri:r,id:r.split(":")[2],title:n.name??n.title??"",artist:o,album:n.album?.name??t??"",duration_ms:Number.isFinite(i)&&i>0?i:null}}async function Li(e,{signal:t,max:n=1/0,fromEnd:r=!1}={}){let o=[],i=0,a=null,s=null,c=!1;for(let u=0;u<Gm;u+=1){Le(t);let p=await e(i,ql);Le(t);let d=p?.items??[];if(!Array.isArray(d)||d.length===0)break;let f=d.slice(0,Ym).map(g=>(g?.track??g)?.uri??null);if(u===0)a={length:d.length,head:f,items:d};else if(d.length===a.length&&f.some(Boolean)&&f.every((g,v)=>g===a.head[v])){c&&o.length===0&&(o=a.items.slice());break}let h=Number.isFinite(p?.totalLength)?p.totalLength:Number.isFinite(p?.total)?p.total:null;if(h!=null&&(s=h),u===0&&r&&h!=null&&h>n){i=h-n,c=!0;continue}if(o.push(...d),i+=d.length,o.length>=n)break;if(h!=null){if(i>=h)break}else if(d.length<ql)break}let l=o.length>n?o.slice(0,n):o;return l.total=Math.max(s??0,l.length),l}function Vl(e,t){return Object.defineProperty(e,"total",{value:t.total}),Object.defineProperty(e,"capped",{value:t.total>t.length}),e}async function Gl(e,t={}){let n=Spicetify?.Platform?.PlaylistAPI,r=null;if(typeof n?.getContents=="function"?r=async(i,a)=>{let s=await n.getContents(e,{offset:i,limit:a});return{items:s?.items??[],totalLength:s?.totalLength??s?.total}}:typeof n?.getPlaylist=="function"&&(r=async(i,a)=>{let s=await n.getPlaylist(e,{offset:i,limit:a}),c=s?.contents??s;return{items:c?.items??[],totalLength:c?.totalLength??c?.total}}),!r)return null;let o=await Li(r,t);return Vl(o.map(i=>Mi(i)).filter(Boolean),o)}async function Yl(e={}){let t=Spicetify?.Platform,n=t?.LibraryAPI??t?.CollectionAPI;if(typeof n?.getTracks!="function")return null;let r=await Li(async(o,i)=>{let a=await n.getTracks({offset:o,limit:i});return Array.isArray(a)?{items:a,totalLength:a.length}:{items:a?.items??[],totalLength:a?.totalLength??a?.total}},e);return Vl(r.map(o=>Mi(o)).filter(Boolean),r)}async function Qm(e,{signal:t}={}){let n=Spicetify.Platform,[,r,o]=e.split("/");if(r==="playlist"&&o){let i=await Gl(`spotify:playlist:${o}`,{signal:t});if(i)return i}if(r==="album"&&o&&n.AlbumAPI?.getAlbum){Le(t);let i=await n.AlbumAPI.getAlbum(`spotify:album:${o}`);Le(t);let a=i?.name??"";return(i?.tracks?.items??i?.discs?.flatMap(c=>c.tracks?.items??[])??[]).map(c=>Mi(c,a)).filter(Boolean)}if(e==="/collection/tracks"){let i=await Yl({signal:t});if(i)return i}return[]}function Zm(){if(typeof document>"u")return[];let e=new Set,t=[];for(let n of document.querySelectorAll("[data-crate-uri]")){let r=n.dataset.crateUri;if(!r||e.has(r))continue;e.add(r);let o=n.querySelector('a[href*="/track/"]');t.push({uri:r,id:r.split(":")[2],title:o?.textContent?.trim()||r,artist:"",album:"",duration_ms:null})}return t}async function Yn({onProgress:e,signal:t}={}){Le(t);let n=Spicetify.Platform.History.location.pathname;if(Fo?.key===n)return Fo.tracks;let r=[];try{r=await Qm(n,{signal:t})}catch(s){if(s?.name==="AbortError"||t?.aborted)throw s;console.warn("Diaton: could not read the full list, using rendered rows",s)}Le(t);let o=r.length===0;o&&(r=Zm());let{enriched:i,settled:a}=await Xl(r,{onProgress:e,signal:t});return Object.defineProperty(i,"renderedOnly",{value:o}),a&&(Fo={key:n,tracks:i}),i}async function Xl(e,{onProgress:t,signal:n}={}){let r=new Set,o=e.filter(u=>r.has(u.uri)?!1:r.add(u.uri)),i=new Map;for(let u of o){let p=ie[u.id];p&&i.set(u.id,p)}let a=o.map(u=>u.id).filter(u=>!i.has(u)),s=!1;for(let u=0;u<a.length;u+=jl){Le(n),t?.({done:u,total:a.length});let p=a.slice(u,u+jl);try{let d=await mn(p,{signal:n});p.forEach((f,h)=>{d[h]&&i.set(f,d[h])})}catch(d){if(d?.name==="AbortError"||n?.aborted)throw d;s=!0,console.warn("Diaton: metadata batch failed",d)}}Le(n),t?.({done:a.length,total:a.length});let c=o.map(u=>({...u,info:i.get(u.id)??null})),l=!s&&i.size>0&&c.every(u=>u.info||Ht(u.id));return{enriched:c,settled:l}}function Ql(e,t=[],n=0){if(!Array.isArray(e)||n>8)return t;for(let r of e)Array.isArray(r?.items)?Ql(r.items,t,n+1):typeof r?.uri=="string"&&r.uri.startsWith("spotify:playlist:")&&t.push({uri:r.uri,name:String(r.name||"Untitled playlist")});return t}async function Zl({signal:e}={}){let t=globalThis.Spicetify?.Platform,n=typeof(t?.LibraryAPI??t?.CollectionAPI)?.getTracks=="function",r=typeof t?.PlaylistAPI?.getContents=="function"||typeof t?.PlaylistAPI?.getPlaylist=="function",o=[];n&&o.push({uri:Kl,name:"Liked Songs"});let i=!1;if(r&&typeof t?.RootlistAPI?.getContents=="function")try{let a=await t.RootlistAPI.getContents();if(!e?.aborted){let s=new Set;for(let c of Ql(a?.items??a))s.has(c.uri)||(s.add(c.uri),o.push(c));i=!0}}catch(a){console.warn("Diaton: could not list playlists",a)}return{sources:o,liked:n,playlists:i}}async function Jl(e,{onProgress:t,signal:n,cap:r=Ti}={}){Le(n);let o=Gn.get(e);if(o)return o;let i=null;if(e===Kl?i=await Yl({signal:n,max:r}):typeof e=="string"&&e.startsWith("spotify:playlist:")&&(i=await Gl(e,{signal:n,max:r,fromEnd:!0})),!i)throw new Error("This Spotify client cannot list that source");Le(n);let{enriched:a,settled:s}=await Xl(i,{onProgress:t,signal:n});if(Object.defineProperty(a,"total",{value:i.total}),Object.defineProperty(a,"capped",{value:i.capped}),s)for(Gn.set(e,a);Gn.size>Xm;)Gn.delete(Gn.keys().next().value);return a}function Vt(){Fo=null,Gn.clear()}function Jm(e){return e.startsWith("spotify:track:")?"track":e.startsWith("spotify:episode:")?"episode":e.startsWith("spotify:local:")?"local":"other"}async function hn(e,{signal:t}={}){if(Le(t),typeof e!="string"||!e.startsWith("spotify:playlist:"))return null;let n=globalThis.Spicetify?.Platform?.PlaylistAPI,r=typeof n?.getContents=="function",o=typeof n?.getPlaylist=="function";if(!r&&!o)return null;let i=null,a=null,s=null;typeof n.getMetadata=="function"&&(Le(t),i=await n.getMetadata(e),Le(t));let c=null;if(r?c=async(b,T)=>{let x=await n.getContents(e,{offset:b,limit:T});a==null&&x?.snapshotId!=null&&(a=x.snapshotId);let S=x?.totalLength??x?.total;return Number.isFinite(S)&&(s=S),{items:x?.items??[],totalLength:S}}:o&&(c=async(b,T)=>{let x=await n.getPlaylist(e,{offset:b,limit:T});i==null&&(i=x?.metadata??x??null);let S=x?.contents??x;a==null&&(a=S?.snapshotId??x?.snapshotId??null);let C=S?.totalLength??S?.total;return Number.isFinite(C)&&(s=C),{items:S?.items??[],totalLength:C}}),i==null&&r&&o){Le(t);let b=await n.getPlaylist(e,{offset:0,limit:1});Le(t),i=b?.metadata??b??null,a==null&&(a=b?.contents?.snapshotId??b?.snapshotId??null)}let l=await Li(c,{signal:t});Le(t);let u=new Set,p=!1,d=l.map((b,T)=>{let x=String((b?.track??b)?.uri??b?.uri??""),S=Jm(x);return S==="track"&&(u.has(x)?p=!0:u.add(x)),{index:T,uid:String(b?.uid??""),uri:x,kind:S}}),f=Math.max(l.total,Number.isFinite(s)?s:0,Number.isFinite(i?.totalLength)?i.totalLength:0),h=!!(i?.collaborative||i?.isCollaborative||i?.permissions?.canCancelMembership||(i?.collaborators?.count??0)>1||(i?.collaborators?.count??0)>0&&!i?.isOwnedBySelf),g=typeof i?.canEditItems=="boolean"?!!(i.canEditItems&&(i?.canAdd??!0)&&(i?.canRemove??!0)):!!((i?.canAdd??!0)&&(i?.canRemove??!0)&&(i?.isOwnedBySelf||h)),v=i?.snapshotId??a??null;return{name:String(i?.name??""),items:d,totalLength:f,loadedCount:d.length,renderedOnly:!1,canEdit:g,collaborative:h,snapshotId:v,hasDuplicateTrackUris:p}}ko(Vt);function gn(e,t=e,n={}){let r=so(e),i=["crate-chip",`crate-chip--${k.chipStyle||"filled"}`,r?"":"crate-chip--muted",n.small?"crate-chip--sm":""].filter(Boolean).join(" "),a=m("span",i,t);if(n.uncertain){let c=m("span","crate-chip__mark","?");c.setAttribute("aria-hidden","true"),a.appendChild(c)}r&&(a.style.setProperty("--crate-chip-hue",r.fill),a.style.setProperty("--crate-chip-ink",r.ink),a.style.setProperty("--crate-chip-tint",r.tint),a.style.setProperty("--crate-chip-edge",r.edge));let s=n.camelot??(n.interactive&&r?String(e).toUpperCase():"");return s&&(a.dataset.camelot=s),Number.isFinite(n.tempo)&&n.tempo>0&&(a.dataset.crateTempo=String(Math.round(n.tempo*10)/10)),n.source&&(a.dataset.crateSource=String(n.source)),n.uri&&(a.dataset.crateUri=String(n.uri)),n.nowPlaying&&(a.dataset.crateNowPlaying="true"),n.interactive&&s&&(a.setAttribute("role","button"),a.tabIndex=0,a.setAttribute("aria-pressed",String(!!n.pressed))),n.ariaLabel&&a.setAttribute("aria-label",n.ariaLabel),a}function Xn(e){return!k.keyConfidence||!e?!1:Ao(e.key,e.mode,e.altKey,e.altMode)==="other"}var Bo="key uncertain";function Gt(e){let t=pe(e);if(!t)return"?";if(k.camelot||!k.key)return t;let n=At(t);return n?Re(n.key,n.mode):t}function gt(e,t={}){let n=pe(e)||"";return gn(k.camelot?n:"",Gt(n),t)}var Qn="crate-dimmed",Nr=6,ke=null,qe=null,Yt=Nr,Ie=!1,Pr=null,Uo=null,Ho=null,yn=null,Zn=null;function Ii(e){let t=Number(e);return Number.isFinite(t)&&t>0?t:null}var eh="[data-crate-uri]:not(.crate-chip)";function Or(e){return typeof document>"u"||typeof document.querySelectorAll!="function"?[]:Array.from(document.querySelectorAll(e))}function th(){return typeof document>"u"||typeof document.querySelector!="function"?!1:!!document.querySelector('#crate-popover:not([hidden]), .crate-drawer--open, .GenericModal, [role="dialog"]:not([hidden])')}function Jn(){return{code:ke,tempo:qe,pitchWindow:Yt,matchNowPlaying:Ie}}function Di(e){if(!ke)return!0;if(!e||typeof e!="object")return!1;let t=ge(e.key,e.mode);if(!t||!_i(ke,t))return!1;if(qe!=null){let n=Oo(qe,e.tempo);if(n===null||Math.abs(n)>Yt)return!1}return!0}function eu(){let e=Number(k.pitchWindow);return Number.isFinite(e)&&e>=0?e:Nr}function wn(e,t={}){let n=e?pe(e)||String(e).toUpperCase():null;if(!n)ke=null,qe=null,Yt=eu()||Nr,Ie=!!(t.keepMatchNowPlaying&&Ie);else{ke=n;let r=t.pitchWindow!==void 0?Number(t.pitchWindow):null,o=r!==null&&Number.isFinite(r)&&r>=0?r:eu();o===0?(qe=null,Yt=Nr):(qe=Ii(t.tempo),Yt=o>0?o:Nr),Ie=!!t.matchNowPlaying}jo()}function nh(e,t={}){let n=e?pe(e)||String(e).toUpperCase():null;if(!n){bn();return}if(t.matchNowPlaying){ru(n,t.tempo);return}let r=Ii(t.tempo);!Ie&&ke===n&&qe===r?bn():wn(n,{...t,tempo:r,matchNowPlaying:!1})}function ru(e,t=null){if(Ie){bn();return}let n=e?pe(e)||String(e).toUpperCase():null;n&&wn(n,{tempo:t,matchNowPlaying:!0})}function zo(e,t=null){if(!Ie)return;let n=e?pe(e)||String(e).toUpperCase():null;if(!n){ke=null,qe=null,jo();return}wn(n,{tempo:t,matchNowPlaying:!0})}function bn({keepMatchNowPlaying:e=!1}={}){if(e&&Ie){Wo();return}Ie=!1,wn(null)}function ou(){for(let e of Or(".crate-chip[data-camelot]")){let t=e.dataset?.crateNowPlaying==="true",n=Ie?t:!!(ke&&!t&&e.dataset?.camelot===ke);e.setAttribute?.("aria-pressed",String(n))}}function rh(){if(!ke)return Ie?"Diaton \xB7 Now Playing":"Diaton";let e=["Diaton",Gt(ke)];return qe!=null&&e.push(`\xB1${Yt}%`),Ho!=null&&e.push(String(Ho)),e.join(" \xB7 ")}function oh(){try{return String(globalThis.Spicetify?.Platform?.History?.location?.pathname??"")}catch{return""}}function Wo(){yn&&(yn.abort(),yn=null),Uo=null,Ho=null}function ah(){if(!ke){Wo();return}let e=[ke,qe,Yt,oh()].join("|");if(e===Uo)return;Wo(),Uo=e;let t=new AbortController;yn=t,Promise.resolve().then(()=>Yn({signal:t.signal})).then(n=>{t.signal.aborted||Uo!==e||(yn=null,!(!Array.isArray(n)||n.length===0||n.renderedOnly)&&(Ho=n.filter(r=>Di(ie[r.id]??r.info)).length,Ri()))}).catch(()=>{yn===t&&(yn=null)})}function ih(){Zn===null&&(Zn=setTimeout(()=>{Zn=null,Ri(),ou()},0))}function Ri(){let e=!!(ke||Ie),t=rh();for(let n of Or(".crateHeaderCol .crateheader"))n.textContent!==t&&(n.textContent=t);for(let n of Or(".crateHeaderCol"))if(e){let r=qe!=null?` within \xB1${Yt}% of ${Math.round(qe)} BPM`:"",i=ke?`Showing tracks that mix with ${ke}${r}${Ie?" (Match Now Playing)":""}. Click header or press Esc to clear.`:"Match Now Playing active \u2014 waiting for key data. Click header or press Esc to clear.";n.title!==i&&(n.title=i),n.setAttribute?.("data-filter-active","true")}else n.removeAttribute?.("title"),n.removeAttribute?.("data-filter-active")}function au(e){if(e){if(ke){let t=_e(e.dataset?.crateUri),n=t?ie[t]:null;e.classList?.toggle?.(Qn,!Di(n))}else if(e.classList?.contains?.(Qn)&&e.classList.remove(Qn),!Ie)return;ih()}}function jo(){if(ke)for(let e of Or(eh)){let t=e.dataset?.crateUri,n=t?t.split(":")[2]:null,r=n?ie[n]:null;e.classList?.toggle?.(Qn,!Di(r))}else for(let e of Or(`.${Qn}`))e.classList?.remove?.(Qn);ah(),Ri(),ou()}function tu(e,{shiftKey:t=!1}={}){let n=e.dataset?.camelot;if(!n)return;let r=t?null:Ii(e.dataset?.crateTempo);e.dataset?.crateNowPlaying==="true"?ru(n,r):nh(n,{tempo:r})}function nu(){Wo(),Zn!==null&&(clearTimeout(Zn),Zn=null),Pr&&(Pr.abort(),Pr=null)}function iu(){nu(),Pr=new AbortController;let{signal:e}=Pr;return document.addEventListener("click",t=>{let n=t.target;if(!(n instanceof Element)||n.closest("#crate-popover"))return;let r=n.closest(".crate-chip[data-camelot]");if(r){t.preventDefault(),t.stopPropagation(),tu(r,{shiftKey:t.shiftKey});return}(ke||Ie)&&!n.closest(".crate-header-grip")&&n.closest('.crateHeaderCol[data-filter-active="true"]')&&(t.preventDefault(),t.stopPropagation(),bn())},{capture:!0,signal:e}),document.addEventListener("keydown",t=>{if(t.key==="Escape"&&(ke||Ie)){if(th())return;bn();return}if(t.key!=="Enter"&&t.key!==" ")return;let n=t.target;if(!(n instanceof Element)||n.closest("#crate-popover"))return;let r=n.closest(".crate-chip[data-camelot]");r&&(t.preventDefault(),t.stopPropagation(),tu(r,{shiftKey:t.shiftKey}))},{signal:e}),nu}var Mt=(e,t=16)=>`<svg viewBox="0 0 16 16" width="${t}" height="${t}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${e}</svg>`,su=Mt('<path d="M3.5 3.5v9l6.5-4.5z" fill="currentColor" stroke="none"/><path d="M12.5 3.5v9"/>',14),qo=Mt('<circle cx="8" cy="8" r="6.25"/><path d="M5.25 8.25l1.9 1.9 3.6-3.9"/>',14),er=Mt('<circle cx="8" cy="8" r="6.25"/><path d="M5.25 8h5.5"/>',14),Ko=Mt('<path d="M8 2.25l6 10.5H2z"/><path d="M8 6.5v2.75"/><circle cx="8" cy="11.1" r="0.6" fill="currentColor" stroke="none"/>',14),cu=Mt('<rect x="5.25" y="5.25" width="8" height="8" rx="1.5"/><path d="M10.75 5.25V3.75a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h1.5"/>'),lu=Mt('<circle cx="8" cy="8" r="6.25"/><path d="M8 7.25v3.75"/><circle cx="8" cy="5" r="0.6" fill="currentColor" stroke="none"/>',12),uu=Mt('<path d="M2.75 3.5h10.5L9.25 8.5v4l-2.5 1.25V8.5z"/>'),du=Mt('<path d="M2.75 4h7.5M2.75 8h7.5M2.75 12h4.5"/><path d="M12 9.75v4.5M9.75 12h4.5"/>'),fu=Mt('<circle cx="8" cy="8" r="6.25"/><path d="M8 5.25v5.5M5.25 8h5.5"/>'),pu='<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M4 2.6v10.8a.6.6 0 0 0 .9.5l8.6-5.4a.6.6 0 0 0 0-1L4.9 2.1a.6.6 0 0 0-.9.5Z"/></svg>',mu='<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M2 2h1.5v12H2zM5.5 2.9v10.2a.5.5 0 0 0 .78.42l7.6-5.1a.5.5 0 0 0 0-.84l-7.6-5.1a.5.5 0 0 0-.78.42Z"/></svg>',hu='<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M12.5 2H14v12h-1.5zM2 2.9v10.2a.5.5 0 0 0 .78.42l7.6-5.1a.5.5 0 0 0 0-.84l-7.6-5.1A.5.5 0 0 0 2 2.9Z"/></svg>',Ni='<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path fill-rule="evenodd" d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h.5ZM6 7h4V5a2 2 0 0 0-4 0v2Z"/></svg>',vn=e=>`<svg viewBox="0 0 18 12" width="16" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${e}"/></svg>`;var vu="crate-popover",sh=220,ch='button:not([disabled]), [tabindex]:not([tabindex="-1"])',te=null,de=null,$r=null,xn=null,Xt=null,tr=null,Oi=!1;function lh(){return!te||te.hidden?[]:Array.from(te.querySelectorAll(ch))}function uh(){return te=m("div","crate-popover"),te.id=vu,te.setAttribute("role","dialog"),te.setAttribute("aria-label","Key details"),te.tabIndex=-1,te.hidden=!0,document.body.appendChild(te),te}function dh(e){return e==="audio-attributes-v2"||e==="attributes"?"Spotify's mixing data, as in its Mix view \xB7 still an estimate":"Spotify's older estimate \xB7 about 1 in 6 keys is wrong"}function gu(e){let t=_e(e);return t&&ie[t]||null}function fh(e){return!e||e.keySource==="attributes"||Number.isInteger(e.altKey)?!1:!!e.partial||!(e.v>=6)||!e.keySource}function yu(e,t,n){if(e.textContent="",e.className="crate-popover__note",e.innerHTML=lu,!t){e.appendChild(m("span","",dh(n)));return}let r=tl(t,{showKey:k.key,showCamelot:k.camelot});r.keyClass==="other"&&e.classList.add("crate-popover__note--uncertain");let o=m("span","crate-popover__note-lines");o.appendChild(m("span","",r.text)),r.tempoText&&o.appendChild(m("span","",r.tempoText)),e.appendChild(o)}var ph=[0,2,4,5,7,9,11],mh=[[1,1],[3,2],[6,4],[8,5],[10,6]];function hh(e){let t=el(e),n=new Set(t),r=t[0],o=k.camelot?so(e)?.fill:null,i=20,a=36,s=22,c="http://www.w3.org/2000/svg",l=(f,h)=>{let g=document.createElementNS(c,f);for(let[v,b]of Object.entries(h))g.setAttribute(v,String(b));return g},u=l("svg",{viewBox:`0 0 ${i*7} ${a}`,class:"crate-popover__keys",role:"img","aria-label":`Scale on a keyboard: ${Ja(e).join(", ")}`}),p=[],d=(f,h,g)=>{let v=l("circle",{cx:f,cy:h,r:g===r?3.25:2.75,class:g===r?"crate-popover__dot crate-popover__dot--tonic":"crate-popover__dot"});o&&v.setAttribute("style",`fill:${o}`),p.push(v)};ph.forEach((f,h)=>{u.appendChild(l("rect",{x:h*i+.5,y:.5,width:i-1,height:a-1,rx:2.5,class:n.has(f)?"crate-popover__key":"crate-popover__key crate-popover__key--off"})),n.has(f)&&d(h*i+i/2,a-7,f)});for(let[f,h]of mh){let g=h*i-6.5;u.appendChild(l("rect",{x:g,y:.5,width:13,height:s,rx:2,class:"crate-popover__black"})),n.has(f)&&d(g+6.5,s-6,f)}return p.forEach(f=>u.appendChild(f)),u}function gh(e,t,n){let r=m("button","crate-btn crate-btn--ghost crate-btn--icon");return r.type="button",r.innerHTML=e,r.title=t,r.setAttribute("aria-label",t),r.addEventListener("click",o=>{o.preventDefault(),o.stopPropagation(),n(r)}),r}function Vo(e,t,n){let r=ei(e),o=m("button","crate-popover__move");o.type="button";let i=r?`${r.tonic} ${r.mode}`:e;o.setAttribute("aria-label",`Show tracks that mix with ${Gt(e)}, ${t}`),o.title=`Show tracks that mix with ${Gt(e)}`;let a=m("span","crate-popover__move-text");return a.append(m("span","crate-popover__move-name",i),m("span","crate-popover__move-kind",t)),o.append(gt(e,{small:!0}),a),o.addEventListener("click",s=>{s.preventDefault(),s.stopPropagation(),wn(e,{tempo:n}),Ke()}),o}function yh(e,t){te.textContent="";let n=Ct(t.tempo,{precise:!0}),r=n.bpm?t.tempo:null,o=m("div","crate-popover__head"),i=m("div","crate-popover__heading");i.appendChild(m("span","crate-popover__title",`${e.tonic} ${e.mode}`)),n.bpm&&i.appendChild(m("span","crate-popover__sub",`${n.bpm} BPM${n.alternate?` \xB7 ${n.alternate.bpm} ${n.alternate.label}`:""}`)),o.append(gt(e.code),i),te.appendChild(o);let a=m("div","crate-popover__scale"),s=m("div","crate-popover__notes-line");s.append(m("span","crate-popover__notes",e.notes.join("  ")),gh(cu,"Copy notes",async h=>{try{await navigator.clipboard.writeText(e.notes.join(" ")),h.title="Copied",h.classList.add("crate-btn--done")}catch{h.title="Copy failed"}})),a.append(hh(e.code),s),te.appendChild(a);let c=Mr(e.code);te.appendChild(m("div","crate-popover__section","Mixes with"));let l=m("div","crate-popover__moves");l.append(Vo(c.adjacent[0],"\u22121",r),Vo(c.adjacent[1],"+1",r),Vo(c.relative,"relative",r),Vo(c.energy,"+2 energy",r)),te.appendChild(l);let u=m("div","crate-popover__actions"),p=m("button","crate-btn crate-btn--primary");if(p.type="button",p.innerHTML=`${uu}<span>Show matches</span>`,p.title="Filter compatible key + BPM (Shift+click any key badge for key only)",p.addEventListener("click",h=>{h.preventDefault(),h.stopPropagation(),wn(e.code,{tempo:h.shiftKey?null:r}),Ke()}),u.appendChild(p),t.uri){let h=m("button","crate-btn");h.type="button",h.innerHTML=`${du}<span>Build a set</span>`,h.addEventListener("click",g=>{g.preventDefault(),g.stopPropagation(),Ke(),document.dispatchEvent(new CustomEvent("crate-open-setbuilder",{detail:{uri:t.uri}}))}),u.appendChild(h)}te.appendChild(u);let d=m("div","crate-popover__note"),f=gu(t.uri);if(yu(d,f,t.source),te.appendChild(d),fh(f)){let h=_e(t.uri);if(!h)return;Xt=new AbortController;let{signal:g}=Xt,v=de;Pl(h,{signal:g}).then(()=>{if(g.aborted||!te||te.hidden||de!==v)return;let b=gu(t.uri);!b||b===f||(yu(d,b,t.source),$i())}).catch(()=>{})}}function $i(){if(!de||!de.isConnected||!te){Ke();return}let e=de.getBoundingClientRect();if(e.width===0||e.height===0||e.bottom<0||e.top>window.innerHeight){Ke();return}if(typeof getComputedStyle=="function"){let o=de,i=te;$c(o,i,{strategy:"fixed",placement:"bottom-start",middleware:[Rc(6),Pc({padding:8}),Nc({padding:8}),Oc({padding:8,apply({availableHeight:a,elements:s}){s.floating.style.maxHeight=`${Math.max(160,Math.floor(a))}px`}})]}).then(({x:a,y:s})=>{de!==o||!i||i.hidden||(i.style.left=`${Math.round(a)}px`,i.style.top=`${Math.round(s)}px`)}).catch(()=>{});return}let t=te.getBoundingClientRect(),n=e.bottom+6;n+t.height>window.innerHeight-8&&(n=Math.max(8,e.top-t.height-6));let r=Math.min(Math.max(8,e.left-4),Math.max(8,window.innerWidth-t.width-8));te.style.top=`${Math.round(n)}px`,te.style.left=`${Math.round(r)}px`}function bu(e){let t=ei(e.dataset.camelot);t&&(clearTimeout($r),xn&&(xn(),xn=null),Xt&&(Xt.abort(),Xt=null),te||uh(),de&&de!==e&&(de.removeAttribute("aria-controls"),de.removeAttribute("aria-expanded")),de=e,yh(t,{tempo:Number(e.dataset.crateTempo),source:e.dataset.crateSource||"audio-features",uri:e.dataset.crateUri||""}),te.hidden=!1,typeof getComputedStyle=="function"&&typeof ResizeObserver=="function"?xn=Dc(e,te,()=>$i()):$i(),e.setAttribute("aria-controls",vu),e.setAttribute("aria-expanded","true"))}function Ke({restoreFocus:e=!1}={}){if(clearTimeout($r),xn&&(xn(),xn=null),Xt&&(Xt.abort(),Xt=null),!te)return;let t=de,n=te.contains(document.activeElement);if(t&&(t.removeAttribute("aria-controls"),t.removeAttribute("aria-expanded")),de=null,te.hidden=!0,e&&n&&t?.isConnected){Oi=!0;try{t.focus()}finally{Oi=!1}}}function wu(){clearTimeout($r),$r=setTimeout(()=>Ke(),sh)}function Go(){clearTimeout($r)}function Pi(e){let t=e.target;return t instanceof Element?t.closest("[data-camelot]"):null}function xu(){if(tr)return Yo;tr=new AbortController;let{signal:e}=tr;return document.addEventListener("mouseover",t=>{if(!k.keyPopover)return;let n=Pi(t);if(n){Go(),n!==de&&bu(n);return}if(te&&t.target instanceof Node&&te.contains(t.target)){Go();return}de&&wu()},{signal:e}),document.addEventListener("mouseout",t=>{if(!de)return;let n=t.relatedTarget,r=Pi(t)===de,o=te&&t.target instanceof Node&&te.contains(t.target);if(!r&&!o)return;let i=n instanceof Node&&te&&te.contains(n),a=n instanceof Node&&(n===de||de.contains(n));i||a?Go():wu()},{signal:e}),document.addEventListener("focusin",t=>{if(!k.keyPopover||Oi)return;if(te&&t.target instanceof Node&&te.contains(t.target)){Go();return}let n=Pi(t);n&&bu(n)},{signal:e}),document.addEventListener("focusout",t=>{if(!de)return;let n=t.target===de,r=te&&t.target instanceof Node&&te.contains(t.target);if(!n&&!r)return;let o=t.relatedTarget,i=o instanceof Node&&(o===de||de.contains(o)),a=o instanceof Node&&te&&te.contains(o);!i&&!a&&Ke()},{signal:e}),document.addEventListener("keydown",t=>{if(!(!de||!te||te.hidden)){if(t.key==="Escape"){t.preventDefault(),t.stopImmediatePropagation(),Ke({restoreFocus:!0});return}if(t.key==="Tab"){let n=lh();if(n.length===0)return;if(t.target===de&&!t.shiftKey){t.preventDefault(),n[0].focus();return}if(t.target===n[0]&&t.shiftKey){t.preventDefault(),Ke({restoreFocus:!0});return}t.target===n[n.length-1]&&!t.shiftKey&&(t.preventDefault(),Ke({restoreFocus:!0}))}}},{capture:!0,signal:e}),window.addEventListener("blur",()=>Ke(),{signal:e}),Yo}function Yo(){Ke(),tr&&(tr.abort(),tr=null),te?.remove(),te=null}var ot="2.0.0";var Bi="spotify:track:",bh=/\/track\/([A-Za-z0-9]{22})/,wh=6,vh=15,xh=/^spotify:(?:episode|local):/,_h='[data-testid="tracklist-row"], .main-trackList-trackListRow',kh='[data-testid="playlist-tracklist"], [data-testid="track-list"], .main-trackList-indexable',Sh=1500;function Ah(e){return typeof e=="string"&&e.includes(Bi)?e:null}function _u(e){return typeof e=="string"&&xh.test(e)?e:null}var Fi=null;function Ch(e){if(Fi){let t=e[Fi];if(t&&typeof t=="object")return t}for(let t in e)if(t.startsWith("__reactFiber")&&e[t]&&typeof e[t]=="object")return Fi=t,e[t];for(let t of Object.keys(e)){let n=e[t];if(n&&typeof n=="object"&&("pendingProps"in n||"memoizedProps"in n))return n}return null}function Eh(e,t){let n=new WeakSet,r=[{node:e,depth:0}];for(;r.length>0;){let{node:o,depth:i}=r.pop();if(i>vh||n.has(o))continue;n.add(o);let a=t(o.uri)??t(o.item?.uri)??t(o.value?.item?.uri);if(a)return a;let s=i+1;o.props&&typeof o.props=="object"&&o.props!==o&&r.push({node:o.props,depth:s});let c=o.children??o.props?.children;if(Array.isArray(c))for(let l=c.length-1;l>=0;l-=1){let u=c[l];u&&typeof u=="object"&&r.push({node:u.props&&typeof u.props=="object"?u.props:u,depth:s})}else c&&typeof c=="object"&&r.push({node:c,depth:s})}return null}function ku(e,t){if(!e||typeof e!="object")return null;let n=Ch(e);if(!n)return null;let r=n.return;for(let i=0;r&&i<wh;i+=1,r=r.return){let a=r.memoizedProps,s=t(a?.uri)??t(a?.item?.uri)??t(a?.children?.props?.uri);if(s)return s}let o=n.pendingProps??n.memoizedProps;return o&&typeof o=="object"?Eh(o,t):null}function Th(e){return ku(e,Ah)}function Su(e){let t=e.getAttribute?.("data-uri")||e.getAttribute?.("data-context-item-uri");return typeof t=="string"?t:null}function Mh(e){let t=Th(e);if(t)return{uri:t,method:"fiber"};let n=Su(e);if(n?.startsWith(Bi))return{uri:n,method:"attribute"};let r=e.querySelectorAll?.('a[href*="/track/"]')??[];for(let o of r){let i=o.getAttribute?.("href")?.match(bh);if(i)return{uri:`${Bi}${i[1]}`,method:"link"}}return null}function Lh(e){return ku(e,_u)!==null||_u(Su(e))!==null||!!e.querySelector?.('a[href*="/episode/"]')?"other":!!e.matches?.(_h)||!!e.closest?.(kh)?"none":"other"}function Ih(){let e=globalThis.Spicetify;return String(e?.Platform?.History?.location?.pathname??"")}var Xo=null;function Dh(e){Xo!==null||!pi()||(Xo=setTimeout(()=>{Xo=null,bl(e)&&globalThis.Spicetify?.showNotification?.(gl,!0,8e3)},Sh),Xo?.unref?.())}function Qo(e){if(!e)return null;let t=Mh(e);try{let n=Ih();yl(e,t?t.method:Lh(e),n),t||Dh(n)}catch{}return t?t.uri:null}var Au="diaton-grid-layout-styles",ar="data-diaton-layout";var Rh=['[role="listbox"]','[role="dialog"]','[role="menu"]','[role="combobox"]','[data-encore-id="popover"]','[class*="search-searchResult"]',"header"].join(", "),qi=['[data-testid="playlist-tracklist"]','[data-testid="track-list"]',".main-trackList-indexable",'[role="grid"]','[role="table"]'].join(", "),Nh=[".main-trackList-trackListHeaderRow",'[data-testid="playlist-tracklist"] [role="row"]','[data-testid="track-list"] [role="row"]','[role="grid"] [role="row"]','[role="table"] [role="row"]'].join(", "),Ph=['[data-testid="tracklist-row"]',".main-trackList-trackListRow",".main-trackList-trackListRowGrid",'[data-testid="playlist-tracklist"] [role="row"]','[data-testid="track-list"] [role="row"]','[role="grid"] [role="row"]'].join(", "),Lt=new WeakMap,rr=new Map,Qt=new Set,at=new WeakMap,Cu=!1,Jt=!1,Br=!1,_n=0,or=0,Zo=null,Fr=-1,nr=null,Zt=null;function Tu(){if(Cu||typeof document>"u")return;let e=document.getElementById(Au);e||(e=document.createElement("style"),e.id=Au,document.head.appendChild(e)),e.textContent=`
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
  `,Cu=!0}function Ki(e){return typeof window>"u"?!1:!e||!e.closest("main")?!0:e.closest(Rh)!==null}function ea(e,t){let n=e.querySelector(".main-trackList-rowSectionEnd");if(n)return n;let r=t?'[role="columnheader"]':'[role="gridcell"]',o=e.querySelectorAll(`${r}:not(.crateSeparateCol)`);return o.length>0?o[o.length-1]:e.lastElementChild}function Jo(e=null){let t=e??(typeof document<"u"?document.querySelector?.("main")??null:null);if(!t)return[];let n=[];for(let r of t.querySelectorAll(Nh))Ki(r)||(r.classList.contains("main-trackList-trackListHeaderRow")||r.querySelector('[role="columnheader"]')!==null)&&n.push(r);return n}function Ui(e=null){let t=e??(typeof document<"u"?document.querySelector?.("main")??null:null);if(!t)return[];let n=[];for(let r of t.querySelectorAll(Ph))Ki(r)||r.classList.contains("main-trackList-trackListHeaderRow")||r.querySelector('[role="columnheader"]')!==null||(r.dataset.testid==="tracklist-row"||r.classList.contains("main-trackList-trackListRow")||r.querySelector('[role="gridcell"]')!==null)&&n.push(r);return n}function Hi(e,t){let n=[],r=0,o="";for(let a=0;a<e.length;a+=1){let s=e[a];if(s==="("||s==="["?r+=1:(s===")"||s==="]")&&(r-=1),r===0&&t(s)){let c=o.trim();c&&n.push(c),o=""}else o+=s}let i=o.trim();return i&&n.push(i),n}function Oh(e){let t=(e.match(/#[\w-]+/g)??[]).length,n=(e.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+(?:\([^)]*\))?/g)??[]).length,o=(e.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::?[\w-]+(?:\([^)]*\))?/g," ").match(/(^|[\s>+~])[a-z][\w-]*/gi)??[]).length;return t*1e4+n*100+o}function $h(e){let t=null,n=-1,r=o=>{for(let i=0;i<o.length;i+=1){let a=o[i];if(a.type===1){let s=a.style?.getPropertyValue("grid-template-columns");if(!s)continue;for(let c of Hi(a.selectorText,l=>l===",")){let l=!1;try{l=e.matches(c)}catch{l=!1}if(!l)continue;let u=Oh(c);u>=n&&(n=u,t=s)}}else if(a.cssRules){if(a.media&&!window.matchMedia(a.media.mediaText).matches)continue;r(a.cssRules)}}};for(let o of Array.from(document.styleSheets))try{r(o.cssRules)}catch{}return t}function Fh(e,t){let n=e;for(let r=0;n&&r<4;r+=1){let o=n.trim().match(/^var\(\s*(--[\w-]+)\s*(?:,([\s\S]*))?\)$/);if(!o)break;n=getComputedStyle(t).getPropertyValue(o[1]).trim()||(o[2]?o[2].trim():null)}return n}function Bh(e,t,n){let r=Hi(e,a=>/\s/.test(a)),o=r.length-1;for(;o>=0&&r[o].startsWith("[");)o-=1;if(o<0)return null;let i=o;for(;i>0&&r[i-1].startsWith("[");)i-=1;if(t>0){let a=r[o];if(a.startsWith("minmax(")&&a.endsWith(")")){let s=Hi(a.slice(7,-1),c=>c===",");if(s.length!==2)return null;r[o]=`minmax(max(${s[0]},${t}px),${s[1]})`}else r[o]=`minmax(${t}px,${a})`}return n>0&&r.splice(i,0,"[diaton]",`${n}px`),r.join(" ")}function Uh(e,t,n){let r=e.trim().split(/\s+/),o=[];for(let p=0;p<r.length;p+=1)/^[\d.]+px$/.test(r[p])&&o.push(p);if(o.length<3)return null;let i=o[o.length-1],a=parseFloat(r[i]),c=Math.max(0,t-a)+n;if(c<=.5)return null;let l=o.slice(1,-1).sort((p,d)=>parseFloat(r[d])-parseFloat(r[p])),u=0;for(let p of l){let d=parseFloat(r[p]),f=Math.max(0,d-120),h=Math.min(c-u,f);if(h>0&&(r[p]=`${d-h}px`,u+=h),c-u<=.5)break}if(u<=0)return null;if(n>0){let p=Math.max(0,u-n);r[i]=`${a+p}px`,r.splice(i,0,`${n}px`)}else r[i]=`${a+u}px`;return r.join(" ")}function Hh(e){let t=getComputedStyle(e).gridTemplateColumns.trim().split(/\s+/).filter(n=>/^[\d.]+px$/.test(n));return t.length>0?parseFloat(t[t.length-1]):0}function Wi(e,t){let n=t?.originalInline??"";n?e.style.setProperty("grid-template-columns",n):e.style.removeProperty("grid-template-columns")}function Wh(e){let t=Lt.get(e);Wi(e,t),Lt.delete(e),e.removeAttribute(ar)}function zh(e){let t=e.querySelectorAll(".crateSeparateCol").length,n=Math.max(0,e.childElementCount-t);return`${e.className}|${e.getAttribute("aria-colcount")??""}|${n}`}function jh(e,t,n){let r=[];for(let s of e){let c=Lt.get(s),l=s.style.getPropertyValue("grid-template-columns");c?l&&l!==c.appliedTemplate&&(c.originalInline=l):(c={node:s,originalInline:l,appliedTemplate:"",signature:"",strategy:""},Lt.set(s,c));let u=`${t}|${n}|${c.strategy==="px"?Math.round(s.clientWidth):""}`;!Jt&&c.signature===u&&l===c.appliedTemplate||r.push({node:s,record:c,candidateTemplate:null,computedColumns:"",strategy:""})}if(r.length===0)return;for(let s of r)Wi(s.node,s.record);let o=new Map;for(let s of r){let c=s.record.originalInline||null,l=c?`inline:${c}`:zh(s.node);if(o.has(l))s.candidateTemplate=o.get(l)??null;else{c||(rr.has(l)||rr.set(l,$h(s.node)),c=rr.get(l)??null);let u=Fh(c,s.node);s.candidateTemplate=u&&!/^\s*var\(/.test(u)?Bh(u,t,n):null,o.set(l,s.candidateTemplate)}s.candidateTemplate||(s.computedColumns=getComputedStyle(s.node).gridTemplateColumns)}let i=[];for(let s of r)s.candidateTemplate&&(s.node.style.setProperty("grid-template-columns",s.candidateTemplate,"important"),t<=0?s.strategy="css":i.push(s));let a=[];if(i.length>0){let s=new Map;for(let c of i){let l=c.candidateTemplate,u=s.get(l);u===void 0&&(u=Hh(c.node)>=t-1,s.set(l,u)),u?c.strategy="css":a.push(c)}}if(a.length>0){for(let s of a)Wi(s.node,s.record);for(let s of a)s.computedColumns=getComputedStyle(s.node).gridTemplateColumns}for(let s of r){if(s.strategy)continue;let c=Uh(s.computedColumns,t,n);c&&(s.node.style.setProperty("grid-template-columns",c,"important"),s.strategy="px")}for(let s of r){let{node:c,record:l,strategy:u}=s;l.strategy=u,l.appliedTemplate=c.style.getPropertyValue("grid-template-columns"),l.signature=`${t}|${n}|${u==="px"?Math.round(c.clientWidth):""}`,c.setAttribute(ar,u||"none")}}function zi(e){return e.querySelector(".crateCell, .crateHeaderCol")!==null}function ji(e,t){if(!t.appliedTemplate)return;let n=e.style.getPropertyValue("grid-template-columns"),r=Lt.get(e);r?(n&&n!==r.appliedTemplate&&n!==t.appliedTemplate&&(r.originalInline=n),r.appliedTemplate=t.appliedTemplate,r.signature=t.signature,r.strategy=t.strategy):(r={node:e,originalInline:n!==t.appliedTemplate?n:"",appliedTemplate:t.appliedTemplate,signature:t.signature,strategy:t.strategy},Lt.set(e,r)),n!==t.appliedTemplate&&e.style.setProperty("grid-template-columns",t.appliedTemplate,"important");let o=t.strategy||"none";e.getAttribute(ar)!==o&&e.setAttribute(ar,o)}function Eu(e){return e?.appliedTemplate?{appliedTemplate:e.appliedTemplate,strategy:e.strategy,signature:e.signature}:null}function qh(e,t){if(typeof document>"u"||!e||!zi(e))return;Tu();let r=ea(e,t)?.parentElement;if(!r)return;let o=e.closest(qi)??document.body,i=at.get(o),a=i?t?i.header:i.row:null;if(a?.appliedTemplate){ji(r,a);return}if(!Br&&typeof getComputedStyle=="function")try{if(getComputedStyle(r).display==="grid"){ta();return}}catch{}Vi()}function ta(){if(!(typeof document>"u"||Br)){Br=!0;try{Tu();let e=new Map,t=new Set,n=i=>{let a=i.closest(qi)??document.body,s=e.get(a);return s||(s={headerGrids:[],rowGrids:[],headerEndCell:null,widestRowEndCell:null,widestRowRank:-1,columnCells:[]},e.set(a,s)),s},r=(i,a)=>{let s=ea(i,a),c=s?.parentElement;if(!c)return;if(!zi(i)){c.hasAttribute(ar)&&t.add(c);return}if(getComputedStyle(c).display!=="grid")return;let l=n(i);if(a?l.headerGrids.push(c):l.rowGrids.push(c),l.columnCells.length<10){let p=i.querySelector(".crateSeparateCol");p&&l.columnCells.push(p)}if(a){l.headerEndCell||(l.headerEndCell=s);return}let u=(s.textContent?.length??0)+s.childElementCount*10;u>l.widestRowRank&&(l.widestRowRank=u,l.widestRowEndCell=s)};for(let i of Jo())r(i,!0);for(let i of Ui())r(i,!1);let o=document.querySelector("main");if(o)for(let i of o.querySelectorAll(`[${ar}]`))zi(i)||t.add(i);for(let i of t)Wh(i);for(let[i,a]of e.entries()){Jt&&at.delete(i);let s=at.get(i),c=i.style?.getPropertyValue?.("--grid-template-columns")?.trim()||"",l=0;if(a.columnCells.length>0){for(let x of a.columnCells){let S=parseFloat(x.style?.width||""),C=Number.isFinite(S)&&S>0?Math.ceil(S):Math.ceil(x.getBoundingClientRect().width);l=Math.max(l,C)}l<=0&&(l=160)}let u=0;if(l===0){let x=0;a.headerEndCell&&(x=Math.max(x,Math.ceil(a.headerEndCell.getBoundingClientRect().width))),a.widestRowEndCell&&(x=Math.max(x,Math.ceil(a.widestRowEndCell.getBoundingClientRect().width))),u=!Jt&&s?Math.max(s.endMinWidth,x):x}let p=a.rowGrids[0]??a.headerGrids[0],d=Math.round(p?.clientWidth??0),f=a.headerGrids.length===0||!!s?.header?.appliedTemplate,h=a.rowGrids.length===0||!!s?.row?.appliedTemplate,g=s?.header?.strategy==="px"||s?.row?.strategy==="px";if(!Jt&&s&&f&&h&&s.nativeVar===c&&s.endMinWidth===u&&s.extraWidth===l&&(!g||Math.abs(s.clientWidth-d)<=1)){if(s.header)for(let x of a.headerGrids)ji(x,s.header);if(s.row)for(let x of a.rowGrids)ji(x,s.row);continue}let v=[...a.headerGrids,...a.rowGrids];jh(v,u,l);let b=a.headerGrids.length>0?Eu(Lt.get(a.headerGrids[0])):s?.header??null,T=a.rowGrids.length>0?Eu(Lt.get(a.rowGrids[0])):s?.row??null;(b||T)&&at.set(i,{nativeVar:c,header:b,row:T,endMinWidth:u,extraWidth:l,clientWidth:d})}}finally{Br=!1}}}function Mu(){if(typeof document>"u"||typeof window>"u")return;let e=document.querySelector("main");if(e&&(!nr&&typeof ResizeObserver=="function"&&(nr=new ResizeObserver(()=>{let t=Math.round(Zo?.clientWidth??0);Fr>=0&&Math.abs(t-Fr)<=1||(Fr=t,rr.clear(),at=new WeakMap,Vi(!0))})),nr&&Zo!==e&&(nr.disconnect(),Fr=Math.round(e.clientWidth??0),nr.observe(e),Zo=e),!Zt&&typeof MutationObserver=="function"&&(Zt=new MutationObserver(t=>{or||Br||!t.some(r=>{let o=r.target;if(!o?.style)return!1;let i=Lt.get(o);if(i)return o.style.getPropertyValue("grid-template-columns")!==i.appliedTemplate;let a=at.get(o);return a?o.style.getPropertyValue("--grid-template-columns").trim()!==a.nativeVar:!1})||(or=requestAnimationFrame(()=>{or=0,rr.clear(),at=new WeakMap,Jt=!0;try{ta()}finally{Jt=!1}}))})),Zt)){let t=0;for(let n of Qt)n.isConnected||(t+=1);if(t>0){Zt.disconnect();for(let n of Array.from(Qt))n.isConnected?Zt.observe(n,{attributes:!0,attributeFilter:["style"]}):Qt.delete(n)}for(let n of e.querySelectorAll(qi))Qt.has(n)||(Zt.observe(n,{attributes:!0,attributeFilter:["style"]}),Qt.add(n));for(let n of Jo(e)){let o=ea(n,!0)?.parentElement;o&&!Qt.has(o)&&(Zt.observe(o,{attributes:!0,attributeFilter:["style"]}),Qt.add(o))}}}function Vi(e=!1){typeof requestAnimationFrame=="function"&&(e&&(Jt=!0,at=new WeakMap),Mu(),_n&&cancelAnimationFrame(_n),_n=requestAnimationFrame(()=>{_n=0;try{ta()}catch(t){console.error("Diaton: tracklist grid layout error:",t)}finally{Jt=!1}}))}function Kh(){nr?.disconnect(),Zt?.disconnect(),Qt.clear(),_n&&typeof cancelAnimationFrame=="function"&&cancelAnimationFrame(_n),or&&typeof cancelAnimationFrame=="function"&&cancelAnimationFrame(or),_n=0,or=0,Zo=null,Fr=-1,at=new WeakMap}var fe={isInsideSearchBarDropdown:Ki,getRowInsertionPoint:ea,getHeaderRows:Jo,getTrackRows:Ui,getAllHeaderRows:()=>Jo(),getAllTrackRows:()=>Ui(),syncRowGrid:qh,fitGridsNow:ta,scheduleFit:Vi,bindObservers:Mu,clearGroupCache:()=>{at=new WeakMap},clearSpecCache:()=>{rr.clear(),at=new WeakMap},cleanup:Kh};var Vh=550,Gh=96,Yh=5e3,Xh="display:inline-flex;align-items:center;justify-content:center;min-width:110px;margin-right:14px;flex-shrink:0;z-index:10;",Qh="display:inline-flex;align-items:center;justify-content:center;min-width:110px;margin-right:14px;flex-shrink:0;",Yi=null,It=!1,na=new WeakMap,ir=new Set,ra=new Set;ko(()=>{ra.clear()});function Lu(e){Yi=e}function Iu(){It=!1,na=new WeakMap,ir.clear(),ra.clear()}function Du(e=k.columnWidth){return It?Math.min(e,Gh):e}var Ru=()=>typeof window<"u"&&Number.isFinite(window.innerWidth)?window.innerWidth<Vh:!1,Zh=new Set(["bpm","key","tempo","tonalidad","tonart","tonalit\xE9","tom","\u30AD\u30FC","\u0442\u043E\u043D\u0430\u043B\u044C\u043D\u043E\u0441\u0442\u044C","\uD0A4"]);function Nu(e=null){let t=fe.getHeaderRows(e);if(t.length===0)return e&&na.has(e)?na.get(e):!1;let n=!1;for(let r of t){for(let o of r.querySelectorAll('[role="columnheader"]'))if(!o.closest(".crateHeaderCol")&&Zh.has(o.textContent.trim().toLowerCase())){n=!0;break}if(n)break}return e&&na.set(e,n),n}function Jh(e=k){return!!(e.energy||e.danceability||e.acousticness||e.instrumentalness||e.liveness||e.loudness||e.speechiness||e.valence||e.timeSignature||e.popularity||e.year)}function Pu(e){return!!(e||k.key||k.camelot||Jh(k))}function oa(e,t,{mixing:n=It}={}){return[e??"",t?.key??"",t?.mode??"",t?.tempo??"",t?.altKey??"",t?.altMode??"",t?.popularity??"",t?.release_date??"",t?.v??"",n?"mix":"",Bc()].join("|")}function eg(e,t){let n=e.lastElementChild;return n&&n!==t?n:null}function Gi(e=document){e.querySelectorAll(".crateHeaderCol, .crateCell").forEach(t=>{t.closest('[data-testid="recommended-track"]')||t.remove()})}function tg(e=document){e.querySelectorAll(".crateCell").forEach(t=>t.remove())}function aa(e,{persist:t=!0}={}){let n=bo(e);if(n==null)return null;k.columnWidth=n,t&&Er();let r=Du(n);return document.querySelectorAll(".crateSeparateCol").forEach(o=>{o.style.width=o.style.minWidth=`${r}px`}),fe.scheduleFit(!0),n}function ng(e){let t=e.querySelector(".crate-header-grip");if(!k.separateColumn){t?.remove();return}if(t)return;t=m("span","crate-header-grip"),t.setAttribute("role","separator"),t.setAttribute("aria-orientation","vertical"),t.setAttribute("aria-label","Resize Diaton column"),t.tabIndex=0;let n=!1,r=0,o=k.columnWidth,i=s=>{aa(s,{persist:!0}),document.dispatchEvent(new CustomEvent("crate-config-changed"))};t.addEventListener("pointerdown",s=>{s.button===0&&(s.preventDefault(),s.stopPropagation(),n=!0,r=s.clientX,o=k.columnWidth,t.classList.add("crate-header-grip--dragging"),t.setPointerCapture?.(s.pointerId))}),t.addEventListener("pointermove",s=>{if(!n)return;s.preventDefault();let c=bo(o+(s.clientX-r));aa(c,{persist:!1})});let a=s=>{n&&(n=!1,t.classList.remove("crate-header-grip--dragging"),t.releasePointerCapture?.(s.pointerId),i(k.columnWidth))};t.addEventListener("pointerup",a),t.addEventListener("pointercancel",a),t.addEventListener("click",s=>{s.preventDefault(),s.stopPropagation()}),t.addEventListener("dblclick",s=>{s.preventDefault(),s.stopPropagation(),i(ze.columnWidth)}),t.addEventListener("keydown",s=>{s.key==="ArrowRight"?(s.preventDefault(),i(k.columnWidth+10)):s.key==="ArrowLeft"?(s.preventDefault(),i(k.columnWidth-10)):s.key==="Home"&&(s.preventDefault(),i(ze.columnWidth))}),e.appendChild(t)}function Ou(e,t,n){let r=t.parentElement;if(!r)return;if(k.separateColumn){let i=t!==e&&t.parentElement===r?t:eg(r,e);e.classList.contains("crateSeparateCol")||(e.classList.add("crateSeparateCol"),e.style.cssText="");let s=n?"columnheader":"gridcell";e.getAttribute("role")!==s&&e.setAttribute("role",s);let c=`${Du(k.columnWidth)}px`;e.style.width!==c&&(e.style.width=c),e.style.minWidth!==c&&(e.style.minWidth=c),i&&(e.parentElement!==r||e.nextElementSibling!==i)&&r.insertBefore(e,i);return}e.classList.remove("crateSeparateCol"),e.removeAttribute("role");let o=n?Qh:Xh;e.style.cssText!==o&&(e.style.cssText=o),t.firstElementChild!==e&&t.insertBefore(e,t.firstChild)}function rg(e,t,n){let r=m("span",null,t),o=e.querySelector('[role="columnheader"] span');if(o){r.className=o.className;for(let{name:i,value:a}of Array.from(o.attributes))i!=="class"&&i!=="style"&&r.setAttribute(i,a)}else r.className="encore-text encore-text-body-small",r.style.color="var(--spice-subtext, #b3b3b3)",r.style.fontSize="12px",r.style.fontWeight="400";return n&&r.classList.add(n),r}function og(e,{syncGrid:t=!0}={}){let n=fe.getRowInsertionPoint(e,!0);if(!n)return;n.classList.add("diaton-end-cell");let r=e.querySelector(".crateHeaderCol");r||(r=m("div","crateHeaderCol"),r.appendChild(rg(e,"Diaton","crateheader"))),ng(r),Ou(r,n,!0),t&&fe.syncRowGrid(e,!0)}function Xi(e,{syncGrid:t=!0}={}){let n=fe.getRowInsertionPoint(e,!1);if(!n)return null;n.classList.add("diaton-end-cell");let r=e.querySelector(".crateCell");return r||(r=m("div","crateCell")),Ou(r,n,!1),t&&fe.syncRowGrid(e,!1),r}function ag(e,t,{trackUri:n=""}={}){let r=!!n&&!ir.has(n);if(r){if(ir.size>=Yh){let s=ir.values().next().value;s!==void 0&&ir.delete(s)}ir.add(n)}let o=m("div",r?"crate-info crate-animate":"crate-info"),i=m("div","crate-top");if(k.key||k.camelot){let s=ge(e.key,e.mode),c=ht(e.key,e.mode,{showKey:k.key,showCamelot:k.camelot}),l=Jn(),u=!!(!l.matchNowPlaying&&s&&l.code===s),p=!!s&&Xn(e),d=s?`${Re(e.key,e.mode)} (${s})`:void 0,f=gn(k.camelot&&s?s:"",c,{interactive:!!s,pressed:u,camelot:s||"",tempo:e.tempo,source:e.source||e.keySource||"audio-features",uri:n,uncertain:p,ariaLabel:p?`${d}, ${Bo}`:d});i.appendChild(f)}if(t){let s=je(e.tempo);if(s){let c=m("span","crate-bpm");c.appendChild(m("span","crate-bpm__value",s.replace(/ BPM$/,""))),s.endsWith(" BPM")&&c.appendChild(m("span","crate-bpm__unit"," BPM")),i.appendChild(c)}}i.childElementCount>0&&o.appendChild(i);let a=qn(e,k);if(a.length>0){let s=m("div","crate-meta");a.forEach((c,l)=>{s.appendChild(m("span","crate-meta__item",c)),l<a.length-1&&s.appendChild(m("span","crate-meta__sep","\xB7"))}),o.appendChild(s)}return o}function Ur(e,t=!1,{syncGrid:n=!0,mixing:r,trackUri:o}={}){if(!e||fe.isInsideSearchBarDropdown(e))return;if(t||(t=e.closest?.('[data-testid="recommended-track"]')!==null),!t&&!k.playlist){e.querySelector?.(".crateCell")?.remove();return}if(t&&!k.recommendations){e.querySelector?.(".crateCell")?.remove();return}let i;if(typeof r=="boolean")i=r;else{let f=t?null:e.closest?.($u)??null;i=!t&&k.hideWithMixing&&Nu(f)}It=i;let a=k.bpm&&!i;if(!Pu(a)){e.querySelector?.(".crateCell")?.remove();return}let s=e.querySelector?.(".crate-info")!==null,c=o!==void 0?o:Qo(e),l=Ro(c)?null:_e(c);if(!c||!l){e.dataset.crateSkip=c||"non-track",s&&e.querySelector?.(".crate-info")?.remove(),delete e.dataset.crateUri,delete e.dataset.crateVer,delete e.dataset.crateQueued,e.classList?.remove?.("crate-dimmed");return}if(delete e.dataset.crateSkip,!t&&Ru())return;e.dataset.crateUri=c;let u=Xi(e,{syncGrid:n}),p=ie[l];if(!p){s&&e.querySelector?.(".crate-info")?.remove(),Ht(l)?(e.dataset.crateVer="miss",delete e.dataset.crateQueued):(e.dataset.crateQueued=l,Yi?.(l,e)),n&&fe.scheduleFit();return}delete e.dataset.crateQueued,!pn(p)&&!ra.has(l)&&(ra.add(l),Yi?.(l,e));let d=oa(l,p,{mixing:i});if(s&&e.dataset.crateVer===d){n&&fe.scheduleFit();return}e.dataset.crateVer=d,u&&(u.textContent="",u.appendChild(ag(p,a,{trackUri:c}))),au(e),n&&fe.scheduleFit()}var $u=["main .main-trackList-indexable",'main [data-testid="playlist-tracklist"]','main [data-testid="track-list"]','main [role="grid"]'].join(", ");function Fu(){let e=[...document.querySelectorAll($u)].filter(t=>!fe.isInsideSearchBarDropdown(t));return e.filter(t=>!e.some(n=>n!==t&&n.contains(t)))}function Bu(e,t){if(!e)return;if(!k.playlist){Gi(e),fe.scheduleFit(!0);return}if(Ru()){Gi(e),fe.scheduleFit(!0);return}It=k.hideWithMixing&&Nu(e);let n=k.bpm&&!It;if(!Pu(n)){Gi(e),fe.scheduleFit(!0);return}let r=fe.getHeaderRows(e);for(let a of r)og(a,{syncGrid:!1});let o=Jn();(o.code||o.matchNowPlaying||e.querySelector('.crate-dimmed, .crateHeaderCol[data-filter-active="true"]'))&&jo();let i=[];for(let a of fe.getTrackRows(e)){let s=a.closest('[data-testid="recommended-track"]')!==null;if(s&&!k.recommendations)continue;let c=a.querySelector(".crateCell")!==null,l=a.querySelector(".crate-info")!==null,u=Qo(a),p=_e(u);if(p)a.dataset.crateSkip&&delete a.dataset.crateSkip;else if(a.dataset.crateSkip===(u||"non-track"))continue;let d=p?ie[p]:null;if(c&&l&&p&&d&&a.dataset.crateUri===u&&a.dataset.crateVer===oa(p,d,{mixing:It})){i.push(a);continue}if(p&&d){Ur(a,s,{syncGrid:!1,mixing:It,trackUri:u}),i.push(a);continue}if(p&&(Xi(a,{syncGrid:!1}),i.push(a)),!l&&p&&(a.dataset.crateQueued===p&&!ie[p]||a.dataset.crateVer==="miss"&&Ht(p)))continue;let f=_e(a.dataset.crateUri),h=l&&(u&&u!==a.dataset.crateUri||f&&ie[f]&&a.dataset.crateVer!==oa(f,ie[f],{mixing:It}));(!a.classList.contains("crate-observed")||!l||h)&&(a.classList.add("crate-observed"),t.observe(a))}for(let a of r)fe.syncRowGrid(a,!0);for(let a of i)fe.syncRowGrid(a,!1)}function Uu(e,t){if(!e)return;if(!k.recommendations){tg(e);return}let n=[],r=e.querySelectorAll('[data-testid="tracklist-row"], .main-trackList-trackListRow, [role="row"]');for(let o of r){if(o.querySelector('[role="columnheader"]'))continue;let i=o.querySelector(".crateCell")!==null,a=o.querySelector(".crate-info")!==null,s=Qo(o),c=_e(s);if(!c&&o.dataset.crateSkip===(s||"non-track"))continue;let l=c?ie[c]:null;if(i&&a&&c&&l&&o.dataset.crateUri===s&&o.dataset.crateVer===oa(c,l,{mixing:!1})){n.push(o);continue}if(c&&l){Ur(o,!0,{syncGrid:!1,mixing:!1,trackUri:s}),n.push(o);continue}c&&(Xi(o,{syncGrid:!1}),n.push(o)),!(!a&&c&&o.dataset.crateQueued===c&&!ie[c])&&(!a&&c&&o.dataset.crateVer==="miss"&&Ht(c)||(!o.classList.contains("crate-observed")||!a)&&(o.classList.add("crate-observed"),t.observe(o)))}for(let o of n)fe.syncRowGrid(o,!1)}function ia(){Er(),document.dispatchEvent(new CustomEvent("crate-config-changed"))}function it(e,t){let n=m("div","crate-row"),r=m("div","crate-row__text");r.appendChild(m("div","crate-row__label",e)),t&&r.appendChild(m("div","crate-row__hint",t));let o=m("div","crate-row__control");return n.append(r,o),{row:n,control:o}}function sr(e){return m("h3","crate-section",e)}function Se(e,t,n,r){let{row:o,control:i}=it(e,t),a=m("button","crate-switch");return a.type="button",a.setAttribute("role","switch"),a.setAttribute("aria-checked",String(!!k[n])),a.setAttribute("aria-label",e),a.addEventListener("click",()=>{let s=a.getAttribute("aria-checked")!=="true";a.setAttribute("aria-checked",String(s)),k[n]=s,ia(),r?.(s)}),i.appendChild(a),o}function Qi(e,t,n,r,o){let{row:i,control:a}=it(e,t),s=m("div","crate-segmented");s.setAttribute("role","radiogroup"),s.setAttribute("aria-label",e);let c=[],l=(u,p=!1)=>{let d=r[u];d&&(k[n]=d.value,c.forEach((f,h)=>{let g=h===u;f.setAttribute("aria-checked",String(g)),f.tabIndex=g?0:-1}),p&&c[u].focus(),ia(),o?.(d.value))};return r.forEach((u,p)=>{let d=k[n]===u.value,f=m("button","crate-segmented__item",u.label);f.type="button",f.setAttribute("role","radio"),f.setAttribute("aria-checked",String(d)),f.tabIndex=d?0:-1,f.addEventListener("click",()=>l(p)),f.addEventListener("keydown",h=>{h.key==="ArrowRight"||h.key==="ArrowDown"?(h.preventDefault(),l((p+1)%r.length,!0)):(h.key==="ArrowLeft"||h.key==="ArrowUp")&&(h.preventDefault(),l((p-1+r.length)%r.length,!0))}),c.push(f),s.appendChild(f)}),!c.some(u=>u.tabIndex===0)&&c[0]&&(c[0].tabIndex=0),a.appendChild(s),i}function Hu(e,t,n,r,o){let i=u=>r.find(d=>d.value===u)?.hint||t,{row:a,control:s}=it(e,i(k[n])),c=a.querySelector(".crate-row__hint"),l=m("select","crate-field crate-select");l.setAttribute("aria-label",e);for(let u of r){let p=m("option","",u.label);p.value=u.value,k[n]===u.value&&(p.selected=!0),l.appendChild(p)}return l.addEventListener("change",()=>{k[n]=l.value,c&&(c.textContent=i(l.value)),ia(),o?.(l.value)}),s.appendChild(l),a}function Wu(){let{row:e,control:t}=it("Column width",`Width of the Diaton column, ${go}\u2013${yo} px.`),n=m("input","crate-field");n.type="number",n.min=String(go),n.max=String(yo),n.step="1",n.value=String(k.columnWidth),n.setAttribute("aria-label","Column width"),n.style.width="var(--crate-field-w-sm)",n.style.textAlign="right";let r=()=>{let o=aa(n.value,{persist:!0});o!=null?(n.value=String(o),document.dispatchEvent(new CustomEvent("crate-config-changed"))):n.value=String(k.columnWidth)};return n.addEventListener("change",r),n.addEventListener("keydown",o=>{o.key==="Enter"&&r()}),t.appendChild(n),e}function Zi(e,t,n,{password:r=!1,placeholder:o="",onChange:i}={}){let{row:a,control:s}=it(e,t),c=m("input","crate-field");return c.type=r?"password":"text",c.placeholder=o,c.value=k[n]??"",c.setAttribute("aria-label",e),c.style.width="var(--crate-field-w)",c.addEventListener("change",()=>{k[n]=r?c.value.trim():c.value.trim().replace(/\/+$/,""),ia(),i?.(k[n])}),s.appendChild(c),a}function zu(e,t,n,r){let{row:o,control:i}=it(e,t),a=m("button","crate-btn",n);return a.type="button",a.addEventListener("click",()=>r(a)),i.appendChild(a),o}function cr(e,t){let n=m("a","crate-btn crate-btn--ghost",e);return n.href=t,n.target="_blank",n.rel="noopener noreferrer",n}function lr(e){let t=m("div","crate-setup__command"),n=m("code","crate-code",e),r=m("button","crate-btn crate-btn--ghost","Copy");return r.type="button",r.setAttribute("aria-label",`Copy ${e}`),r.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(e),r.textContent="Copied"}catch{r.textContent="Select and copy"}}),t.append(n,r),t}var ig="http://127.0.0.1:8787",Vu="https://github.com/akarm13/diaton/blob/main/docs/HELPER.md",Gu="https://github.com/akarm13/diaton/blob/main/docs/BRIDGE.md#updating",Yu=`git+https://github.com/akarm13/diaton@v${ot}#subdirectory=helper`,Xu=`uv tool install --python 3.13 "${Yu}"`,Ji=`uv tool install --reinstall --python 3.13 "${Yu}"`,es="diaton-helper setup",Qu="diaton-helper restart",sg="1.2.0",Zu="https://docs.astral.sh/uv/getting-started/installation/",Ju="https://ffmpeg.org/download.html",cg=2e3,lg=900*1e3,ug=600*1e3,dg=1200*1e3,ur=15e3,fg=600*1e3,pg=8e3,mg=3,ed=new Set(["localhost","127.0.0.1","::1","[::1]"]),hg=/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;function ju(e){if(typeof e!="string")return null;let t=/^v?(\d{1,6})(?:\.(\d{1,6}))?(?:\.(\d{1,6}))?(?:[-+][0-9A-Za-z.+-]*|\.[A-Za-z][0-9A-Za-z.+-]*)?$/.exec(e.trim());return t?[Number(t[1]),Number(t[2]??0),Number(t[3]??0)]:null}function ts(e,t){let n=ju(e),r=ju(t);if(!n||!r)return null;for(let o=0;o<3;o+=1)if(n[o]!==r[o])return n[o]-r[o];return 0}function td(e,t=sg){let n=ts(e,t),r=typeof e=="string"?e.trim():"";return n===null?{state:"unknown",ok:!1,installed:null,reported:r,needed:t}:{state:n<0?"outdated":"current",ok:n>=0,installed:r.replace(/^v/,""),reported:r,needed:t}}function ns(e,{local:t=!0,short:n=!1}={}){let r=e?.state?e:td(e);if(r.ok)return"";let o=t?"helper":"bridge",i=t?"To update it: Diaton settings \u2192 Downloads.":'To update it, see "Updating" in docs/BRIDGE.md.';if(n){let s=r.state==="unknown"?`its version could not be read; Diaton needs ${r.needed}`:`${r.installed}; Diaton needs ${r.needed}`;return`The download ${o} is out of date (${s}). Downloads still work. ${i}`}return`${r.state==="unknown"?`The ${o}'s version could not be read, so Diaton is treating it as older than the ${r.needed} it needs.`:`The ${o} is version ${r.installed}; this version of Diaton needs ${r.needed} or newer.`} Downloads still work, but fixes in this version of Diaton need the newer ${o}.`}function yt(e=k.endpoint){return String(e||"").trim().replace(/\/+$/,"")||ig}function bt(e=k.endpoint){try{return ed.has(new URL(yt(e)).hostname.toLowerCase())}catch{return!1}}function sa(e=k.endpoint){return bt(e)?"the helper":"the bridge"}function nd(e=k.endpoint){return bt(e)?"The helper":"The bridge"}function kn(e){return`${nd()} replied ${e}`}function Dt({endpoint:e=k.endpoint,token:t=k.token,json:n=!0}={}){let r={},o=!String(e||"").trim(),i=String(t||"").trim();return i&&!o&&(r.Authorization=`Bearer ${i}`),n&&(r["Content-Type"]="application/json"),r}function qu(e){let t=Math.round(e/6e4);return`${t} minute${t===1?"":"s"}`}function gg(e,t){return new Promise((n,r)=>{if(t?.aborted){r(t.reason??new DOMException("Aborted","AbortError"));return}let o=setTimeout(()=>{t&&t.removeEventListener("abort",i),n()},e),i=()=>{clearTimeout(o),r(t.reason??new DOMException("Aborted","AbortError"))};t&&t.addEventListener("abort",i,{once:!0})})}function yg(e,t){return t?.aborted||!e?!1:e.status!=null?e.status>=500||e.status===408||e.status===429:!0}function rs(e){let t=String(e||"").trim();if(!t)return!1;try{let n=new URL(t);return!(n.protocol==="https:"||n.protocol==="http:"&&ed.has(n.hostname.toLowerCase()))}catch{return!0}}function rd(e){let t=String(e||"").split(":")[2];if(!t)throw new Error(`Invalid Spotify track URI: ${e}`);return`https://open.spotify.com/track/${t}`}function os(e){return`https://tidal.com/track/${e}`}function Ku(e,t="flac"){let n=String(e||"").split(/[\\/]/).pop(),r=String(n||"").replace(/[\x00-\x1f\x7f]/g,"").replace(/[<>:"/\\|?*]/g,"_").replace(/\.\.+/g,".").replace(/^[\s.]+|[\s.]+$/g,"").replace(/\s+/g," ");return r||(r=`download.${t}`),hg.test(r)&&(r=`_${r}`),r}async function od(e,{metadata:t,format:n,signal:r}={}){let o={url:e};t&&typeof t=="object"&&(o.metadata=t);let i=n??k.downloadFormat;i&&(o.format=i);let{signal:a,cleanup:s}=We(r,ur);try{let c=await fetch(`${yt()}/jobs`,{method:"POST",headers:Dt(),body:JSON.stringify(o),signal:a}),l=await c.json().catch(()=>({}));if(!c.ok){let u=new Error(l.error||kn(c.status));throw u.status=c.status,u}return l}finally{s()}}async function bg(e,{signal:t}={}){let{signal:n,cleanup:r}=We(t,ur);try{let o=await fetch(`${yt()}/jobs/${encodeURIComponent(e)}`,{headers:Dt(),signal:n}),i=await o.json().catch(()=>({}));if(o.status===404){let a=new Error(`${sa()} forgot this job (restarted?)`);throw a.status=404,a}if(!o.ok){let a=new Error(i.error||kn(o.status));throw a.status=o.status,a}return i}finally{r()}}async function ad(e,{onUpdate:t,signal:n,pollIntervalMs:r=cg,timeoutMs:o=dg,queuedTimeoutMs:i=lg,runningTimeoutMs:a=ug,maxTransientErrors:s=mg}={}){let c=Date.now(),l=c,u=null,p=null,d=0;for(;;){if(n?.aborted)throw n.reason??new DOMException("Aborted","AbortError");try{let v=await bg(e,{signal:n});d=0;let b=`${v.status}@${v.updated??""}`;if(b!==u&&(u=b,l=Date.now()),v.status!==p&&(p=v.status,t&&t(v)),v.status!=="queued"&&v.status!=="running")return v}catch(v){if(!yg(v,n)||(d+=1,d>s))throw v}let f=Date.now();if(f-c>=o)throw new Error(`still not finished after ${qu(o)}; check ${sa()}`);let h=p==="running",g=h?a:i;if(f-l>=g)throw new Error(`still ${h?"downloading":"queued"} after ${qu(g)}; check ${sa()}`);await gg(r,n)}}async function id(e,{signal:t}={}){let{signal:n,cleanup:r}=We(t,ur);try{let o=await fetch(`${yt()}/jobs/${encodeURIComponent(e)}/retry`,{method:"POST",headers:Dt(),signal:n}),i=await o.json().catch(()=>({}));if(!o.ok){let a=new Error(i.error||kn(o.status));throw a.status=o.status,a}return i}finally{r()}}async function Hr(e,{deleteFile:t=!1,signal:n}={}){let r=t?"?delete_file=1":"",{signal:o,cleanup:i}=We(n,ur);try{let a=await fetch(`${yt()}/jobs/${encodeURIComponent(e)}${r}`,{method:"DELETE",headers:Dt(),signal:o}),s=await a.json().catch(()=>({}));if(!a.ok){let c=new Error(s.error||kn(a.status));throw c.status=a.status,c}return s}finally{i()}}async function wg({endpoint:e=k.endpoint,token:t=k.token,signal:n,timeoutMs:r=pg}={}){let o=yt(e),i=String(t||"").trim();if(!bt(o)&&!i)return{ok:!1,error:"A remote bridge needs its token.",payload:null};let{signal:a,cleanup:s}=We(n,r);try{let c=await fetch(`${o}/health`,{headers:Dt({endpoint:e,token:i,json:!1}),signal:a}),l=await c.json().catch(()=>({}));return!c.ok||!l.ok?{ok:!1,status:c.status,error:`Bridge replied ${c.status}: ${l.error||"no detail"}`,payload:l}:("music_py_exists"in l||"tiddl_available"in l)&&!(l.music_py_exists||l.tiddl_available)?{ok:!1,status:c.status,error:"Bridge is reachable, but neither music.py nor tiddl is available on the host.",payload:l}:{ok:!0,status:c.status,insecure:rs(o),payload:l}}catch(c){return{ok:!1,error:c?.name==="AbortError"||c?.name==="TimeoutError"?`${nd(o)} did not answer in time.`:`Could not reach ${sa(o)}: ${c.message}`,payload:null}}finally{s()}}function Rt(e){let t=tt[e?.format]?.ext??"flac",n=String(e?.file||"").split(/[\\/]/).pop();if(n)return Ku(n,t);let r=e?.track?.title||"download";return Ku(`${r}.${t}`,t)}async function as({signal:e,limit:t}={}){let{signal:n,cleanup:r}=We(e,ur);try{let o=t?`jobs?limit=${encodeURIComponent(t)}`:"",i=await fetch(`${yt()}/${o}`,{headers:Dt(),signal:n});if(!i.ok)throw new Error(kn(i.status));return(await i.json()).jobs??[]}finally{r()}}var vg=new Set(["downloaded","exists"]);async function sd({signal:e}={}){let t=new Map;if(!bt())return t;let n=[];try{n=await as({signal:e,limit:1e3})}catch{return t}for(let r of n){if(!r?.saved_locally||!r.file||!vg.has(r.status))continue;let o=/\/track\/([A-Za-z0-9]+)/.exec(String(r.url||""))?.[1];o&&!t.has(o)&&t.set(o,String(r.file))}return t}function ca(e){let t=e?.download_url;if(typeof t!="string")return null;try{let{protocol:n}=new URL(t);return n==="http:"||n==="https:"?t:null}catch{return null}}async function cd(e,{signal:t}={}){let{signal:n,cleanup:r}=We(t,fg);try{let o=await fetch(`${yt()}/files/${encodeURIComponent(e.id)}`,{headers:Dt({json:!1}),signal:n});if(!o.ok){let i=await o.json().catch(()=>({}));throw new Error(i.error||kn(o.status))}return{blob:await o.blob(),name:Rt(e)}}finally{r()}}var ld=null;function ud(){return ld}async function Wr({format:e=k.downloadFormat,check:t=wg}={}){let n=bt(),r=await t(),o=r.payload||{},i=!!(r.payload&&r.payload.ok),a=[{id:"helper",ok:i,label:n?"Download helper running":"Bridge reachable",detail:i?`Version ${o.version||"unknown"}`:r.error||""}],s=i?td(o.version):null;if(i&&(ld={version:s.installed,kind:n?"helper":"bridge"}),s&&!s.ok&&a.push({id:"version",ok:!1,advisory:!0,label:n?"Helper up to date":"Bridge up to date",detail:ns(s,{local:n})}),i){a.push({id:"tiddl",ok:!!(o.tiddl_available||o.music_py_exists),label:"tiddl installed"}),a.push({id:"tidal",ok:o.tidal_signed_in!==!1,label:"Signed in to Tidal"});let l=tt[e];l?.needsFfmpeg&&a.push({id:"ffmpeg",ok:!!o.ffmpeg_available,label:`ffmpeg for ${l.shortLabel}`})}let c=a.every(l=>l.ok||l.advisory);return{local:n,reachable:i,ready:c,steps:a,version:s,outdated:!!(s&&!s.ok),folder:o.download_root||null,savesLocally:n||o.mode==="local",payload:o,error:r.ok?null:r.error}}async function dd({signal:e}={}){let{signal:t,cleanup:n}=We(e,3e4);try{let r=await fetch(`${yt()}/auth/login`,{method:"POST",headers:Dt(),signal:t}),o=await r.json().catch(()=>({}));if(!r.ok)throw new Error(o.error||kn(r.status));return o}finally{n()}}async function fd(e,{signal:t}={}){let{signal:n,cleanup:r}=We(t,ur);try{return(await fetch(`${yt()}/jobs/${encodeURIComponent(e)}/reveal`,{method:"POST",headers:Dt(),signal:n})).ok}finally{r()}}var cs=(e,t)=>t.some(n=>e instanceof n),pd,md;function xg(){return pd||(pd=[IDBIndex,IDBObjectStore,IDBCursor,IDBDatabase,IDBTransaction])}function _g(){return md||(md=["advance","continue","continuePrimaryKey"].map(e=>IDBCursor.prototype[e]))}var ls=new WeakMap,is=new WeakMap,la=new WeakMap;function kg(e){let t=new Promise((n,r)=>{let o=()=>{e.removeEventListener("success",i),e.removeEventListener("error",a)},i=()=>{n(Sn(e.result)),o()},a=()=>{r(e.error),o()};e.addEventListener("success",i),e.addEventListener("error",a)});return la.set(t,e),t}function Sg(e){if(ls.has(e))return;let t=new Promise((n,r)=>{let o=()=>{e.removeEventListener("complete",i),e.removeEventListener("error",a),e.removeEventListener("abort",a)},i=()=>{n(),o()},a=()=>{r(e.error||new DOMException("AbortError","AbortError")),o()};e.addEventListener("complete",i),e.addEventListener("error",a),e.addEventListener("abort",a)});ls.set(e,t)}var us={get(e,t,n){if(e instanceof IDBTransaction){if(t==="done")return ls.get(e);if(t==="store")return n.objectStoreNames[1]?void 0:n.objectStore(n.objectStoreNames[0])}return Sn(e[t])},set(e,t,n){return e[t]=n,!0},has(e,t){return e instanceof IDBTransaction&&(t==="done"||t==="store")?!0:t in e}};function bd(e){us=e(us)}function Ag(e){return _g().includes(e)?function(...t){return e.apply(ds(this),t),Sn(this.request)}:function(...t){return Sn(e.apply(ds(this),t))}}function Cg(e){return typeof e=="function"?Ag(e):(e instanceof IDBTransaction&&Sg(e),cs(e,xg())?new Proxy(e,us):e)}function Sn(e){if(e instanceof IDBRequest)return kg(e);if(is.has(e))return is.get(e);let t=Cg(e);return Object.is(t,e)||(is.set(e,t),la.set(t,e)),t}var ds=e=>la.get(e);function wd(e,t,{blocked:n,upgrade:r,blocking:o,terminated:i}={}){let a=indexedDB.open(e,t),s=Sn(a);return r&&a.addEventListener("upgradeneeded",c=>{r(Sn(a.result),c.oldVersion,c.newVersion,Sn(a.transaction),c)}),n&&a.addEventListener("blocked",c=>n(c.oldVersion,c.newVersion,c)),s.then(c=>{i&&c.addEventListener("close",()=>i()),o&&c.addEventListener("versionchange",l=>o(l.oldVersion,l.newVersion,l))}).catch(()=>{}),s}var Eg=["get","getKey","getAll","getAllKeys","count"],Tg=["put","add","delete","clear"],ss={};function hd(e,t){if(!(e instanceof IDBDatabase&&!(t in e)&&typeof t=="string"))return;if(ss[t])return ss[t];let n=t.replace(/FromIndex$/,""),r=t!==n,o=Tg.includes(n);if(!(n in(r?IDBIndex:IDBObjectStore).prototype)||!(o||Eg.includes(n)))return;let i=async function(a,...s){let c=this.transaction(a,o?"readwrite":"readonly"),l=c.store;return r&&(l=l.index(s.shift())),(await Promise.all([l[n](...s),o&&c.done]))[0]};return ss[t]=i}bd(e=>({...e,get:(t,n,r)=>hd(t,n)||e.get(t,n,r),has:(t,n)=>!!hd(t,n)||e.has(t,n)}));var Mg=["advance","continue","continuePrimaryKey"],gd={},fs=new WeakMap,vd=new WeakMap,Lg={get(e,t){if(!Mg.includes(t))return e[t];let n=gd[t];return n||(n=gd[t]=function(...r){fs.set(this,vd.get(this)[t](...r))}),n}};async function*Ig(...e){let t=this;if(t instanceof IDBCursor||(t=await t.openCursor(...e)),!t)return;t=t;let n=new Proxy(t,Lg);for(vd.set(n,t),la.set(n,ds(t));t;)yield n,t=await(fs.get(n)||t.continue()),fs.delete(n)}function yd(e,t){return t===Symbol.asyncIterator&&cs(e,[IDBIndex,IDBObjectStore,IDBCursor])||t==="iterate"&&cs(e,[IDBIndex,IDBObjectStore])}bd(e=>({...e,get(t,n,r){return yd(t,n)?Ig:e.get(t,n,r)},has(t,n){return yd(t,n)||e.has(t,n)}}));var Dg="crate-downloads",zr="handles",ps="folder";function xd(){return typeof window<"u"&&typeof window.showDirectoryPicker=="function"}function ms(){return wd(Dg,1,{upgrade(e){e.objectStoreNames.contains(zr)||e.createObjectStore(zr)}})}async function _d(){let e=await window.showDirectoryPicker({mode:"readwrite",id:"crate-downloads"}),t=await ms();try{await t.put(zr,e,ps)}finally{t.close()}return e}async function jr(){try{let e=await ms();try{return await e.get(zr,ps)??null}finally{e.close()}}catch{return null}}async function kd(){try{let e=await ms();try{await e.delete(zr,ps)}finally{e.close()}}catch{}}async function hs(e){if(!e||typeof e.queryPermission!="function")return"stale";try{let t=await e.queryPermission({mode:"readwrite"});return t==="granted"||t==="prompt"||t==="denied"?t:"stale"}catch{return"stale"}}async function An(e,{request:t=!1}={}){if(!e)return!1;let n={mode:"readwrite"};try{return await e.queryPermission?.(n)==="granted"?!0:t?await e.requestPermission?.(n)==="granted":!1}catch{return!1}}async function Sd(e,t){if(!e||!t||typeof e.getFileHandle!="function")return!1;try{return await e.getFileHandle(t,{create:!1}),!0}catch{return!1}}async function Ad(e,t,n){let o=await(await e.getFileHandle(t,{create:!0})).createWritable();try{await o.write(n),await o.close()}catch(i){throw await o.abort?.().catch(()=>{}),i}}async function Ng(e){if(!e)return"none";if(typeof hs=="function")try{return await hs(e)}catch{return"prompt"}return await An(e,{request:!1})?"granted":"prompt"}async function ua(e){if(e.textContent="",!Bt()){e.appendChild(m("p","crate-row__hint","Add the bridge token to see downloads."));return}e.appendChild(m("p","crate-row__hint","Loading\u2026"));let t;try{t=await as()}catch(n){e.textContent="",e.appendChild(m("p","crate-row__hint crate-status--err",`Could not list downloads: ${n.message}`));return}if(e.textContent="",t.length===0){e.appendChild(m("p","crate-row__hint","Nothing downloaded yet."));return}for(let n of t.slice(0,8)){let r=m("div","crate-download"),o=m("span","crate-download__name",Rt(n));o.title=n.file||o.textContent,r.appendChild(o);let i=m("span","crate-download__status",n.status);n.status==="failed"||n.status==="error"?i.classList.add("crate-status--err"):(n.status==="downloaded"||n.status==="exists")&&i.classList.add("crate-status--ok"),r.appendChild(i);let a=m("div","crate-download__actions");if(n.saved_locally&&n.file){let c=m("button","crate-btn","Show");c.type="button",c.setAttribute("aria-label",`Show ${Rt(n)} in its folder`),c.addEventListener("click",()=>{fd(n.id).catch(()=>{})}),a.appendChild(c)}let s=ca(n);if(s){let c=m("button","crate-btn","Copy link");c.type="button",c.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(s),c.textContent="Copied"}catch{c.textContent="Copy failed"}}),a.appendChild(c)}if(n.status==="failed"||n.status==="error"){let c=m("button","crate-btn","Retry");c.type="button",c.addEventListener("click",async()=>{c.disabled=!0,c.textContent="Retrying\u2026";try{await id(n.id),await ua(e)}catch(l){c.disabled=!1,c.textContent="Retry",Spicetify?.showNotification?.(`Retry failed: ${l.message}`,!0)}}),a.appendChild(c)}if(n.id){let c=m("button","crate-btn crate-btn--ghost","Delete");c.type="button",c.setAttribute("aria-label",`Delete job ${Rt(n)}`),c.addEventListener("click",async()=>{c.disabled=!0;try{await Hr(n.id),await ua(e)}catch(l){c.disabled=!1,Spicetify?.showNotification?.(`Delete failed: ${l.message}`,!0)}}),a.appendChild(c)}r.appendChild(a),e.appendChild(r)}}function Pg(){let{row:e,control:t}=it("Downloads folder","Where finished files are written. Left empty, they go to the browser instead."),n=m("span","crate-row__hint"),r=m("span","crate-row__hint"),o=m("button","crate-btn","Grant");o.type="button",o.hidden=!0;let i=m("button","crate-btn","Choose");i.type="button";let a=m("button","crate-btn crate-btn--ghost","Clear");a.type="button";let s=null,c=async()=>{if(!xd()){n.textContent="Not supported by this client",r.textContent="",i.disabled=!0,o.hidden=!0,a.hidden=!0;return}if(s=await jr(),i.textContent=s?"Change":"Choose",a.hidden=!s,!s){n.textContent="Browser downloads",r.textContent="",r.className="crate-row__hint",o.hidden=!0;return}n.textContent=s.name,await Ng(s)==="granted"?(r.textContent="Granted",r.className="crate-row__hint crate-status--ok",o.hidden=!0):(r.textContent="Needs access",r.className="crate-row__hint crate-status--warn",o.hidden=!1)};return o.addEventListener("click",async()=>{if(s)try{await An(s,{request:!0}),await c()}catch(l){l?.name!=="AbortError"&&(n.textContent=l.message)}}),i.addEventListener("click",async()=>{try{let l=await _d();await An(l,{request:!0}),await c()}catch(l){l?.name!=="AbortError"&&(n.textContent=l.message)}}),a.addEventListener("click",async()=>{await kd(),await c()}),t.append(n,r,o,i,a),c(),e}function Og(e,t){let n=m("div",`crate-setup__step${e.ok?" crate-setup__step--ok":""}`),r=m("div","crate-setup__head"),o=m("span","crate-setup__mark",e.ok?"\u2713":"\u2022");o.setAttribute("aria-hidden","true"),r.append(o,m("span","crate-setup__label",e.label));let i=e.ok?"done":e.advisory?"update available":"to do";return r.setAttribute("aria-label",`${e.label}: ${i}`),n.appendChild(r),!e.ok&&t&&n.appendChild(t),n}function $g(){let e=m("div","crate-setup__body");return e.append(m("p","crate-row__hint","Spotify cannot run programs, so downloads go through a small helper on this computer. It needs uv, the Python tool installer."),m("p","crate-setup__n","1. Install uv"),cr("Get uv",Zu),m("p","crate-setup__n","2. Install the helper"),lr(Xu),m("p","crate-setup__n","3. Sign in to Tidal and start it at login"),lr(es)),e}function Fg(e,{intervalMs:t=3e3,timeoutMs:n=300*1e3,container:r=null}={}){let o=Date.now(),i=async()=>{if(r&&!r.isConnected)return;let a=await Wr().catch(()=>null);if(r&&!r.isConnected)return;if(a?.steps.find(c=>c.id==="tidal")?.ok){e();return}Date.now()-o<n&&setTimeout(i,t)};setTimeout(i,t)}function Bg(e,t){let n=m("div","crate-setup__body"),r=m("p","crate-row__hint","Opens Tidal in your browser to approve this helper."),o=m("button","crate-btn","Sign in to Tidal");return o.type="button",o.addEventListener("click",async()=>{o.disabled=!0;try{let i=await dd();if(i.status==="signed_in"){e();return}r.textContent="Approve the sign-in in your browser. This updates on its own.";let a=cr("Open the Tidal page",i.url);r.after(a),window.open?.(i.url,"_blank","noopener"),Fg(e,{container:t})}catch(i){r.textContent=`Could not start the sign-in: ${i.message}`,r.classList.add("crate-status--err"),o.disabled=!1}}),n.append(r,o),n}function Ug(e,t){let n=m("div","crate-setup__body");return n.appendChild(m("p","crate-row__hint",e.detail)),t.local?(n.append(m("p","crate-setup__n","1. Install the matching helper"),lr(Ji),m("p","crate-setup__n","2. Restart it, so the new version is the one running"),lr(Qu),m("p","crate-row__hint","On Windows, or if you start the helper yourself, stop it and start it again instead (on Windows, signing out and back in does that). Then choose Check again.")),n):(n.append(m("p","crate-row__hint","Update it on the machine it runs on, then restart it."),cr("How to update the bridge",Gu)),n)}function Hg(e,t,n,r){if(e.id==="helper")return t.local?$g():m("p","crate-row__hint crate-status--err",e.detail||"No answer.");if(e.id==="version")return Ug(e,t);if(e.id==="tiddl"){let o=m("div","crate-setup__body");return o.append(m("p","crate-row__hint","tiddl comes with the helper. Reinstall it:"),lr(Ji)),o}if(e.id==="tidal")return Bg(n,r);if(e.id==="ffmpeg"){let o=m("div","crate-setup__body"),a=tt[k.downloadFormat]?.shortLabel||"AIFF, WAV, and MP3";return o.append(m("p","crate-row__hint",`${a} is converted from FLAC with ffmpeg. FLAC and AAC (M4A) downloads work without it.`),cr("Get ffmpeg",Ju)),o}return null}async function gs(e,t){e.textContent="",e.appendChild(m("p","crate-row__hint","Checking the download helper\u2026"));let n=()=>gs(e,t),r=await Wr();e.textContent="";let o=m("div",`crate-setup__title ${r.ready?"crate-status--ok":""}`,r.ready?r.outdated?`Ready to download. ${r.local?"The helper":"The bridge"} has an update.`:"Ready to download":"Set up downloads");e.appendChild(o);for(let s of r.steps)e.appendChild(Og(s,Hg(s,r,n,e)));let i=m("div","crate-setup__actions"),a=m("button","crate-btn crate-btn--ghost","Check again");a.type="button",a.addEventListener("click",n),i.append(a,cr("Setup guide",Vu)),e.appendChild(i),r.ready&&r.savesLocally&&r.folder&&e.appendChild(m("p","crate-row__hint",`Files are saved to ${r.folder}`)),r.ready&&t?.()}function Wg(e){let t=m("details","crate-advanced");k.endpoint&&(t.open=!0),t.appendChild(m("summary","crate-advanced__summary","Advanced: use a remote bridge"));let n=m("div","crate-warning","Non-HTTPS bridge URL sends your token in plain text. Use HTTPS or localhost.");return n.hidden=!rs(k.endpoint),t.append(m("p","crate-row__hint","Leave the URL empty to use the helper on this computer. Set it to run downloads on another machine."),Zi("Bridge URL","Where the remote bridge listens.","endpoint",{placeholder:"https://host.tailnet.ts.net:8446",onChange:e}),n,Zi("Token","Shared secret from the bridge host.","token",{password:!0,onChange:e})),t}function Cd(){let e=m("div","crate-downloads-area"),t=()=>{e.textContent="";let n=bt(),r=m("div","crate-setup"),o=m("div","crate-downloads");e.append(r,Hu("Download format","Choose audio quality and format for downloads.","downloadFormat",Wn,()=>gs(r,()=>ua(o)))),n?e.appendChild(it("Where files go",`The helper writes them straight into a folder on this computer. To change it, run ${es} --dir <folder>.`).row):e.append(Se("Also save to this device","Pull the finished file down instead of leaving it on the bridge only.","saveToDevice"),Pg()),e.appendChild(o),e.appendChild(Wg(t)),gs(r,()=>ua(o))};return t(),e}var zg={ok:"\u2713",info:"\u2022",warn:"!",err:"!"},jg=1e3;function Ed(){let e=m("div","crate-health"),t=m("div","crate-health__lines"),n=m("div","crate-health__actions"),r=m("pre","crate-code crate-health__text");r.hidden=!0;let o=()=>{let p=[];try{p=fe.getAllTrackRows()}catch{}return wl({rows:p,columnOff:!k.playlist})},i="",a=null,s=()=>{a=o();let p=hi(a),d=p.map(f=>`${f.level}\0${f.text}`).join(`
`);if(d!==i){i=d,t.textContent="";for(let f of p){let h=m("div",`crate-health__line crate-health__line--${f.level}`),g=m("span","crate-health__mark",zg[f.level]);g.setAttribute("aria-hidden","true"),h.append(g,m("span","crate-health__sentence",f.text)),t.appendChild(h)}}},c=m("button","crate-btn crate-btn--ghost","Refresh");c.type="button",c.addEventListener("click",()=>s());let l=m("button","crate-btn crate-btn--ghost","Copy diagnostics");l.type="button",l.setAttribute("aria-label","Copy diagnostics: versions and this status, as plain text"),l.addEventListener("click",async()=>{let p=vl({version:ot,spotifyVersion:Spicetify?.Platform?.version,helper:ud(),snapshot:o()});try{await navigator.clipboard.writeText(p),l.textContent="Copied",r.hidden=!0}catch{l.textContent="Select and copy",r.textContent=p,r.hidden=!1}}),n.append(c,l),e.append(t,n,r),s();let u=()=>{let p=Date.now(),d=a?.extendedMetadata,f=a?.audioFeatures;return!!(d?.until&&Number.isFinite(d.until)&&d.until>p||f?.until&&Number.isFinite(f.until)&&f.until>p)};if(u()){let p=!1,d=0,f=setInterval(()=>{e.isConnected?(p=!0,s(),u()||clearInterval(f)):(p||(d+=1)>10)&&clearInterval(f)},jg)}return{block:e,refresh:s,getLines:()=>hi(a??o())}}function Td(){let{row:e,control:t}=it("Reset settings","Restore display and field options to defaults. Your download settings are kept unless you choose Reset all."),n=!1,r=null,o=m("button","crate-btn","Reset");o.type="button";let i=m("button","crate-btn crate-btn--primary","Reset display");i.type="button",i.hidden=!0;let a=m("button","crate-btn","Reset all");a.type="button",a.hidden=!0;let s=m("button","crate-btn crate-btn--ghost","Cancel");s.type="button",s.hidden=!0;let c=l=>{n=l,clearTimeout(r),o.hidden=l,i.hidden=!l,a.hidden=!l,s.hidden=!l,l&&(r=setTimeout(()=>c(!1),8e3))};return o.addEventListener("click",()=>{n||c(!0)}),i.addEventListener("click",()=>{clearTimeout(r),qa({keepBridge:!0}),document.dispatchEvent(new CustomEvent("crate-config-changed")),Spicetify.PopupModal.hide(),Spicetify.showNotification("Diaton display settings reset (download settings kept)")}),a.addEventListener("click",()=>{clearTimeout(r),qa({keepBridge:!1}),document.dispatchEvent(new CustomEvent("crate-config-changed")),Spicetify.PopupModal.hide(),Spicetify.showNotification("All Diaton settings reset")}),s.addEventListener("click",()=>c(!1)),t.append(o,i,a,s),e}var Cn={key:6,mode:0,altKey:1,altMode:0,tempo:128,energy:82,popularity:74,release_date:"2025",loudness:-6.4,time_signature:4,danceability:79,acousticness:4,instrumentalness:68,liveness:12,speechiness:5,valence:61};function qg(){let e=m("div","crate-preview"),t=m("div","crate-preview__track");t.append(m("span","crate-preview__title","Live preview"),m("span","crate-preview__artist","Tracklist cell appearance"));let n=m("div","crate-preview__cell"),r=()=>{n.textContent="";let o=m("div","crate-top");if(k.key||k.camelot){let a=ge(Cn.key,Cn.mode),s=ht(Cn.key,Cn.mode,{showKey:k.key,showCamelot:k.camelot}),c=!!a&&Xn(Cn);o.appendChild(gn(k.camelot&&a?a:"",s,{interactive:!1,uncertain:c}))}if(k.bpm){let a=je(Cn.tempo);a&&o.appendChild(m("span","crate-bpm",a))}o.childElementCount>0&&n.appendChild(o);let i=qn(Cn,k);if(i.length>0){let a=m("div","crate-meta");i.forEach((s,c)=>{a.appendChild(m("span","crate-meta__item",s)),c<i.length-1&&a.appendChild(m("span","crate-meta__sep","\xB7"))}),n.appendChild(a)}n.childElementCount===0&&n.appendChild(m("span","crate-row__hint","No fields selected"))};return r(),e.append(t,n),{card:e,update:r}}function qr({section:e=null}={}){let t=m("div");t.style.paddingBottom="var(--crate-s3)";let n=Ed(),r=n.getLines(),o=r.some(x=>x.level==="err")?"err":r.some(x=>x.level==="warn")?"warn":"ok",i=[{id:"display",label:"Display & Fields"},{id:"downloads",label:"Downloads"},{id:"status",label:"Status & Reset",badge:o!=="ok"?o:null}],a=e==="downloads"?"downloads":e==="status"?"status":"display",s=m("div","crate-tabs");s.setAttribute("role","tablist"),s.setAttribute("aria-label","Diaton settings sections");let c={},l={},u=(x,S=!1)=>{for(let C of i){let O=C.id===x,F=l[C.id],G=c[C.id];F.setAttribute("aria-selected",String(O)),F.tabIndex=O?0:-1,G.hidden=!O}x==="status"&&n.refresh(),S&&l[x]?.focus()};if(i.forEach((x,S)=>{let C=m("button","crate-tab");if(C.type="button",C.id=`crate-tab-${x.id}`,C.setAttribute("role","tab"),C.setAttribute("aria-controls",`crate-panel-${x.id}`),C.setAttribute("aria-selected",String(x.id===a)),C.tabIndex=x.id===a?0:-1,C.appendChild(m("span","",x.label)),x.badge){let F=m("span",`crate-tab__dot${x.badge==="err"?" crate-tab__dot--err":""}`);F.setAttribute("aria-hidden","true"),C.appendChild(F)}C.addEventListener("click",()=>u(x.id)),C.addEventListener("keydown",F=>{F.key==="ArrowRight"?(F.preventDefault(),u(i[(S+1)%i.length].id,!0)):F.key==="ArrowLeft"&&(F.preventDefault(),u(i[(S-1+i.length)%i.length].id,!0))}),l[x.id]=C,s.appendChild(C);let O=m("div","crate-tab-panel");O.id=`crate-panel-${x.id}`,O.setAttribute("role","tabpanel"),O.setAttribute("aria-labelledby",C.id),O.hidden=x.id!==a,c[x.id]=O}),t.appendChild(s),o!=="ok"){let x=r.find(S=>S.level===o);if(x){let S=m("div","crate-health-banner");S.appendChild(m("span",o==="err"?"crate-status--err":"crate-status--warn",x.text));let C=m("button","crate-btn crate-btn--ghost crate-btn--small","Details");C.type="button",C.addEventListener("click",()=>u("status",!0)),S.appendChild(C),t.appendChild(S)}}let p=qg(),d=()=>p.update(),f=Se("Give Diaton its own column","Off docks the info at the end of the row instead.","separateColumn",()=>v()),h=Wu(),g=Se("Now Playing on the left","Places the info before the track details.","nowPlayingLeft"),v=()=>{f.classList.toggle("crate-row--disabled",!k.playlist),h.classList.toggle("crate-row--disabled",!k.playlist||!k.separateColumn),g.classList.toggle("crate-row--disabled",!k.nowPlaying)};v();let b=[["Danceability","Deprecated by Spotify; omitted when unavailable.","danceability"],["Acousticness","Deprecated by Spotify; omitted when unavailable.","acousticness"],["Instrumentalness","Deprecated by Spotify; omitted when unavailable.","instrumentalness"],["Liveness","Deprecated by Spotify; omitted when unavailable.","liveness"],["Speechiness","Deprecated by Spotify; omitted when unavailable.","speechiness"],["Valence","Musical positivity. Deprecated by Spotify; omitted when unavailable.","valence"]],T=m("details","crate-details");T.open=b.some(([,,x])=>!!k[x]),T.appendChild(m("summary","crate-details__summary","More audio features (deprecated by Spotify)"));for(let[x,S,C]of b)T.appendChild(Se(x,S,C,d));c.display.append(p.card,sr("Key & Tempo"),Se("Key","Written musical key (e.g. F\u266Fm). Combine with Camelot notation below.","key",d),Se("Camelot notation","Show the wheel code (12B) and colour the badge.","camelot",d),Qi("Key badge style","How much colour the key badge carries.","chipStyle",[{value:"filled",label:"Filled"},{value:"tinted",label:"Tinted"},{value:"dot",label:"Dot"}],d),Se("Mark uncertain keys","Add a ? to a key badge when Spotify's two analyses disagree about the key.","keyConfidence",d),Se("BPM","Tempo in beats per minute.","bpm",d),Qi("BPM filter window","Default pitch tolerance when clicking a key badge (Shift+click always filters key only).","pitchWindow",[{value:3,label:"\xB13%"},{value:6,label:"\xB16%"},{value:8,label:"\xB18%"},{value:0,label:"Key only"}]),sr("Layout & Surfaces"),Se("Show Diaton in playlists","Adds a column with key, BPM and the fields below.","playlist",()=>v()),f,h,Se("Hide when Spotify shows its own BPM and Key","Spotify's mixing view adds native BPM/Key columns. Diaton steps aside while they are visible.","hideWithMixing"),Se("Show in Now Playing","Key, BPM, and Next Up fit beside the current track.","nowPlaying",()=>v()),g,Se("Show in recommendations","Rows at the bottom of a playlist.","recommendations"),Se("Scale popover","Hover or focus a key badge to see its scale, relative key and harmonic neighbours.","keyPopover"),sr("Extra Row Fields"),Se("Energy","Not available on every track anymore.","energy",d),Se("Popularity","Spotify popularity score.","popularity",d),Se("Year","Release year.","year",d),Se("Loudness","Average loudness in dB.","loudness",d),Se("Time signature","Beats per bar, when Spotify reports it.","timeSignature",d),T),c.downloads.append(Cd()),c.status.append(sr("Status"),n.block,sr("Maintenance"),zu("Cached track data","Clears stored key/BPM data so it is fetched again.","Clear",async()=>{await qc(),Spicetify.showNotification("Diaton cache cleared")}),Td()),t.append(c.display,c.downloads,c.status),Spicetify.PopupModal.display({title:`Diaton v${ot}`,content:t})}var Kg=100,Md=250,Vg=50,Ld=100,tn=new Map,en=null,Kr=0,ys=null,dr=null;function Dd(e){ys=e}function bs(){en!==null&&(clearTimeout(en),en=null),Kr=0,tn.clear(),dr?.abort(),dr=null}function Gg(e){return e||((!dr||dr.signal.aborted)&&(dr=new AbortController),dr.signal)}async function Id(e={}){if(tn.size===0)return;Kr=0;let t=new Map(tn);tn.clear();let n=[...t.keys()],r=Gg(e.signal);for(let o=0;o<n.length;o+=Ld){if(r.aborted)return;await mn(n.slice(o,o+Ld),{signal:r})}if(!(r.aborted||!ys)){for(let[o,i]of t)if(ie[o])for(let a of i){if(!a?.isConnected)continue;let s=a.closest('[data-testid="recommended-track"]')!==null;ys(a,s)}}}function Rd(e,t){if(!e||Ht(e))return;tn.size===0&&(Kr=Date.now());let n=tn.get(e);n||(n=new Set,tn.set(e,n)),t&&n.add(t),en!==null&&clearTimeout(en);let r=Kr>0?Date.now()-Kr:0;if(tn.size>=Vg||r>=Md){en=null,Id();return}let o=Math.min(Kg,Math.max(0,Md-r));en=setTimeout(()=>{en=null,Id()},o)}var Yg=$o,Xg={great:qo,ok:er,clash:Ko},ws=/(?<!\d)\d{2,3}(?:\.\d+)?\s*bpm(?![a-z])/i,vs=/^(?:1[0-2]|[1-9])[AB]$/,Ud="crate-np-native-hidden",pa="data-crate-hidden-native",$e=null,vt=null,ye=null,wt=null,Ve=null,Nt=null,Ge=null,Gr=null,xs=0,Nd="",da=null;function Pd(e,t,n){return!!(!e||e.nodeType!==1||e===t||e===n||e.classList?.contains("crate-np")||e.classList?.contains("crate-np-info")||typeof e.matches=="function"&&e.matches('img, [data-testid*="cover-art"], [data-testid*="CoverSlot"], [data-testid="add-button"]'))}function Od(e,t,n){if(!e||typeof e.querySelector!="function")return!1;if(t&&typeof e.contains=="function"&&e.contains(t)||n&&typeof e.contains=="function"&&e.contains(n)||e.querySelector('[data-testid="add-button"], [data-testid*="cover-art"], [data-testid*="CoverSlot"], .crate-np, .crate-np-info'))return!0;if(typeof e.querySelectorAll=="function")for(let r of e.querySelectorAll("button")){let o=(r.textContent||"").trim();if(!ws.test(o)&&!vs.test(o))return!0}return!1}function $d(e){e.classList?.add(Ud),e.setAttribute?.(pa,"true")}function Hd(e){e.classList?.remove(Ud),e.removeAttribute?.(pa)}function fa(e=Ve){if(!(!e||typeof e.querySelectorAll!="function"))for(let t of e.querySelectorAll(`[${pa}="true"]`))Hd(t)}function _s(e,t=wt,n=Ge){if(!e)return;let r=new Set;function o(i){let a=i?.children?[...i.children]:[];for(let s=0;s<a.length;s+=1){let c=a[s];if(Pd(c,t,n))continue;let l=(c.textContent||"").trim();if(ws.test(l)){if(Od(c,t,n)){o(c);continue}if(!(c.tagName==="BUTTON"&&!ws.test(l)&&!vs.test(l))){r.add(c),$d(c);for(let u of[a[s-1],a[s+1]]){if(!u||Pd(u,t,n)||Od(u,t,n))continue;let p=(u.textContent||"").trim();vs.test(p)&&(r.add(u),$d(u))}}}}}if(o(e),typeof e.querySelectorAll=="function")for(let i of e.querySelectorAll(`[${pa}="true"]`))r.has(i)||Hd(i)}function ks(){Gr&&(Gr.disconnect(),Gr=null)}function Qg(e){if(ks(),!e||typeof MutationObserver!="function")return;let t=!1;Gr=new MutationObserver(n=>{if(t||!k.nowPlaying)return;n.some(o=>!Ge||o.target!==Ge&&!Ge.contains(o.target))&&(t=!0,queueMicrotask(()=>{t=!1,k.nowPlaying&&e.isConnected&&_s(e,wt,Ge)}))}),Gr.observe(e,{childList:!0,subtree:!0,characterData:!0})}var Zg=['[data-testid="now-playing-widget-v2"]','[data-testid="now-playing-widget"]',".main-nowPlayingWidget-nowPlaying"],Jg=['[data-testid="cover-art-container"]','[data-testid="cover-art-button"]','[data-testid="CoverSlotCollapsed__container"]'].join(", ");function Ss(){let e=[];for(let t of Zg)e.push(...document.querySelectorAll(t));return e.find(t=>t.getClientRects().length>0)??e[0]??null}function ey(e){if(!e)return null;let t=e.querySelector(".main-trackInfo-container");if(t)return t;let n=e.querySelector(Jg);for(;n?.parentElement&&n.parentElement!==e;)n=n.parentElement;return n?.nextElementSibling??e.children[1]??null}function Xr(){ks(),Nt&&Nt!==Ve&&fa(Nt),Nt=null,Ve&&(fa(Ve),Ve.classList.remove("crate-np-wrap"),Ve=null),Ge&&(Ge.remove(),Ge=null),wt&&(wt.classList.remove("crate-np-info"),wt.parentElement?.classList.remove("crate-np-wrap"),wt=null),$e=null,vt=null,ye=null}function Wd(e,t){t.classList.toggle("crate-np--left",!!k.nowPlayingLeft),k.nowPlayingLeft?e.previousElementSibling!==t&&e.before(t):e.nextElementSibling!==t&&e.after(t)}function As(e){if(!k.nowPlaying)return Xr(),!1;let t=ey(e);if(!t)return!1;let n=t.parentElement||e;Nt&&Nt!==e&&fa(Nt),Ve&&Ve!==n&&(fa(Ve),Ve.classList.remove("crate-np-wrap")),wt=t,Ve=n,Nt=e,t.classList.add("crate-np-info"),n.classList.add("crate-np-wrap");let r=e.querySelector(".crate-np");r?($e=r.querySelector(".crate-np__key"),vt=r.querySelector(".crate-np__meta"),ye=r.querySelector(".crate-nextup"),ye||(ye=m("span","crate-nextup"),r.appendChild(ye))):(r=m("div","crate-np"),$e=m("span","crate-np__key"),vt=m("span","crate-np__meta"),ye=m("span","crate-nextup"),r.append($e,vt,ye)),Ge=r,Wd(t,r);let o=e||n;return _s(o,t,r),Qg(o),!0}function ty(e,t){let n=[t,e.key,e.mode,e.tempo,e.altKey,e.altMode,k.keyConfidence,k.key,k.camelot,k.chipStyle,Jn().matchNowPlaying].join("|");if($e.dataset.sig===n&&$e.firstChild||($e.dataset.sig=n,$e.textContent="",!k.key&&!k.camelot))return;let r=ge(e.key,e.mode),o=ht(e.key,e.mode,{showKey:k.key,showCamelot:k.camelot});if(!o)return;let i=!!r&&Xn(e),a=r?`${Re(e.key,e.mode)} (${r})${i?`, ${Bo}`:""}`:"",s=gn(k.camelot&&r?r:"",o,{interactive:!!r,pressed:!!Jn().matchNowPlaying,camelot:r||"",tempo:e.tempo,source:e.source||e.keySource||"audio-features",uri:t,nowPlaying:!0,uncertain:i,ariaLabel:r?`${a} \u2014 click to match Now Playing`:void 0});t!==Nd&&(s.classList.add("crate-animate"),Nd=t),$e.appendChild(s)}function ny(e){let t=[];if(k.bpm){let r=je(e.tempo);r&&t.push(r)}t.push(...qn(e,k));let n=t.join(" \xB7 ");vt.textContent!==n&&(vt.textContent=n)}function Vr(){ye&&(ye.textContent="",ye.className="crate-nextup",delete ye.dataset.sig,ye.removeAttribute("title"),ye.removeAttribute("aria-label"))}function ry(){let e=Spicetify?.Queue?.nextTracks;if(!Array.isArray(e))return null;for(let t of e){let n=t?.contextTrack?.uri||t?.uri||null;if(!(!n||t?.contextTrack?.metadata?.hidden==="true"||t?.metadata?.hidden==="true"||n==="spotify:delimiter"||n.startsWith("spotify:meta:")))return rt(n)?n:null}return null}async function oy(e,t,n){if(!ye||!e)return;if(!k.key&&!k.camelot){Vr();return}let r=ry(),o=_e(r);if(!o){Vr();return}let i=await wi(o);if(t!==xs||Spicetify?.Player?.data?.item?.uri!==n||!ye||!ye.isConnected)return;if(!i){Vr();return}let a=ge(i.key,i.mode),s=a?Kt(e,i):null;if(!s||s.level==="unknown"){Vr();return}let c=Yg(s),l=Gt(a),u=Ct(i.tempo).bpm,p=[`Next in queue: ${l}`];u&&p.push(`${u} BPM`),p.push(c),s.summary&&p.push(s.summary);let d=p.join(" \xB7 "),f=[r,a,s.level,c,d,k.chipStyle].join("|");if(ye.dataset.sig===f)return;ye.dataset.sig=f,ye.className=`crate-nextup crate-nextup--${s.level}`,ye.textContent="";let h=m("span","crate-nextup__icon crate-nextup__icon--next");h.innerHTML=su;let g=m("span","crate-nextup__icon crate-nextup__icon--fit");g.innerHTML=Xg[s.level]||er,ye.append(h,gt(a,{small:!0}),g,m("span","crate-nextup__word",c)),ye.title=d,ye.setAttribute("aria-label",d)}function Fd(){$e&&($e.textContent="",delete $e.dataset.sig),vt&&(vt.textContent=""),Vr()}async function Yr(){let e=++xs;if(!k.nowPlaying){Xr();return}if(!$e||!vt||!wt||!Ge?.isConnected){let o=Ss();if(!o||!As(o))return}else{Wd(wt,Ge);let o=Nt||Ve;o&&_s(o,wt,Ge)}let t=Spicetify?.Player?.data?.item?.uri,n=Ro(t)?null:_e(t);if(!t||!n){Fd(),zo(null,null);return}let r=await wi(n);e!==xs||Spicetify?.Player?.data?.item?.uri!==t||!k.nowPlaying||!$e||!vt||(r?(ty(r,t),ny(r),zo(ge(r.key,r.mode),r.tempo),await oy(r,e,t)):(Fd(),zo(null,null)))}function Bd(){ks(),da&&(da(),da=null)}function zd(){Bd();let e=()=>{Yr()},t=()=>{Yr()};Spicetify?.Player?.addEventListener?.("songchange",e);let n=Spicetify?.Platform?.PlayerAPI?._events||Spicetify?.Platform?.PlayerAPI?.getEvents?.()||null,r=!1;if(n&&typeof n.addListener=="function")try{n.addListener("queue_update",t),r=!0}catch{r=!1}return da=()=>{try{Spicetify?.Player?.removeEventListener?.("songchange",e)}catch{}if(r&&typeof n?.removeListener=="function")try{n.removeListener("queue_update",t)}catch{}},Bd}function Es(){return{active:!1,done:0,remaining:0,total:0,saved:0,skipped:0,failed:0,cancelled:0,currentUri:null,currentTitle:"",stage:"Idle",drawerOpen:!1}}var H=Es(),Ne=[],ma=new Set,Cs=!1,fr=0,ct=null,rn=!1,ha=null,Kd=4e3,Vd=8e3,Mn=null,Jr=!1,st=null,En=null,Tn=null,nn=null;function Ts(){if(typeof DOMException<"u")return new DOMException("Aborted","AbortError");let e=new Error("Aborted");return e.name="AbortError",e}function ay(e,t){return e?.name==="AbortError"||!!t?.aborted}function iy(e,t){let n=new AbortController,r=[e,t].filter(Boolean),o=a=>{n.signal.aborted||n.abort(a.reason??Ts())},i=[];for(let a of r){if(a.aborted)return o(a),{signal:n.signal,cleanup:()=>{}};let s=()=>o(a);a.addEventListener("abort",s,{once:!0}),i.push({source:a,handler:s})}return{signal:n.signal,cleanup:()=>{for(let{source:a,handler:s}of i)a.removeEventListener("abort",s)}}}function sy(e){let t=e?.metadata?.title,n=e?.metadata?.artist;return t&&n?`${t} \u2014 ${n}`:t?String(t):n?String(n):""}function jd(e){let t=[`${e.saved} saved`];return e.skipped>0&&t.push(`${e.skipped} skipped`),e.cancelled>0&&t.push(`${e.cancelled} cancelled`),e.failed>0&&t.push(`${e.failed} failed`),t.join(", ")}function Ms(){Mn!==null&&(clearTimeout(Mn),Mn=null)}function Gd(){return typeof document<"u"&&!!document?.body}function cy(){if(!Gd())return null;if(st&&st.parentNode===document.body)return st;if(st)try{st.remove()}catch{}let e=document.createElement("div");e.className="crate-dl-pill",e.setAttribute("role","status"),e.setAttribute("aria-live","polite"),e.hidden=!0;let t=document.createElement("div");t.className="crate-dl-pill__body";let n=document.createElement("span");n.className="crate-dl-pill__counts";let r=document.createElement("span");r.className="crate-dl-pill__detail",t.appendChild(n),t.appendChild(r);let o=document.createElement("button");return o.type="button",o.className="crate-btn crate-btn--ghost crate-btn--small crate-dl-pill__cancel",o.textContent="Cancel",o.addEventListener("click",()=>{to()}),e.appendChild(t),e.appendChild(o),document.body.appendChild(e),st=e,En=n,Tn=r,nn=o,st}function Yd(){if(!Gd())return;let e=!H.drawerOpen&&(H.active||Jr&&(H.stage==="Completed"||H.stage==="Cancelled"));if(!e&&!st)return;let t=cy();if(!(!t||!En||!Tn||!nn)){if(H.active){let n=Math.min(H.done+1,Math.max(1,H.total));En.textContent=`Downloading ${n} of ${H.total} (${H.remaining} left)`,Tn.textContent=H.currentTitle?`${H.stage} \xB7 ${H.currentTitle}`:H.stage,nn.hidden=!1,nn.disabled=!1}else H.stage==="Cancelled"?(En.textContent=H.saved>0?`Downloads cancelled (${H.saved} saved)`:"Downloads cancelled",Tn.textContent=jd(H),nn.hidden=!0):H.stage==="Completed"?(En.textContent=`Downloads complete (${H.done} of ${H.total})`,Tn.textContent=jd(H),nn.hidden=!0):(En.textContent="",Tn.textContent="",nn.hidden=!0);if(t.hidden=!e,e)try{let r=(document.querySelector?.('[data-testid="now-playing-bar"]')??document.querySelector?.("footer"))?.getBoundingClientRect?.()?.height??0;r>0&&(t.style.bottom=`${Math.max(96,Math.round(r)+12)}px`)}catch{}}}function xt(){Yd();let e=eo();for(let t of Array.from(ma))try{t(e)}catch{}}function ly(){Ms(),Jr=!0;let e=H.failed>0?Vd:Kd;Mn=setTimeout(()=>{Mn=null,Jr=!1,H.active||(H.stage="Idle",xt())},e),typeof Mn?.unref=="function"&&Mn.unref()}function Qr(e){e.settled||e.done<e.total||(e.settled=!0,e.resolve({saved:e.saved,skipped:e.skipped,failed:e.failed,cancelled:e.cancelled,total:e.total}))}function Xd(e,t){t==="saved"?e.saved+=1:t==="skipped"?e.skipped+=1:t==="cancelled"?e.cancelled+=1:e.failed+=1,e.done+=1}function Zr(e,t){t==="saved"?H.saved+=1:t==="skipped"?H.skipped+=1:t==="cancelled"?H.cancelled+=1:H.failed+=1,H.done+=1,H.remaining=Math.max(0,H.total-H.done),Xd(e,t)}function qd(){let e=rn,t={saved:H.saved,skipped:H.skipped,failed:H.failed,cancelled:H.cancelled,total:H.total},n=ha;if(H.active=!1,H.currentUri=null,H.currentTitle="",H.remaining=0,H.stage=e?"Cancelled":"Completed",ct=null,rn=!1,ha=null,ly(),xt(),n&&t.total>1)try{n(t)}catch{}}async function Qd(){if(Cs)return;Cs=!0;let e=fr;try{for(;Ne.length>0&&e===fr;){let t=Ne.shift(),{item:n,batch:r,indexInBatch:o}=t;if(rn||ct?.signal.aborted||r.signal?.aborted){Zr(r,"cancelled"),Ne.length===0?qd():xt(),Qr(r);continue}H.currentUri=n.uri,H.currentTitle=sy(n),H.stage="Queued",xt(),r.onProgress?.({index:o,done:r.done,total:r.total,uri:n.uri,status:"running",saved:r.saved,skipped:r.skipped,failed:r.failed,cancelled:r.cancelled});let{signal:i,cleanup:a}=iy(ct?.signal??null,r.signal??null),s="failed";try{s=await r.runner(n,{signal:i,quiet:H.total>1,getBatchTotal:()=>H.total,setStage:c=>{e===fr&&H.active&&H.currentUri===n.uri&&H.stage!==c&&(H.stage=c,xt())},setTitle:c=>{e===fr&&H.active&&H.currentUri===n.uri&&c&&(H.currentTitle=c,xt())}})}catch(c){ay(c,i)?s="cancelled":s="failed"}finally{a()}if(e!==fr){Xd(r,"cancelled"),Qr(r);return}if(Zr(r,s),r.onProgress?.({index:o,done:r.done,total:r.total,uri:n.uri,status:"done",saved:r.saved,skipped:r.skipped,failed:r.failed,cancelled:r.cancelled}),r.signal?.aborted&&!rn)for(let c=Ne.length-1;c>=0;c-=1)Ne[c].batch===r&&(Ne.splice(c,1),Zr(r,"cancelled"));Ne.length===0?qd():xt(),Qr(r)}}finally{Cs=!1,Ne.length>0&&Qd()}}function eo(){return{...H}}function ga(e){return ma.add(e),()=>{ma.delete(e)}}function pr(e){let t=!!e;if(H.drawerOpen===t){Yd();return}H.drawerOpen=t,xt()}function Zd(e,{runner:t,signal:n,onProgress:r,onSummary:o,autoHideMs:i=4e3,failedAutoHideMs:a=8e3}){let s=new Set;H.active&&H.currentUri&&s.add(H.currentUri);for(let l of Ne)s.add(l.item.uri);let c=[];for(let l of e||[])!l?.uri||s.has(l.uri)||(s.add(l.uri),c.push(l));return c.length===0?Promise.resolve({saved:0,skipped:0,failed:0,cancelled:0,total:0}):new Promise(l=>{let u={total:c.length,done:0,saved:0,skipped:0,failed:0,cancelled:0,runner:t,signal:n,onProgress:r,onSummary:o,autoHideMs:i,failedAutoHideMs:a,settled:!1,resolve:l};o&&(ha=o),Kd=i,Vd=a,H.active?(H.total+=c.length,H.remaining+=c.length):(Ms(),Jr=!1,rn=!1,ct=new AbortController,H={...Es(),active:!0,remaining:c.length,total:c.length,stage:"Queued",drawerOpen:H.drawerOpen});for(let p=0;p<c.length;p+=1)Ne.push({item:c[p],batch:u,indexInBatch:p});xt(),Qd()})}function to(){if(!H.active)return;rn=!0;let e=new Set;for(;Ne.length>0;){let t=Ne.shift();Zr(t.batch,"cancelled"),e.add(t.batch)}H.stage="Cancelled",xt(),ct&&!ct.signal.aborted&&ct.abort(Ts());for(let t of e)Qr(t)}function Jd(){if(fr+=1,Ms(),Jr=!1,H.active){rn=!0;let e=new Set;for(;Ne.length>0;){let t=Ne.shift();Zr(t.batch,"cancelled"),e.add(t.batch)}ct&&!ct.signal.aborted&&ct.abort(Ts());for(let t of e)Qr(t)}else Ne.length=0;if(ct=null,rn=!1,ha=null,st)try{st.remove()}catch{}st=null,En=null,Tn=null,nn=null,ma.clear(),H=Es()}var uy=6e4,Ls={},ef=!1;async function dy({format:e=k.downloadFormat,statusFn:t=Wr,openSettingsFn:n=qr,notifyFn:r=lt,now:o=Date.now}={}){let i=tt[e]?.needsFfmpeg?"ffmpeg":"native";if(o()-(Ls[i]||0)<uy)return!0;let a=await t({format:e});if(a.ready)return Ls[i]=o(),i==="ffmpeg"&&(Ls.native=o()),a.outdated&&!ef&&(ef=!0,r(ns(a.version,{local:a.local,short:!0}),!0)),!0;let s=a.steps.find(c=>!c.ok&&!c.advisory);return r(a.reachable?`Downloads need one more step: ${s?.label??"setup"}`:a.local?"Downloads need the Diaton helper. Setup is in Diaton settings.":`The bridge did not answer: ${a.error||"check its URL and token"}`,!0),n({section:"downloads"}),!1}function lt(e,t=!1){typeof Spicetify<"u"&&Spicetify?.showNotification&&Spicetify.showNotification(e,t,t?6e3:4e3)}function fy(e){if(typeof e!="number"||!Number.isFinite(e)||e<=0)return"";let t=Math.round(e/1e3*10)/10;return Number.isInteger(t)?`${t} kHz`:`${t.toFixed(1)} kHz`}function rf(e){if(!e)return"";let t=e.codec?String(e.codec).toUpperCase():"",n=e.bit_depth??e.bits_per_sample,r=n?`${n}-bit`:"",o=e.bitrate,i=!r&&typeof o=="number"&&Number.isFinite(o)&&o>0?`${Math.round(o/1e3)} kbps`:"",a=fy(e.sample_rate_hz??e.sample_rate),s=[r||i,a].filter(Boolean).join("/");return[t,s].filter(Boolean).join(" ")}function py(e){if(!e)return"track";let t=e.artist||(Array.isArray(e.artists)?e.artists.join(", "):"");return e.title?t?`${e.title} \u2014 ${t}`:e.title:t||"track"}function tf(e){if(typeof e!="number"||!Number.isFinite(e)||e<0)return"";let t=Math.round(e);return`${Math.floor(t/60)}:${String(t%60).padStart(2,"0")}`}function my(e,t){if(typeof e!="number"||!Number.isFinite(e)||typeof t!="number"||!Number.isFinite(t)||t<=0)return null;let n=Math.round(e-t/1e3),r=n===0?"\xB10s":`${n>0?"+":""}${n}s`;return{delta:n,label:r,rough:Math.abs(n)>5}}function hy(e){if(typeof document>"u"||typeof document.querySelector!="function")return null;let t=document.querySelectorAll?.("[data-crate-uri]")??[];for(let n of t){if(n?.dataset?.crateUri!==e)continue;let r=n.querySelector?.('a[href*="/track/"]')?.textContent?.trim()||"",o=Array.from(n.querySelectorAll?.('a[href*="/artist/"]')??[]).map(a=>a.textContent?.trim()).filter(Boolean),i=n.querySelector?.('a[href*="/album/"]')?.textContent?.trim()||"";return{title:r,artist:o.join(", "),album:i}}return null}function gy(e,t,n){return e?typeof e.get=="function"?e.get(t)??e.get(n)??null:typeof e=="object"?e[t]??e[n]??null:null:null}function yy(e,t=null){let n=_e(e)||"",r=n?ie[n]:null,o=gy(t,e,n),i=!o?.title||!o?.artist?hy(e):null,a={},s=o?.title||i?.title||"",c=o?.artist||i?.artist||"",l=o?.album||i?.album||"",u=o?.isrc??r?.isrc??null,p=Number.isFinite(o?.duration_ms)&&o.duration_ms>0?o.duration_ms:Number.isFinite(r?.duration_ms)&&r.duration_ms>0?r.duration_ms:null,d=Number.isFinite(r?.tempo)&&r.tempo>0?r.tempo:Number.isFinite(o?.tempo)&&o.tempo>0?o.tempo:null,f=(r?ge(r.key,r.mode):null)||o?.camelot||null,h=r&&Number.isInteger(r.key)&&r.key>=0&&(r.mode===0||r.mode===1)?Re(r.key,r.mode):o?.name||o?.key||null,g=Number.isFinite(r?.energy)?r.energy:Number.isFinite(o?.energy)?o.energy:null,v=r?.release_date||o?.year||o?.release_date||"";return s&&(a.title=s),c&&(a.artist=c),l&&(a.album=l),u&&(a.isrc=u),p!=null&&(a.duration_ms=p),d!=null&&(a.bpm=d),h&&(a.key=h),f&&(a.camelot=f),g!=null&&(a.energy=g),v&&(a.year=String(v)),Object.keys(a).length>0?a:void 0}function by(e,t){let n=URL.createObjectURL(e),r=m("a");r.href=n,r.download=t,r.rel="noopener",document.body.appendChild(r),r.click(),r.remove(),setTimeout(()=>URL.revokeObjectURL(n),12e4)}async function wy(e,{folder:t,openInBrowser:n=k.openInBrowser,signal:r,quiet:o=!1,loadFolderFn:i=jr,ensureWritableFn:a=An,hasFileInFolderFn:s=Sd,writeIntoFolderFn:c=Ad,fetchFileFn:l=cd,saveBlobFn:u=by,openUrlFn:p=f=>typeof window<"u"?window.open?.(f,"_blank","noopener"):null,notifyFn:d=lt}={}){let f=Rt(e),h=t!==void 0?t:await i();if(h&&await a(h)){if(await s(h,f))return o||d(`Skipped ${f} \u2014 already in ${h.name}.`),{method:"skipped",name:f,folder:h.name};try{let{blob:g}=await l(e,{signal:r});return await c(h,f,g),o||d(`Saved ${f} to ${h.name}.`),{method:"folder",name:f,folder:h.name}}catch(g){if(g?.name==="AbortError"||r?.aborted)throw g;console.warn("Diaton: writing to the chosen folder failed, falling back",g)}}if(n){let g=ca(e);if(g&&p(g))return o||d(`Opened in your browser \u2014 ${f} will land in its downloads folder.`),{method:"browser",name:f}}try{let{blob:g,name:v}=await l(e,{signal:r});return u(g,v),o||d(`Sent ${v} to the browser. If nothing appeared, Settings \u2192 Downloads has a link.`),{method:"blob",name:v}}catch(g){if(g?.name==="AbortError"||r?.aborted)throw g;return d(`Kept on the bridge only: ${g.message}`,!0),{method:"bridge-only",name:f,error:g}}}function vy(e,{expectedDurationMs:t=null,signal:n=null}={}){return n?.aborted?Promise.resolve(null):new Promise(r=>{let o=!1,i=()=>a(null),a=d=>{o||(o=!0,typeof document<"u"&&document.removeEventListener("keydown",s,!0),n?.removeEventListener?.("abort",i),Spicetify?.PopupModal?.hide?.(),r(d))},s=d=>{d.key==="Escape"&&(d.preventDefault(),d.stopPropagation(),a(null))},c=m("div","crate-picker"),l=Number.isFinite(t)&&t>0?` Spotify length: ${tf(t/1e3)}.`:"";c.appendChild(m("p","crate-picker__hint",`Several Tidal versions match. Pick the one to download:${l}`));for(let d of e.candidates||[]){let f=m("div","crate-picker__item");f.setAttribute("role","button"),f.tabIndex=0;let h=m("div","crate-picker__title"),g=m("span",null,d.version?`${d.title} \xB7 ${d.version}`:d.title),v=[d.artist,d.album,d.year].filter(Boolean);h.appendChild(g),v.length>0&&h.appendChild(m("span","crate-picker__meta",` \u2014 ${v.join(" \xB7 ")}`)),f.appendChild(h);let b=m("div","crate-drawer__actions"),T=d.duration_seconds??d.duration_s,x=tf(T),S=my(T,t),C=rf(d),O=[];x&&O.push(S?`${x} (${S.label}${S.rough?" \u26A0":""})`:x),C&&O.push(C),d.explicit&&O.push("Explicit"),O.length>0&&b.appendChild(m("span","crate-picker__meta",O.join(" \xB7 ")));let F=d.url||(d.id!=null?os(d.id):"");if(F){let Q=m("a","crate-btn crate-btn--ghost","Open on Tidal");Q.href=F,Q.target="_blank",Q.rel="noopener noreferrer",Q.addEventListener("click",Z=>{Z.stopPropagation()}),b.appendChild(Q)}f.appendChild(b);let G=()=>a(d.id);f.addEventListener("click",G),f.addEventListener("keydown",Q=>{(Q.key==="Enter"||Q.key===" ")&&(Q.preventDefault(),G())}),c.appendChild(f)}let u=m("div","crate-drawer__actions"),p=m("button","crate-btn crate-btn--ghost","Cancel");p.type="button",p.addEventListener("click",()=>a(null)),u.appendChild(p),c.appendChild(u),typeof document<"u"&&document.addEventListener("keydown",s,!0),n?.addEventListener?.("abort",i,{once:!0}),Spicetify.PopupModal.display({title:"Choose a version",content:c})})}async function nf(e,{folder:t,metadata:n,format:r,signal:o,deliverOpts:i,quiet:a=!1,onStage:s}={}){let l=(await od(e,{metadata:n,format:r??k.downloadFormat,signal:o}))?.id;s?.("Queued"),a||lt(`Queued download (${String(l||"").slice(0,6)})\u2026`);let u;try{u=await ad(l,{signal:o,onUpdate:p=>{p?.status==="queued"?s?.("Queued"):p?.status==="running"?s?.("Downloading"):p?.status==="needs_selection"&&s?.("Waiting for version choice")}})}catch(p){throw(p?.name==="AbortError"||o?.aborted)&&l&&Hr(l,{deleteFile:!1}).catch(()=>{}),p}if(u.status==="downloaded"||u.status==="exists"){let p=rf(u.audio),d=Rt(u);if(Array.isArray(u.warnings)&&u.warnings.length>0&&lt(`Warning: ${u.warnings[0]}`,!0),u.saved_locally)return a||lt(u.status==="exists"?`Already in your folder: ${d}`:`Saved ${d}${p?` (${p})`:""}`),{outcome:u.status==="exists"?"skipped":"saved",job:u,delivery:{method:"local",name:d}};if(a||lt(`${u.status==="exists"?"Already on bridge":"Ready"}: ${py(u.track)}${p?` (${p})`:""}`),k.saveToDevice){s?.("Saving to folder");let f=await wy(u,{folder:t,signal:o,quiet:a,...i});return{outcome:f.method==="skipped"?"skipped":"saved",job:u,delivery:f}}return{outcome:"saved",job:u,delivery:{method:"bridge-only",name:Rt(u)}}}return{outcome:u.status,job:u}}async function xy(e,{folder:t,metadata:n,format:r,signal:o,chooseCandidateFn:i,deliverOpts:a,quiet:s=!1,onStage:c}={}){let l=await nf(rd(e),{folder:t,metadata:n,format:r,signal:o,deliverOpts:a,quiet:s,onStage:c});if(l.outcome==="saved"||l.outcome==="skipped")return l.outcome;if(l.outcome==="needs_selection"){c?.("Waiting for version choice");let p=await(i??vy)(l.job,{expectedDurationMs:n?.duration_ms??null,signal:o});if(o?.aborted)throw l.job?.id&&Hr(l.job.id,{deleteFile:!1}).catch(()=>{}),o.reason??new DOMException("Aborted","AbortError");if(p==null)return"cancelled";let d=await nf(os(p),{folder:t,metadata:n,format:r,signal:o,deliverOpts:a,quiet:s,onStage:c});return d.outcome==="saved"||d.outcome==="skipped"?d.outcome:(lt(`Download failed: ${d.job?.error||d.outcome}`,!0),"failed")}return lt(`Download failed: ${l.job?.error||l.outcome}`,!0),"failed"}function _y(e){let t=new Set,n=[];for(let r of e||[])rt(r)&&(t.has(r)||(t.add(r),n.push(r)));return n}async function mr(e,{format:t,onProgress:n,trackMetaMap:r,signal:o,loadFolderFn:i=jr,ensureWritableFn:a=An,chooseCandidateFn:s,deliverOpts:c,ensureReadyFn:l=dy}={}){let u=t||k.downloadFormat,p={saved:0,skipped:0,failed:0,cancelled:0,total:0};if(!Bt())return lt("A remote bridge needs its token. Add it in Diaton settings.",!0),qr({section:"downloads"}),p;if(bt()&&!await l({format:u}))return p;let d=_y(e);if(d.length===0)return{saved:0,skipped:0,failed:0,cancelled:0,total:0};let f=null;if(k.saveToDevice&&!bt()){let g=await i();g&&await a(g,{request:!0})&&(f=g)}let h=d.map(g=>({uri:g,metadata:yy(g,r),format:u,folder:f,chooseCandidateFn:s,deliverOpts:c}));return Zd(h,{signal:o,onProgress:n,runner:async(g,{signal:v,getBatchTotal:b,setStage:T})=>{try{return await xy(g.uri,{folder:g.folder,metadata:g.metadata,format:g.format,signal:v,chooseCandidateFn:g.chooseCandidateFn,deliverOpts:g.deliverOpts,quiet:b()>1,onStage:T})}catch(x){if(x?.name==="AbortError"||v?.aborted)throw x;return lt(`Download failed: ${x.message}`,!0),"failed"}},onSummary:({saved:g,skipped:v,failed:b,cancelled:T,total:x})=>{if(x>1){let S=[`${g} saved`];v>0&&S.push(`${v} skipped`),T>0&&S.push(`${T} cancelled`),b>0&&S.push(`${b} failed`),lt(`Downloads: ${S.join(", ")} (${x} total)`)}}})}function of(){let e=n=>Array.isArray(n)&&n.length>0&&n.every(r=>rt(r));if(typeof Spicetify?.ContextMenu?.SubMenu=="function"){let n=Wn.map(o=>new Spicetify.ContextMenu.Item(o.label,i=>{mr(i,{format:o.value})},e)),r=new Spicetify.ContextMenu.SubMenu("Download track",n,e);return r.register(),()=>{r.deregister?.()}}let t=new Spicetify.ContextMenu.Item("Download track",n=>{mr(n)},e,"download");return t.register(),()=>{t.deregister?.()}}var no=null;function ya(e,t){if(e.textContent="",t!=null){if(Array.isArray(t)){for(let n of t)n!=null&&e.appendChild(n);return}if(typeof t=="string"){e.textContent=t;return}e.appendChild(t)}}function cf(e){try{e?.focus?.()}catch{}}function af(e){let t=typeof document<"u"?document.activeElement:null;return!t||t===e||!e.contains?.(t)?null:t.dataset?.crateFocus||""}function sf(e,t,n){if(n===null)return;let r=null;if(n){for(let o of t.querySelectorAll?.("[data-crate-focus]")??[])if(o.dataset?.crateFocus===n&&!o.disabled){r=o;break}}cf(r??e)}function ba(){if(!no)return;let e=no;no=null,typeof document<"u"&&document.removeEventListener("keydown",e.onKeyDown,!0),e.root.classList?.remove("crate-drawer--open"),e.root.remove?.(),e.controller.signal.aborted||e.controller.abort(new DOMException("Drawer closed","AbortError"));try{e.onClose?.()}catch(t){console.warn("Diaton: drawer onClose handler failed",t)}if(e.previousFocus&&e.previousFocus.isConnected)try{e.previousFocus.focus()}catch{}}function wa({title:e="",subtitle:t="",body:n=null,footer:r=null,onClose:o}={}){no&&ba();let i=typeof document<"u"&&document.activeElement?document.activeElement:null,a=new AbortController,s=m("aside","crate-drawer");s.setAttribute("role","dialog"),s.setAttribute("aria-modal","false"),s.tabIndex=-1;let c=m("div","crate-drawer__head"),l=m("div","crate-drawer__heading"),u=m("h2","crate-drawer__title",e);u.id="crate-drawer-title",s.setAttribute("aria-labelledby",u.id),l.appendChild(u);let p=m("div","crate-picker__hint",t);p.setAttribute("role","status"),p.setAttribute("aria-live","polite"),p.setAttribute("aria-atomic","true"),p.hidden=!t,l.appendChild(p);let d=m("button","crate-drawer__close","\xD7");d.type="button",d.setAttribute("aria-label","Close drawer"),d.addEventListener("click",()=>ba()),c.append(l,d);let f=m("div","crate-drawer__body");ya(f,n);let h=m("div","crate-drawer__foot");ya(h,r),h.hidden=r==null,s.append(c,f,h),document.body.appendChild(s),s.offsetWidth,s.classList.add("crate-drawer--open"),cf(s);let g=v=>{v.key==="Escape"&&(v.preventDefault(),v.stopPropagation(),v.stopImmediatePropagation?.(),ba())};return document.addEventListener("keydown",g,!0),no={root:s,controller:a,onClose:o,onKeyDown:g,previousFocus:i},{root:s,bodyEl:f,footerEl:h,signal:a.signal,setTitle(v){u.textContent=v??""},setSubtitle(v){p.textContent=v??"",p.hidden=!v},setBody(v){let b=af(f),T=f.scrollTop||0;ya(f,v),T>0&&(f.scrollTop=T),sf(s,f,b)},setFooter(v){let b=af(h);ya(h,v),h.hidden=v==null,sf(s,h,b)},close:ba}}var ky=12,Sy=20,Me=1e-12,ut=.1,Ds=2048,Ay=.15,Cy=.99,Ey=21e4,Ty=9e4,My=18e4,Ly=4,Iy=new Set(["smooth","warmup-peak","peak-cooldown","wave","staircase","tempo-ramp"]),Is=[[0,.55],[.38,.85],[.58,.45],[.85,.98],[1,.65]],va=0,xa=1,_a=2,Dy=["steady","build","cooldown"],Ry={classic:{key:.6,tempo:.25,energy:.15},dynamic:{key:.5,tempo:.3,energy:.2},"tempo-first":{key:.2,tempo:.6,energy:.2}};function Rn(e){return typeof e=="number"&&Number.isFinite(e)&&e>0}function Dn(e){return typeof e=="number"&&Number.isFinite(e)}function ro(e){return e<0?0:e>1?1:e}function Ny(e){return Iy.has(e)?e:"smooth"}function Py(e){return e==="dynamic"||e==="tempo-first"?e:"classic"}function Oy(e){return typeof e=="number"&&Number.isFinite(e)&&e>=0?Math.floor(e):1}function $y(e){return e==="dark-to-bright"||e==="bright-to-dark"?e:"off"}function uf(e,t=e){if(!e||!t)return null;let n=t.tempo??e.tempo;if(!Rn(n))return null;let r=pe(t.camelot??e.camelot)??ge(t.key??e.key,t.mode??e.mode);if(!r)return null;let o=At(r),i=t.key??e.key,a=t.mode??e.mode,s=jn(i,a)?i:o.key,c=jn(i,a)?a:o.mode,l=Dn(t.energy)?t.energy:Dn(e.energy)?e.energy:null,u=Dn(t.valence)?t.valence:Dn(e.valence)?e.valence:null,p=t.time_signature??t.timeSignature??e.time_signature??e.timeSignature,d=typeof p=="number"&&Number.isFinite(p)&&p>0?Math.round(p):null,f=typeof e.uri=="string"?e.uri:"",h=e.id??(f.startsWith("spotify:track:")?f.split(":")[2]??"":"");return{uri:f,id:h,title:e.title||e.name||h,artist:e.artist||"",key:s,mode:c,name:Re(s,c),camelot:r,tempo:n,energy:l,valence:u,time_signature:d}}function Rs(e){return(typeof e?.artist=="string"?e.artist:"").split(",")[0].trim().toLowerCase()}function Fy(e,t){let n=Rs(e);return n&&n===Rs(t)?ut:0}function df(e,t,{bias:n="steady"}={}){return Ci(e,t,{bias:n})-Fy(e,t)}function ff(e){let t=typeof e?.duration_ms=="number"&&Number.isFinite(e.duration_ms)&&e.duration_ms>0?e.duration_ms:Ey,n=t>=3e5?3e4:t>=21e4?2e4:1e4;return Math.max(Ty,t-n)}function oo(e){if(!Array.isArray(e)||e.length===0)return 0;let t=0;for(let n=0;n<e.length;n+=1)t+=ff(e[n]);return t}function lf(e,t,n){let r=t.length;if(r===0)return;if(r===1){let a=t[0];n[a]=ro(.75*.5+.25*e[a]);return}let o=t.slice().sort((a,s)=>e[a]-e[s]||a-s),i=0;for(;i<r;){let a=i;for(;a+1<r&&e[o[a+1]]===e[o[i]];)a+=1;let c=(i+a)*.5/(r-1);for(let l=i;l<=a;l+=1){let u=o[l];n[u]=ro(.75*c+.25*e[u])}i=a+1}}function By(e){let t=e.length,n=new Float64Array(t),r=new Float64Array(t),o=new Float64Array(t),i=new Float64Array(t).fill(NaN),a=new Float64Array(t).fill(NaN),s=1/0,c=-1/0;for(let d=0;d<t;d+=1){let f=e[d]?.tempo;Rn(f)&&(f<s&&(s=f),f>c&&(c=f))}let l=c>s?c-s:0,u=new Array(t),p=[];for(let d=0;d<t;d+=1){u[d]=d;let f=e[d],h=Rn(f?.tempo)&&l>0?(f.tempo-s)/l:.5;n[d]=h;let g=Dn(f?.energy)?ro(f.energy/100):.5;r[d]=ro(.7*g+.3*h),Dn(f?.valence)&&(i[d]=ro(f.valence/100),p.push(d))}return lf(r,u,o),lf(i,p,a),{normTempo:n,intensity:o,valence:a,validValenceCount:p.length}}function Uy(e){if(e<=0)return .55;if(e>=1)return .65;for(let t=1;t<Is.length;t+=1){let[n,r]=Is[t-1],[o,i]=Is[t];if(e<=o)return r+(e-n)/(o-n)*(i-r)}return .65}function Hy(e,t){return e==="warmup-peak"?t:e==="peak-cooldown"?1-t:e==="wave"?Uy(t):e==="staircase"?t<.25?.3:t<.5?.55:t<.75?.8:.95:e==="tempo-ramp"?t:NaN}function Wy(e,t){return e==="dark-to-bright"?.15+.7*t:e==="bright-to-dark"?.85-.7*t:NaN}function zy(e,t,n){if(!e||!t||n===va)return 0;let r=(t.number-e.number+12)%12;return n===xa&&e.letter==="A"&&t.letter==="B"&&r===3||n===_a&&e.letter==="B"&&t.letter==="A"&&r===9?.08:0}function jy(e,t,n,r){let o=e!=="smooth",i=new Float64Array(r),a=new Float64Array(r),s=new Int8Array(r),c=Math.max(1,r-1);for(let d=0;d<r;d+=1){let f=r>1?d/c:0;i[d]=o?Hy(e,f):NaN,a[d]=t?Wy(n,f):NaN}let l=va,u=!0,p=new Int32Array(r+1);if(o&&r>1){for(let d=1;d<r;d+=1){let f=i[d]-i[d-1],h=f>.01?xa:f<-.01?_a:va;s[d]=h,d===1?l=h:(h!==l&&(u=!1),p[d]=p[d-1]+(h!==s[d-1]?1:0))}p[r]=p[r-1]}return{arcTargetAt:i,moodTargetAt:a,stepBiasAt:s,biasChanges:p,uniformBias:l,isUniformBias:u}}function qy(e,t,n){let r=e.length,o=new Int32Array(r).fill(-1),i=new Map,a=[];for(let u=0;u<r;u+=1){let p=Rs(e[u]);if(!p)continue;let d=i.get(p);d===void 0&&(d=a.length,i.set(p,d),a.push(0)),o[u]=d,a[d]+=1}let s=Math.max(1,n),c=new Int32Array(a.length),l=0;for(let u=0;u<a.length;u+=1){let p=a[u],d=0;t>0&&p>1&&(t===1?d=p<s?1:0:d=Math.max(0,Math.min(t,Math.floor(s/p)-1))),c[u]=d,d>l&&(l=d)}return{artistId:o,artistWindowById:c,maxArtistW:l}}function ka(e,{arc:t="smooth",harmonicStyle:n="classic",artistWindow:r=1,moodDirection:o="off",targetLength:i=null}={}){let a=e.length,s=i!==null?i:a,c=Ny(t),l=Py(n),u=Ry[l],p=Oy(r),d=$y(o),{normTempo:f,intensity:h,valence:g,validValenceCount:v}=By(e),b=d!=="off"&&a>0&&v*2>=a,T=c!=="smooth",x=T?.45:b?.25:0,S=l==="dynamic"?2:1,C=l==="dynamic",O=c==="tempo-ramp",{arcTargetAt:F,moodTargetAt:G,stepBiasAt:Q,biasChanges:Z,uniformBias:le,isUniformBias:q}=jy(c,b,d,s),{artistId:z,artistWindowById:D,maxArtistW:y}=qy(e,p,s),w=e.map(Po),P=new Float64Array(a),$=new Float64Array(a);for(let E=0;E<a;E+=1)P[E]=Rn(w[E].tempo)?w[E].tempo:NaN,$[E]=Dn(w[E].energy)?w[E].energy:NaN;let B=(E,N,I,M,A)=>{let L=Dy[A],X=w[E],ee=w[N],V=S*Si(X.key,ee.key,L);C&&(V+=zy(X.key,ee.key,A));let ae=Math.min(1,I+V),ne=$[E],ce=$[N],me=ne===ne&&ce===ce?Ai(ne,ce,L):.5;return ae*u.key+M+me*u.energy},_=(E,N,I)=>{let M=I.tempo*u.tempo-I.meterPenalty;if(O){let A=P[E],L=P[N];A===A&&L===L&&L<A*Cy&&(M-=Ay)}return M},R;if(a<=Ds&&q){let E=new Float64Array(a*a).fill(NaN);R=(N,I)=>{let M=N*a+I,A=E[M];if(A!==A){let L=Rr(w[N],w[I]);A=B(N,I,L.keyBase,_(N,I,L),le),E[M]=A}return A}}else if(a<=Ds){let E=[0,0,0];for(let A=1;A<s;A+=1)E[Q[A]]+=1;let N=va;E[xa]>E[N]&&(N=xa),E[_a]>E[N]&&(N=_a);let I=new Float64Array(a*a).fill(NaN),M=new Map;R=(A,L,X)=>{let ee=Q[X],V=A*a+L;if(ee===N){let ce=I[V];if(ce!==ce){let me=Rr(w[A],w[L]);ce=B(A,L,me.keyBase,_(A,L,me),N),I[V]=ce}return ce}let ae=V*3+ee,ne=M.get(ae);if(ne===void 0){let ce=Rr(w[A],w[L]);ne=B(A,L,ce.keyBase,_(A,L,ce),ee),M.set(ae,ne)}return ne}}else{let E=new Map;R=(N,I,M)=>{let A=N*a+I,L=E.get(A);if(L===void 0){let ee=Rr(w[N],w[I]);L={keyBase:ee.keyBase,rest:_(N,I,ee)},E.set(A,L)}let X=q?le:Q[M];return B(N,I,L.keyBase,L.rest,X)}}let W=O?f:h,Y;x===0?Y=()=>0:T&&b?Y=(E,N)=>{let I=1-Math.abs(W[E]-F[N]),M=g[E],A=M===M?1-Math.abs(M-G[N]):1;return .7*I+.3*A}:T?Y=(E,N)=>1-Math.abs(W[E]-F[N]):Y=(E,N)=>{let I=g[E];return I===I?1-Math.abs(I-G[N]):1};let oe=Math.max(1,s-1),J=(1-x)/oe,K=s>0?x/s:0,se=1/oe;return{n:a,m:s,tracks:e,arc:c,harmonicStyle:l,artistWindow:p,moodDirection:d,moodActive:b,hasShape:T,alphaArc:x,pairWeight:J,arcWeight:K,penaltyWeight:se,pairAt:R,arcFit:Y,intensity:h,normTempo:f,valence:g,artistId:z,artistWindowById:D,maxArtistW:y,isUniformBias:q,biasChanges:Z}}function pf(e,t){let n=t.length;if(n===0)return 0;if(n===1)return e.alphaArc>0?e.alphaArc*e.arcFit(t[0],0):0;let{pairAt:r,arcFit:o,alphaArc:i,pairWeight:a,arcWeight:s,penaltyWeight:c,artistId:l,artistWindowById:u,maxArtistW:p}=e,d=0;for(let h=1;h<n;h+=1)d+=r(t[h-1],t[h],h);let f=a*d;if(i>0){let h=0;for(let g=0;g<n;g+=1)h+=o(t[g],g);f+=s*h}if(p>0){let h=0;for(let g=1;g<n;g+=1){let v=l[t[g]];if(v<0)continue;let b=u[v];if(b<=0)continue;let T=b<g?b:g;for(let x=1;x<=T;x+=1)l[t[g-x]]===v&&(h+=ut*((b-x+1)/b))}f-=c*h}return f}function Ky(e,{arc:t="smooth",harmonicStyle:n="classic",artistWindow:r=1,moodDirection:o="off"}={}){if(!Array.isArray(e)||e.length===0)return 0;let i=ka(e,{arc:t,harmonicStyle:n,artistWindow:r,moodDirection:o}),a=new Int32Array(e.length);for(let s=0;s<e.length;s+=1)a[s]=s;return pf(i,a)}function mf(e,{startUri:t=null,endUri:n=null,fixed:r=null}={}){let o=e.length,i=new Int32Array(o).fill(-1),a=new Uint8Array(o),s=d=>d?e.findIndex(f=>f?.uri===d):-1,c=(d,f)=>{i[f]=d,a[d]=1},l=s(t);l>=0&&c(l,0);let u=s(n);u>=0&&!a[u]&&o>1&&c(u,o-1);let p=[];for(let d of Array.isArray(r)?r:[]){let f=s(d?.uri),h=Number(d?.index);f<0||!Number.isFinite(h)||p.push({track:f,index:Math.max(0,Math.min(o-1,Math.round(h)))})}p.sort((d,f)=>d.index-f.index||d.track-f.track);for(let{track:d,index:f}of p)if(!a[d])for(let h=0;h<o;h+=1){let g=f-h,v=f+h;if(g>=0&&i[g]<0){c(d,g);break}if(v<o&&i[v]<0){c(d,v);break}}return i}function hf(e,t={}){if(!Array.isArray(e))return[];let n=mf(e,t||{});return Array.from(n,r=>r>=0?e[r]:null)}function gf(e){return e<=200?8:e<=400?6:e<=800?3:e<=Ds?2:1}function yf(e,t,n){let{tracks:r,arc:o,intensity:i}=e;if(t.length===0)return[];if(o==="warmup-peak"||o==="staircase")return t.slice().sort((d,f)=>i[d]-i[f]||d-f).slice(0,n);if(o==="peak-cooldown")return t.slice().sort((d,f)=>i[f]-i[d]||d-f).slice(0,n);if(o==="wave")return t.slice().sort((d,f)=>Math.abs(i[d]-.55)-Math.abs(i[f]-.55)||d-f).slice(0,n);if(o==="tempo-ramp")return t.slice().sort((d,f)=>{let h=Rn(r[d]?.tempo)?r[d].tempo:1/0,g=Rn(r[f]?.tempo)?r[f].tempo:1/0;return h-g||d-f}).slice(0,n);let a=t.filter(d=>Rn(r[d]?.tempo));if(a.length===0)return[t[0]];let s=a.slice().sort((d,f)=>r[d].tempo-r[f].tempo||d-f),c=r[s[Math.floor(s.length/2)]].tempo,l=a[0],u=1/0;for(let d of a){let f=Math.abs(r[d].tempo-c);f<u&&(u=f,l=d)}let p=[l];for(let d of[0,1,.25,.75,.5,.125,.875]){let f=s[Math.round(d*(s.length-1))];p.includes(f)||p.push(f)}return p.slice(0,n)}function bf(e,t,n){let{n:r,pairAt:o,arcFit:i,alphaArc:a,pairWeight:s,arcWeight:c,penaltyWeight:l,artistId:u,artistWindowById:p,maxArtistW:d}=e,f=t.length,h=new Int32Array(f),g=new Uint8Array(r);for(let b=0;b<f;b+=1)t[b]>=0&&(g[t[b]]=1);n>=0&&(g[n]=1);let v=[];for(let b=0;b<r;b+=1)g[b]||v.push(b);for(let b=0;b<f;b+=1){if(t[b]>=0){h[b]=t[b];continue}if(b===0&&n>=0){h[0]=n;continue}let T=b>0?h[b-1]:-1,x=b+1<f?t[b+1]:-1,S=0,C=-1/0;for(let O=0;O<v.length;O+=1){let F=v[O],G=T>=0?s*o(T,F,b):0;if(a>0&&(G+=c*i(F,b)),x>=0&&(G+=s*o(F,x,b+1)),d>0){let Q=u[F];if(Q>=0){let Z=p[Q];if(Z>0){let le=Z<b?Z:b;for(let z=1;z<=le;z+=1)u[h[b-z]]===Q&&(G-=l*(ut*((Z-z+1)/Z)));let q=Z<f-1-b?Z:f-1-b;for(let z=1;z<=q;z+=1){let D=t[b+z];D>=0&&u[D]===Q&&(G-=l*(ut*((Z-z+1)/Z)))}}}}G>C&&(C=G,S=O)}h[b]=v.splice(S,1)[0]}return h}function In(e,t,n,r){let{penaltyWeight:o,artistId:i,artistWindowById:a,maxArtistW:s}=e;if(s<=0)return 0;let c=t.length,l=n-s>0?n-s:0,u=r+s<c-1?r+s:c-1,p=0;for(let d=l+1;d<=u;d+=1){let f=i[t[d]];if(f<0)continue;let h=a[f];if(h<=0)continue;let g=d-l,v=h<g?h:g;for(let b=1;b<=v;b+=1)i[t[d-b]]===f&&(p+=ut*((h-b+1)/h))}return o*p}function Ye(e,t,n,r){let{pairAt:o,arcFit:i,alphaArc:a,pairWeight:s,arcWeight:c,maxArtistW:l}=e,u=t.length,p=n>0?n:0,d=r<u-1?r:u-1,f=0,h=p>1?p:1,g=d+1<u-1?d+1:u-1,v=0;for(let b=h;b<=g;b+=1)v+=o(t[b-1],t[b],b);if(f+=s*v,a>0){let b=0;for(let T=p;T<=d;T+=1)b+=i(t[T],T);f+=c*b}return l>0&&(f-=In(e,t,p,d)),f}function Ln(e,t,n){let r=t,o=n;for(;r<o;){let i=e[r];e[r]=e[o],e[o]=i,r+=1,o-=1}}function wf(e,t,n){let r=t.length;if(r<3)return t;let o=Sy,i=r>250?5:ky,a=e.maxArtistW,s=new Int32Array(r),c=new Int32Array(r),l=-1;for(let q=0;q<r;q+=1)n[q]>=0&&(l=q),s[q]=l;l=r;for(let q=r-1;q>=0;q-=1)n[q]>=0&&(l=q),c[q]=l;let u=q=>n[q]>=0,p=!1,d=!1,f=!1;for(let q=0;q<r&&!p;q+=1)u(q)?f=d:f?p=!0:d=!0;let{pairAt:h,arcFit:g,alphaArc:v,pairWeight:b,arcWeight:T,penaltyWeight:x,artistId:S,artistWindowById:C,isUniformBias:O,biasChanges:F}=e,G=(q,z,D)=>{let y=b*h(q,z,D);if(a===1){let w=S[z];w>=0&&w===S[q]&&C[w]===1&&(y-=x*ut)}return y},Q=a>1?new Float64Array(r):null,Z=()=>{if(!Q)return;let q=0;Q[0]=0;for(let z=1;z<r;z+=1){let D=S[t[z]];if(D>=0){let y=C[D];if(y>0){let w=y<z?y:z;for(let P=1;P<=w;P+=1)S[t[z-P]]===D&&(q+=x*(ut*((y-P+1)/y)))}}Q[z]=q}},le=(q,z)=>{let D=z+a<r-1?z+a:r-1;return Q[D]-(q>0?Q[q-1]:0)};for(let q=0;q<i;q+=1){let z=!1;for(let y=0;y<r-1;y+=1){if(u(y)||u(y+1))continue;let w=Ye(e,t,y,y+1);Ln(t,y,y+1),Ye(e,t,y,y+1)>w+Me?z=!0:Ln(t,y,y+1)}Q&&Z();for(let y=0;y<r-1;y+=1){if(u(y))continue;let w=Math.min(r-1,y+o,c[y]-1);if(w<y+2)continue;let P=y>1?y:1,$=w+1<r-1?w+1:r-1;if(O||F[$]===F[P]){let _=P,R=y>0?t[y-1]:-1,W=t[y],Y=h(W,t[y+1],_),oe=h(t[y+1],W,_);for(let J=y+2;J<=w;J+=1){let K=t[J],se=t[J-1];Y+=h(se,K,_),oe+=h(K,se,_);let E=J+1<r?t[J+1]:-1,N=b*((R>=0?h(R,K,_)-h(R,W,_):0)+(E>=0?h(W,E,_)-h(K,E,_):0)+(oe-Y));if(v>0){let I=0;for(let M=y;M<=J;M+=1){let A=t[M];I+=g(A,y+J-M)-g(A,M)}N+=T*I}if(a===1){let I=0;if(R>=0){let M=S[R];M>=0&&C[M]===1&&(S[K]===M&&(I+=ut),S[W]===M&&(I-=ut))}if(E>=0){let M=S[E];M>=0&&C[M]===1&&(S[W]===M&&(I+=ut),S[K]===M&&(I-=ut))}N-=x*I}else if(a>1){if(N+le(y,J)<=Me)continue;let I=In(e,t,y,J);Ln(t,y,J);let M=In(e,t,y,J);if(N-=M-I,N>Me){z=!0,Z(),W=t[y],Y=0,oe=0;for(let A=y+1;A<=J;A+=1)Y+=h(t[A-1],t[A],_),oe+=h(t[A],t[A-1],_);continue}Ln(t,y,J);continue}if(N>Me){Ln(t,y,J),z=!0,W=t[y];let I=Y;Y=oe,oe=I}}continue}for(let _=y+2;_<=w;_+=1){let R=Ye(e,t,y,_);Ln(t,y,_),Ye(e,t,y,_)>R+Me?(z=!0,Q&&Z()):Ln(t,y,_)}}let D=r>250&&q>=1?1:3;for(let y=1;y<=D;y+=1)if(!(r<=y+1))for(let w=0;w<=r-y;w+=1){if(u(w)||c[w]<w+y)continue;let P=Math.max(0,w-o,s[w]+1),$=Math.min(r-y,w+o,c[w]-y);if(P>=$)continue;let B=t[w],_=y>1?t[w+1]:0,R=y>2?t[w+2]:0,W=y===1?B:y===2?_:R,Y=P>1?P:1,oe=$+y<r-1?$+y:r-1,J=O||F[oe]===F[Y];if(J&&a<=1){let K=Y,se=w>0?t[w-1]:-1,E=w+y<r?t[w+y]:-1,N=(se>=0&&E>=0?G(se,E,K):0)-(se>=0?G(se,B,K):0)-(E>=0?G(W,E,K):0),I=-1,M=Me,A=0;for(let L=w-1;L>=P;L-=1){if(v>0){let ce=t[L];A+=T*(g(ce,L+y)-g(ce,L))}if(y===1&&L===w-1)continue;let X=L>0?t[L-1]:-1,ee=t[L],V=(X>=0?G(X,B,K):0)+G(W,ee,K)-(X>=0?G(X,ee,K):0),ae=0;v>0&&(ae=T*(g(B,L)-g(B,w)),y>1&&(ae+=T*(g(_,L+1)-g(_,w+1))),y>2&&(ae+=T*(g(R,L+2)-g(R,w+2))));let ne=N+V+A+ae;ne>M&&(M=ne,I=L)}A=0;for(let L=w+1;L<=$;L+=1){if(v>0){let ce=t[L+y-1];A+=T*(g(ce,L-1)-g(ce,L+y-1))}let X=t[L+y-1],ee=L+y<r?t[L+y]:-1,V=G(X,B,K)+(ee>=0?G(W,ee,K):0)-(ee>=0?G(X,ee,K):0),ae=0;v>0&&(ae=T*(g(B,L)-g(B,w)),y>1&&(ae+=T*(g(_,L+1)-g(_,w+1))),y>2&&(ae+=T*(g(R,L+2)-g(R,w+2))));let ne=N+V+A+ae;ne>M&&(M=ne,I=L)}I>=0&&(I<w?t.copyWithin(I+y,I,w):t.copyWithin(w,w+y,I+y),t[I]=B,y>1&&(t[I+1]=_),y>2&&(t[I+2]=R),z=!0);continue}if(J&&a>1){let K=Y,se=w>0?t[w-1]:-1,E=w+y<r?t[w+y]:-1,N=b*((se>=0&&E>=0?h(se,E,K):0)-(se>=0?h(se,B,K):0)-(E>=0?h(W,E,K):0)),I=!1,M=0;for(let A=w-1;A>=P;A-=1){if(v>0){let me=t[A];M+=T*(g(me,A+y)-g(me,A))}if(y===1&&A===w-1)continue;let L=A>0?t[A-1]:-1,X=t[A],ee=b*((L>=0?h(L,B,K):0)+h(W,X,K)-(L>=0?h(L,X,K):0)),V=0;v>0&&(V=T*(g(B,A)-g(B,w)),y>1&&(V+=T*(g(_,A+1)-g(_,w+1))),y>2&&(V+=T*(g(R,A+2)-g(R,w+2))));let ae=N+ee+M+V;if(ae+le(A,w+y-1)<=Me)continue;let ne=In(e,t,A,w+y-1);t.copyWithin(A+y,A,w),t[A]=B,y>1&&(t[A+1]=_),y>2&&(t[A+2]=R);let ce=In(e,t,A,w+y-1);if(ae-(ce-ne)>Me){z=!0,I=!0,Z();break}t.copyWithin(A,A+y,w+y),t[w]=B,y>1&&(t[w+1]=_),y>2&&(t[w+2]=R)}if(I)continue;M=0;for(let A=w+1;A<=$;A+=1){if(v>0){let me=t[A+y-1];M+=T*(g(me,A-1)-g(me,A+y-1))}let L=t[A+y-1],X=A+y<r?t[A+y]:-1,ee=b*(h(L,B,K)+(X>=0?h(W,X,K):0)-(X>=0?h(L,X,K):0)),V=0;v>0&&(V=T*(g(B,A)-g(B,w)),y>1&&(V+=T*(g(_,A+1)-g(_,w+1))),y>2&&(V+=T*(g(R,A+2)-g(R,w+2))));let ae=N+ee+M+V;if(ae+le(w,A+y-1)<=Me)continue;let ne=In(e,t,w,A+y-1);t.copyWithin(w,w+y,A+y),t[A]=B,y>1&&(t[A+1]=_),y>2&&(t[A+2]=R);let ce=In(e,t,w,A+y-1);if(ae-(ce-ne)>Me){z=!0,Z();break}t.copyWithin(w+y,w,A),t[w]=B,y>1&&(t[w+1]=_),y>2&&(t[w+2]=R)}continue}for(let K=P;K<=$;K+=1){if(K===w||y===1&&K===w-1)continue;let se=K<w?K:w,E=K<w?w+y-1:K+y-1,N=Ye(e,t,se,E);if(K<w?t.copyWithin(K+y,K,w):t.copyWithin(w,w+y,K+y),t[K]=B,y>1&&(t[K+1]=_),y>2&&(t[K+2]=R),Ye(e,t,se,E)>N+Me){z=!0,Q&&Z();break}K<w?t.copyWithin(K,K+y,w+y):t.copyWithin(w+y,w,K),t[w]=B,y>1&&(t[w+1]=_),y>2&&(t[w+2]=R)}}if(p){let y=2*a+1;for(let w=0;w<r-2;w+=1){if(u(w))continue;let P=Math.min(r-1,w+o);for(let $=w+2;$<=P;$+=1){if(u($))continue;let B=$-w<=y,_=B?Ye(e,t,w,$):Ye(e,t,w,w)+Ye(e,t,$,$),R=t[w];t[w]=t[$],t[$]=R,(B?Ye(e,t,w,$):Ye(e,t,w,w)+Ye(e,t,$,$))>_+Me?z=!0:(t[$]=t[w],t[w]=R)}}}if(!z)break}return t}function Sa(e,{startUri:t=null,arc:n="smooth",harmonicStyle:r="classic",artistWindow:o=1,moodDirection:i="off",constraints:a=null,starts:s=null}={}){if(!Array.isArray(e)||e.length===0)return[];if(e.length===1)return e.slice();let c=e.length,l=mf(e,{startUri:a?.startUri??t,endUri:a?.endUri??null,fixed:a?.fixed??null}),u=ka(e,{arc:n,harmonicStyle:r,artistWindow:o,moodDirection:i}),p=[-1];if(l[0]<0){let h=new Uint8Array(c);for(let b=0;b<c;b+=1)l[b]>=0&&(h[l[b]]=1);let g=[];for(let b=0;b<c;b+=1)h[b]||g.push(b);let v=Number.isFinite(s)&&s>=1?Math.floor(s):gf(c);p=yf(u,g,v)}let d=null,f=-1/0;for(let h of p){let g=wf(u,bf(u,l,h),l),v=pf(u,g);(d===null||v>f+Me)&&(d=g,f=v)}return Array.from(d,h=>e[h])}function hr(e,t,n,r,o){let i=new Int32Array(t).fill(-1),a=new Uint8Array(e),s=(c,l)=>{i[l]=c,a[c]=1};n>=0&&t>0&&s(n,0),r>=0&&!a[r]&&t>1&&s(r,t-1);for(let{track:c,index:l}of o){if(a[c])continue;if(t<=2){for(let f=0;f<t;f+=1)if(i[f]<0){s(c,f);break}continue}let u=1+Math.round(l/Math.max(1,e-1)*Math.max(0,t-3)),p=Math.max(1,Math.min(t-2,u)),d=!1;for(let f=0;f<=t-2;f+=1){let h=p-f,g=p+f;if(h>=1&&i[h]<0){s(c,h),d=!0;break}if(g<=t-2&&i[g]<0){s(c,g),d=!0;break}}if(!d)for(let f=0;f<t;f+=1){let h=p-f,g=p+f;if(h>=0&&i[h]<0){s(c,h);break}if(g<t&&i[g]<0){s(c,g);break}}}return i}function vf(e,{targetMinutes:t=null,arc:n="smooth",harmonicStyle:r="classic",artistWindow:o=1,moodDirection:i="off",constraints:a=null,starts:s=null}={}){if(!Array.isArray(e)||e.length===0)return{order:[],excluded:[],overBudgetFloor:!1};let c={arc:n,harmonicStyle:r,artistWindow:o,moodDirection:i,constraints:a,starts:s};if(!Number.isFinite(t)||t<=0)return{order:Sa(e,c),excluded:[],overBudgetFloor:!1};let l=e.length,u=t*6e4,p=new Float64Array(l),d=0;for(let E=0;E<l;E+=1){let N=ff(e[E]);p[E]=N,d+=N}let f=E=>E?e.findIndex(N=>N?.uri===E):-1,h=f(a?.startUri??null),g=f(a?.endUri??null),v=g>=0&&g!==h?g:-1,b=new Set;h>=0&&b.add(h),v>=0&&b.add(v);let T=[];for(let E of Array.isArray(a?.fixed)?a.fixed:[]){let N=f(E?.uri),I=Number(E?.index);N<0||!Number.isFinite(I)||b.has(N)||(b.add(N),T.push({track:N,index:Math.max(0,Math.min(l-1,Math.round(I)))}))}T.sort((E,N)=>E.index-N.index||E.track-N.track);let x=b.size,S=0;for(let E of b)S+=p[E];if(x>0&&S>u){let E=hr(l,x,h,v,T),N=Array.from(E,M=>e[M]),I=e.filter((M,A)=>!b.has(A));return{order:N,excluded:I,overBudgetFloor:!0}}if(d<=u)return{order:Sa(e,c),excluded:[],overBudgetFloor:!1};let C=Array.from(p).sort((E,N)=>E-N),O=C[Math.floor(C.length/2)],F=Math.min(l,Math.max(2,x)),G=Math.max(F,Math.min(l,Math.round(u/O))),Q=E=>.5*(Math.abs(E-u)/Math.max(6e4,u)),Z=E=>{let N=0;for(let I=0;I<E.length;I+=1)N+=p[E[I]];return N},le=E=>{let N=Array.from(E,A=>e[A]),I=Ky(N,{arc:n,harmonicStyle:r,artistWindow:o,moodDirection:i}),M=Z(E);return{subScore:I,durMs:M,combined:I-Q(M)}},q=hr(l,G,h,v,T),z=ka(e,{arc:n,harmonicStyle:r,artistWindow:o,moodDirection:i,targetLength:G}),D=[-1];if(q[0]<0){let E=[];for(let I=0;I<l;I+=1)b.has(I)||E.push(I);let N=Number.isFinite(s)&&s>=1?Math.floor(s):Math.min(6,gf(l));D=yf(z,E,N)}let y=[],w={subScore:-1/0,durMs:0,combined:-1/0};for(let E of D){let N=Array.from(bf(z,q,E)),I=le(N);(y.length===0||I.combined>w.combined+Me)&&(y=N,w=I)}for(let E=0;E<Ly;E+=1){let N=!1,I=y.length,M=hr(l,I,h,v,T),A=new Uint8Array(l);for(let L=0;L<I;L+=1)A[y[L]]=1;for(let L=0;L<I;L+=1){if(M[L]>=0)continue;let X=y[L],ee=-1,V=w;for(let ae=0;ae<l;ae+=1){if(A[ae])continue;y[L]=ae;let ne=le(y);ne.combined>V.combined+Me&&(ee=ae,V=ne)}ee>=0?(A[X]=0,A[ee]=1,y[L]=ee,w=V,N=!0):y[L]=X}for(let L=0;L<l;L+=1){let X=w.durMs-u,ee=Math.abs(X)<=My,V=y.length,ae=new Uint8Array(l);for(let ne=0;ne<V;ne+=1)ae[y[ne]]=1;if(X<0&&V<l){let ne=V+1,ce=hr(l,ne,h,v,T),me=y.filter(U=>!b.has(U)),ue=null,Te=w,Xe=Math.abs(X);for(let U=0;U<l;U+=1){if(ae[U])continue;let j=w.durMs+p[U],he=Math.abs(j-u);if(ee&&he>=Xe)continue;let we=me.length,Fe=me.slice();Fe.splice(we,0,U);let Be=new Array(ne),ve=0;for(let Ce=0;Ce<ne;Ce+=1)Be[Ce]=ce[Ce]>=0?ce[Ce]:Fe[ve++];let Pe=le(Be);(Pe.combined>Te.combined+Me||!ee&&he<Xe-1e3&&Pe.combined>=Te.combined-.05)&&(ue=Be,Te=Pe,Xe=he)}if(ue){y=ue,w=Te,N=!0;continue}break}if(X>0&&V>F){let ne=V-1,ce=hr(l,ne,h,v,T),me=y.filter(U=>!b.has(U)),ue=null,Te=w,Xe=Math.abs(X);for(let U=0;U<me.length;U+=1){let j=me[U],he=w.durMs-p[j],we=Math.abs(he-u);if(ee&&we>=Xe)continue;let Fe=me.slice(0,U).concat(me.slice(U+1)),Be=new Array(ne),ve=0;for(let Ce=0;Ce<ne;Ce+=1)Be[Ce]=ce[Ce]>=0?ce[Ce]:Fe[ve++];let Pe=le(Be);(Pe.combined>Te.combined+Me||!ee&&we<Xe-1e3&&Pe.combined>=Te.combined-.05)&&(ue=Be,Te=Pe,Xe=we)}if(ue){y=ue,w=Te,N=!0;continue}break}break}if(!N)break}let P=y.length,$=hr(l,P,h,v,T),B=y.map(E=>e[E]),_=new Map;for(let E=0;E<P;E+=1)_.set(y[E],E);let R=new Int32Array(P).fill(-1);for(let E=0;E<P;E+=1)$[E]>=0&&(R[E]=_.get($[E]));let W=ka(B,{arc:n,harmonicStyle:r,artistWindow:o,moodDirection:i}),Y=new Int32Array(P);for(let E=0;E<P;E+=1)Y[E]=E;let oe=wf(W,Y,R),J=Array.from(oe,E=>B[E]),K=new Set(y),se=e.filter((E,N)=>!K.has(N));return{order:J,excluded:se,overBudgetFloor:!1}}function xf(e){if(!Array.isArray(e)||e.length<2)return{totalScore:0,averageScore:0,seams:[],roughIndices:[],outlierIndices:[]};let t=[],n=[],r=0;for(let i=1;i<e.length;i+=1){let a=Kt(e[i-1],e[i]);r+=a.score,t.push({index:i,fromIndex:i-1,toIndex:i,from:e[i-1],to:e[i],...a}),a.level==="clash"&&n.push(i)}let o=[];for(let i=0;i<e.length;i+=1){let a=i>0?t[i-1]:null,s=i<e.length-1?t[i]:null,c=[a,s].filter(Boolean);c.length>0&&c.every(l=>l.level==="clash")&&o.push(i)}return{totalScore:r,averageScore:r/t.length,seams:t,roughIndices:n,outlierIndices:o}}var Aa=250,Vy="reorder-history:",Gy=10,Yy=3;function Ns(e){return`${Vy}${e}`}function gr(e){if(e?.aborted)throw e.reason??new DOMException("Aborted","AbortError")}function Xy(e,t){return new Promise((n,r)=>{if(t?.aborted){r(t.reason??new DOMException("Aborted","AbortError"));return}let o=()=>{clearTimeout(i),r(t?.reason??new DOMException("Aborted","AbortError"))},i=setTimeout(()=>{t?.removeEventListener?.("abort",o),n()},e);t?.addEventListener?.("abort",o,{once:!0})})}function _f(e){let t=Fl(e);if(!t)throw new Error("Invalid playlist URI");return t}function Qy(e){let t=e.length;if(t===0)return[];let n=[],r=new Int32Array(t).fill(-1);for(let a=0;a<t;a+=1){let s=e[a],c=0,l=n.length;for(;c<l;){let u=c+l>>1;e[n[u]]<s?c=u+1:l=u}c>0&&(r[a]=n[c-1]),n[c]=a}let o=[],i=n[n.length-1];for(;i!==-1;)o.push(i),i=r[i];return o.reverse(),o}function Ea(e,t){if(!Array.isArray(e)||!Array.isArray(t))throw new Error("currentUids and targetUids must be arrays");if(e.length!==t.length)throw new Error("currentUids and targetUids must have the same length");let n=e.length;if(n<=1)return[];let r=new Map;for(let u=0;u<n;u+=1){let p=t[u];if(r.has(p))throw new Error("targetUids must contain unique UIDs");r.set(p,u)}let o=new Array(n),i=new Set;for(let u=0;u<n;u+=1){let p=e[u],d=r.get(p);if(d===void 0||i.has(p))throw new Error("currentUids and targetUids must contain the same unique UIDs");i.add(p),o[u]=d}let a=Qy(o);if(a.length===n)return[];let s=new Set;for(let u of a)s.add(e[u]);let c=e.slice(),l=[];for(let u=0;u<n;u+=1){let p=t[u];if(s.has(p))continue;let d=c.indexOf(p),f=1;for(;u+f<n&&d+f<n&&c[d+f]===t[u+f]&&!s.has(t[u+f]);)f+=1;let h=c.slice(d,d+f);c.splice(d,f);let g=u===0?0:c.indexOf(t[u-1])+1;if(c.splice(g,0,...h),g!==d){let v=g<=d?g:g+f;l.push({uids:h,range_start:d,range_length:f,insert_before:v})}for(let v of h)s.add(v);u+=f-1}return l}function kf(e,t){let n=Array.isArray(e)?e:[],r=Array.isArray(t)?t:[],o=new Map;for(let c of n){let l=String(c?.uri??"");(c?.kind==="track"||c?.kind==null&&l.startsWith("spotify:track:"))&&c?.uid&&!o.has(l)&&o.set(l,String(c.uid))}let i=new Set,a=[];for(let c of r){let l=o.get(c);l&&!i.has(l)&&(i.add(l),a.push(l))}let s=[];for(let c of n){let l=String(c?.uid??"");l&&!i.has(l)&&(i.add(l),s.push(l))}return{targetUids:[...a,...s],sequencedCount:a.length,trailingUnsequencedCount:s.length}}function Ps({isPlaylist:e,snapshot:t,setLength:n="all",excludeOutliers:r=!1,moveCount:o=0,idbAvailable:i=!0}){return e?t?t.canEdit?t.renderedOnly||t.loadedCount!==t.totalLength?{ok:!1,reason:"Full playlist contents could not be loaded"}:!Array.isArray(t.items)||t.items.some(a=>!a?.uid)?{ok:!1,reason:"Playlist items are missing unique IDs"}:t.hasDuplicateTrackUris?{ok:!1,reason:"Playlist contains duplicate tracks"}:n!=="all"?{ok:!1,reason:"Set length must be All to reorder in place"}:r?{ok:!1,reason:"Disable Exclude outliers to reorder in place"}:o>Aa?{ok:!1,reason:`Requires ${o} moves (max ${Aa}); use Save as new playlist`}:i?{ok:!0,reason:null}:{ok:!1,reason:"Local undo storage (IndexedDB) is unavailable"}:{ok:!1,reason:"You do not have permission to edit this playlist"}:{ok:!1,reason:"Playlist snapshot unavailable"}:{ok:!1,reason:"Only available on a single playlist view"}}async function Nn(e){if(!e)return null;let t=await re.getMeta(Ns(e));return(Array.isArray(t?.entries)?t.entries:[]).find(r=>r?.status==="applied"||r?.status==="interrupted")??null}async function Ca(e,t,n){let r=Ns(e),o=await re.getMeta(r),a=(Array.isArray(o?.entries)?o.entries:[]).map(s=>s?.id===t?{...s,...n}:s);return re.setMeta(r,{entries:a})}async function Zy(e,t,n){let r=globalThis.Spicetify,o=r?.Platform?.PlaylistAPI,i=`spotify:playlist:${e}`;if(n&&typeof o?.move=="function")return await o.move(i,n.uids.map(u=>({uid:u})),n.location),{snapshot_id:t.snapshot_id??null};let a=r?.CosmosAsync;if(typeof a?.put!="function")throw new Error("Spicetify.CosmosAsync.put is unavailable");let s={range_start:t.range_start,insert_before:t.insert_before,range_length:t.range_length};t.snapshot_id!=null&&(s.snapshot_id=t.snapshot_id);let c=encodeURIComponent(e),l;try{l=await a.put(`https://api.spotify.com/v1/playlists/${c}/items`,s)}catch(u){if(u?.status===404)l=await a.put(`https://api.spotify.com/v1/playlists/${c}/tracks`,s);else throw u}try{await o?.resync?.(i)}catch{}return l}async function Sf(e,t,n,{moveTransport:r,onProgress:o,signal:i,initialUids:a}={}){let s=typeof r=="function"?r:null,c=n??null,l=Array.isArray(a)?a.slice():null,u=0;for(let p=0;p<t.length;p+=1){gr(i),o?.({done:p,total:t.length});let d=t[p],f=l?{uids:d.uids,location:d.insert_before<=0?{before:"start"}:d.insert_before>=l.length?{after:"end"}:{before:{uid:l[d.insert_before]}}}:null,h=0;for(;;){gr(i);try{let g={range_start:d.range_start,insert_before:d.insert_before,range_length:d.range_length,snapshot_id:c},v=s?await s(e,g):await Zy(e,g,f);v?.snapshot_id!=null&&(c=v.snapshot_id);break}catch(g){if(g?.status===429&&h<Yy){h+=1;let v=g?.headers?.["retry-after"]??g?.headers?.["Retry-After"]??g?.retryAfter,b=Number(v)*1e3||2e3;await Xy(b,i);continue}throw g}}if(l){let g=l.slice(d.range_start,d.range_start+d.range_length),v=[...l.slice(0,d.range_start),...l.slice(d.range_start+d.range_length)],b=d.insert_before>d.range_start?d.insert_before-d.range_length:d.insert_before;v.splice(b,0,...g),l=v}u+=1}return o?.({done:t.length,total:t.length}),{movesExecuted:u,finalSnapshotId:c}}async function Af(e,t,{moveTransport:n,onProgress:r,signal:o,loadSnapshotFn:i=hn}={}){gr(o);let a=_f(e),s=await i(e,{signal:o});gr(o);let c=await re.isAvailable(),l=Ps({isPlaylist:!0,snapshot:s,idbAvailable:c});if(!l.ok)throw new Error(l.reason||"Playlist is not eligible for in-place reorder");let u=s.items.map(C=>C.uid),p=new Set(u);if(p.size!==u.length)throw new Error("Playlist contains duplicate item UIDs");let d=new Set,f=[];for(let C of t??[])p.has(C)&&!d.has(C)&&(d.add(C),f.push(C));for(let C of u)d.has(C)||(d.add(C),f.push(C));let h=Ea(u,f);if(h.length>Aa)throw new Error(`Requires ${h.length} moves (max ${Aa}); use Save as new playlist`);if(h.length===0)return{status:"applied",entryId:null,movesExecuted:0,totalMoves:0,finalSnapshotId:s.snapshotId??null};let g={id:`${Date.now()}-${Math.random().toString(36).slice(2,8)}`,status:"in-progress",originalItems:s.items.map(({uid:C,uri:O})=>({uid:C,uri:O})),initialSnapshotId:s.snapshotId??null,finalSnapshotId:null,at:Date.now()},v=Ns(e),b=await re.getMeta(v),T=Array.isArray(b?.entries)?b.entries:[],x=[g,...T].slice(0,Gy);if(!await re.setMeta(v,{entries:x}))throw new Error("Failed to persist reorder undo journal");try{let{movesExecuted:C,finalSnapshotId:O}=await Sf(a,h,s.snapshotId??null,{moveTransport:n,onProgress:r,signal:o,initialUids:u});return await Ca(e,g.id,{status:"applied",finalSnapshotId:O}),Vt(),{status:"applied",entryId:g.id,movesExecuted:C,totalMoves:h.length,finalSnapshotId:O}}catch(C){try{await Ca(e,g.id,{status:"interrupted"})}catch{}throw Vt(),C}}async function Cf(e,{moveTransport:t,onProgress:n,signal:r,loadSnapshotFn:o=hn}={}){gr(r);let i=_f(e),a=await Nn(e);if(!a)return{status:"none"};let s=await o(e,{signal:r});if(gr(r),!s)throw new Error("Playlist snapshot unavailable");if(!s.canEdit)throw new Error("You do not have permission to edit this playlist");if(s.renderedOnly||s.loadedCount!==s.totalLength)throw new Error("Full playlist contents could not be loaded");let c=s.items.map(h=>h.uid),l=a.originalItems.map(h=>h.uid),u=new Set(c),p=new Set(l);if(!(c.length===l.length&&u.size===p.size&&l.every(h=>u.has(h))))return{status:"conflict",originalUris:a.originalItems.map(h=>h.uri)};let f=Ea(c,l);try{let{movesExecuted:h,finalSnapshotId:g}=await Sf(i,f,s.snapshotId??null,{moveTransport:t,onProgress:n,signal:r,initialUids:c});return await Ca(e,a.id,{status:"undone",finalSnapshotId:g}),Vt(),{status:"undone",movesExecuted:h,totalMoves:f.length,finalSnapshotId:g}}catch(h){try{await Ca(e,a.id,{status:"interrupted"})}catch{}throw Vt(),h}}var yr=[{id:"smooth",label:"Smooth",icon:vn("M1 6 Q5 4 9 6 T17 6")},{id:"warmup-peak",label:"Warm-up \u2192 Peak",icon:vn("M1 10 C6 10 10 4 17 2")},{id:"peak-cooldown",label:"Peak \u2192 Cooldown",icon:vn("M1 2 C8 2 12 8 17 10")},{id:"wave",label:"Wave",icon:vn("M1 7.5 L6 3 L10 8.5 L14 2 L17 6")},{id:"staircase",label:"Staircase",icon:vn("M1 10 H5 V7.5 H9 V5 H13 V2.5 H17")},{id:"tempo-ramp",label:"Tempo ramp",icon:vn("M1 10 L17 2")}],Ta=[{id:"classic",label:"Classic"},{id:"dynamic",label:"Dynamic"},{id:"tempo-first",label:"Tempo-first"}],Tf=[{id:"all",value:null,label:"All"},{id:"30",value:30,label:"30m"},{id:"60",value:60,label:"60m"},{id:"90",value:90,label:"90m"}],Mf=[{id:"0",value:0,label:"Off"},{id:"1",value:1,label:"No repeats"},{id:"4",value:4,label:"Spread"}],Ma=[{id:"off",label:"Off"},{id:"dark-to-bright",label:"Dark \u2192 Bright"},{id:"bright-to-dark",label:"Bright \u2192 Dark"}];function Jy(e){return Ta.some(t=>t.id===e)?e:"classic"}function Ef(e){if(e==null||e==="all"||e==="")return null;let t=Number(e);return Number.isFinite(t)&&t>0?t:null}function eb(e){let t=Number(e);return t===0||t===1||t===4?t:1}function tb(e){return Ma.some(t=>t.id===e)?e:"off"}function Lf(e){return!Array.isArray(e)||e.length===0?"":`~${Math.max(1,Math.round(oo(e)/6e4))}m`}function If(e){if(!Array.isArray(e)||e.length===0)return"";let t=1/0,n=-1/0;for(let i of e){let a=Number(i?.tempo);!Number.isFinite(a)||a<=0||(a<t&&(t=a),a>n&&(n=a))}if(!Number.isFinite(t)||!Number.isFinite(n))return"";let r=Math.round(t),o=Math.round(n);return r===o?`${r} BPM`:`${r}\u2013${o} BPM`}function Df(e){let t=[];return e.harmonicStyle==="dynamic"?t.push("Dynamic"):e.harmonicStyle==="tempo-first"&&t.push("Tempo-first"),e.targetMinutes!=null&&t.push(`${e.targetMinutes}m`),e.artistWindow===0?t.push("Artist off"):e.artistWindow===4&&t.push("Spread"),e.moodAvailable&&e.moodDirection==="dark-to-bright"?t.push("Dark \u2192 Bright"):e.moodAvailable&&e.moodDirection==="bright-to-dark"&&t.push("Bright \u2192 Dark"),t.join(" \xB7 ")}function Rf(e,t){let n=new Set((t||[]).map(r=>r.uri));return(e||[]).filter(r=>r?.uri&&!n.has(r.uri))}function Nf(e,{startUri:t=null,arc:n="smooth",harmonicStyle:r="classic",targetMinutes:o=null,artistWindow:i=1,moodDirection:a="off"}={}){let s=Array.isArray(e)?e.slice():[],c=yr.some(_=>_.id===n)?n:"smooth",l=Jy(r),u=Ef(o),p=eb(i),d=tb(a),f=!1,h=new Set,g=t&&s.some(_=>_.uri===t)?t:null,v=null,b=new Set,T=!1,x=[],S=0,C=!1,O,F=s.filter(_=>typeof _?.valence=="number"&&Number.isFinite(_.valence)).length,G=s.length>0?F/s.length:0,Q=s.length>0&&G>=.5,Z=()=>f?s.filter(_=>!h.has(_.uri)):s,le=_=>_===g||_===v||b.has(_),q=()=>({startUri:g,endUri:v,fixed:x.map((_,R)=>({uri:_.uri,index:R})).filter(_=>b.has(_.uri))}),z=()=>{let _={arc:c,harmonicStyle:l,artistWindow:p,moodDirection:Q?d:"off",constraints:q()};if(u!=null){let R=vf(Z(),{..._,targetMinutes:u});x=R.order,S=R.excluded.length,C=!!R.overBudgetFloor}else x=Sa(Z(),_),S=0,C=!1;T=!1},D=_=>{let R=hf(Z(),q()),W=0;x=R.map(Y=>Y??_[W++]).filter(Boolean)},y=_=>{let R=_.outlierIndices.length>0?_.outlierIndices:_.roughIndices,W=[];for(let Y of R){let oe=x[Y]?.uri;if(!(!oe||le(oe))){if(s.length-W.length<=2)break;W.push(oe)}}return W},w=()=>{let _=xf(x),R=f?[]:y(_);return O={ordered:x,analysis:_,arc:c,harmonicStyle:l,targetMinutes:u,artistWindow:p,moodDirection:d,moodAvailable:Q,valenceCoverage:G,subsetExcludedCount:S,overBudgetFloor:C,estimatedDurationMs:oo(x),excludeOutliers:f,excludedCount:f?h.size:0,excludableUris:R,excludableCount:R.length,manual:T,startUri:g,endUri:v,lockedUris:new Set(b)},O},P=()=>{let _=[];return x.forEach((R,W)=>{le(R.uri)||_.push(W)}),_},$=(_,R)=>{if(le(_))return O;let W=P(),Y=W.indexOf(x.findIndex(se=>se.uri===_));if(Y<0)return O;let oe=Math.max(0,Math.min(W.length-1,R(Y,W)));if(oe===Y)return O;let J=W.map(se=>x[se]),[K]=J.splice(Y,1);return J.splice(oe,0,K),D(J),T=!0,w()},B=(_,R)=>!_||!x.some(Y=>Y.uri===_)?O:(R==="start"?g:v)===_?(R==="start"?g=null:v=null,w()):(R==="start"?(v===_&&(v=null),g=_):(g===_&&(g=null),v=_),b.delete(_),T?D(x.filter(Y=>!le(Y.uri))):z(),w());return z(),w(),{getState(){return O},setArc(_){return yr.some(R=>R.id===_)?(c=_,T||z(),w()):O},setHarmonicStyle(_){return Ta.some(R=>R.id===_)?(l=_,T||z(),w()):O},setTargetMinutes(_){return u=Ef(_),T||z(),w()},setArtistWindow(_){let R=Number(_);return R!==0&&R!==1&&R!==4?O:(p=R,T||z(),w())},setMoodDirection(_){return Ma.some(R=>R.id===_)?(d=_,T||z(),w()):O},reorder(){return z(),w()},move(_,R){return $(_,(W,Y)=>{let oe=0;for(let J=1;J<Y.length;J+=1)Math.abs(Y[J]-R)<Math.abs(Y[oe]-R)&&(oe=J);return oe})},moveBy(_,R){return $(_,W=>W+R)},moveTarget(_,R){if(le(_))return-1;let W=P(),Y=W.indexOf(x.findIndex(J=>J.uri===_)),oe=Y+R;return Y>=0&&oe>=0&&oe<W.length?W[oe]:-1},toggleLock(_){return _===g||_===v||!x.some(R=>R.uri===_)?O:(b.has(_)?b.delete(_):b.add(_),w())},setStart(_){return B(_,"start")},setEnd(_){return B(_,"end")},toggleExcludeOutliers(){if(f){let _=s.filter(W=>h.has(W.uri)),R=x.filter(W=>!le(W.uri));return f=!1,h=new Set,T?D([...R,..._]):z(),w()}return O.excludableUris.length===0?O:(f=!0,h=new Set(O.excludableUris),T?D(x.filter(_=>!le(_.uri)&&!h.has(_.uri))):z(),w())}}}function Pf(e,t,n){let r=e.length;for(let o=0;o<e.length;o+=1)if(n<e[o].top+e[o].height/2){r=o;break}return Math.max(0,Math.min(e.length-1,r>t?r-1:r))}function Of(e,t,n,{onDrop:r,scrollHost:o}){let i=null,a=-1,s=0,c=0,l=d=>{a!==d&&(a>=0&&n[a]&&n[a].classList.remove("crate-plan__row--drop-before","crate-plan__row--drop-after"),a=-1,!(d===null||d===t||!n[d])&&(n[d].classList.add(d<t?"crate-plan__row--drop-before":"crate-plan__row--drop-after"),a=d))},u=()=>{s&&typeof cancelAnimationFrame=="function"&&cancelAnimationFrame(s),s=0,e.classList.remove("crate-plan__row--dragging"),l(null),i=null},p=d=>{if(!i||!i.active)return;let f=(o?.scrollTop??0)-i.startScrollTop;i.target=Pf(i.rects,t,d+f),l(i.target)};e.addEventListener("pointerdown",d=>{if(!(d.button>0||d.target?.closest?.("button"))){i={y:d.clientY,active:!1,target:t,rects:null,startScrollTop:0};try{e.setPointerCapture?.(d.pointerId)}catch{}}}),e.addEventListener("pointermove",d=>{if(i){if(!i.active){if(Math.abs(d.clientY-i.y)<4)return;i.active=!0,i.startScrollTop=o?.scrollTop??0,i.rects=n.map(f=>f.getBoundingClientRect()),e.classList.add("crate-plan__row--dragging")}d.preventDefault?.(),c=d.clientY,typeof requestAnimationFrame=="function"?s||(s=requestAnimationFrame(()=>{s=0,p(c)})):p(c)}}),e.addEventListener("pointerup",()=>{if(!i)return;s&&typeof cancelAnimationFrame=="function"&&(cancelAnimationFrame(s),s=0,p(c));let{active:d,target:f}=i;u(),d&&r(f)}),e.addEventListener("pointercancel",u)}var nb=/[\u0000-\u001f\u007f]+/g;function wr(e){return String(e??"").replace(nb," ").trim()}function Os(e,t){if(!t||typeof t.get!="function")return"";let n=String(e?.uri||""),r=e?.id||n.split(":")[2]||"";return wr(t.get(r)||t.get(n)||"")}function rb(e){let t=String(e??"").replace(/\\/g,"/").replace(/^\/+/,"");return t?`file://localhost/${t.split("/").map((r,o)=>o===0&&/^[A-Za-z]:$/.test(r)?r:encodeURIComponent(r)).join("/")}`:""}function $f(e,t){return(e??[]).filter(n=>Os(n,t)).length}function $s(e){let t=pe(e?.camelot)??ge(e?.key,e?.mode)??"",n="";if(typeof e?.name=="string"&&e.name&&e.name!=="XX")n=e.name;else if(t){let l=At(t);n=l?Re(l.key,l.mode):""}let r=typeof e?.tempo=="number"&&Number.isFinite(e.tempo)&&e.tempo>0?e.tempo:null,o=typeof e?.energy=="number"&&Number.isFinite(e.energy)?Math.round(e.energy):null,i=typeof e?.duration_ms=="number"&&Number.isFinite(e.duration_ms)&&e.duration_ms>0?Math.round(e.duration_ms/1e3):typeof e?.duration=="number"&&Number.isFinite(e.duration)&&e.duration>0?Math.round(e.duration):-1,a=wr(e?.title||e?.id||""),s=wr(e?.artist||""),c=wr(e?.uri||e?.location||e?.id||"");return{title:a,artist:s,writtenKey:n,camelot:t,bpm:r,energy:o,durationSec:i,uri:c}}function Ff(e,{title:t,locations:n}={}){let r=["#EXTM3U"],o=wr(t);o&&r.push(`#PLAYLIST:${o}`);for(let i of e??[]){let a=$s(i),s=[];a.camelot&&s.push(a.camelot),a.bpm!==null&&s.push(`${Math.round(a.bpm)} BPM`),s.length>0&&r.push(`# ${s.join(" \xB7 ")}`);let c=a.artist?`${a.artist} - ${a.title}`:a.title;r.push(`#EXTINF:${a.durationSec},${c}`),r.push(Os(i,n)||a.uri)}return r.join(`
`)}var ob=/^[=+\-@]/;function ab(e){let t=String(e??"");return typeof e!="number"&&ob.test(t)&&(t=`'${t}`),/[",\r\n]/.test(t)?`"${t.replace(/"/g,'""')}"`:t}function Bf(e){let t=["Position,Title,Artist,Key,Camelot,BPM,Energy,URI"];return(e??[]).forEach((n,r)=>{let o=$s(n),i=[r+1,o.title,o.artist,o.writtenKey,o.camelot,o.bpm!==null?Math.round(o.bpm*10)/10:"",o.energy!==null?o.energy:"",o.uri];t.push(i.map(ab).join(","))}),`\uFEFF${t.join(`
`)}`}function br(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;")}function ib(e,t){return e?e.replace(/♯/g,"#").replace(/♭/g,"b"):t||""}function Uf(e,{playlistName:t="Diaton Set",locations:n}={}){let r=Array.isArray(e)?e:[],o=br(wr(t)||"Diaton Set"),i=[],a=[];return r.forEach((s,c)=>{let l=c+1,u=$s(s),p=ib(u.writtenKey,u.camelot),d=[`TrackID="${l}"`,`Name="${br(u.title)}"`,`Artist="${br(u.artist)}"`,`AverageBpm="${u.bpm!==null?u.bpm.toFixed(2):"0.00"}"`,`Tonality="${br(p)}"`];u.durationSec>0&&d.push(`TotalTime="${u.durationSec}"`),u.camelot&&d.push(`Comments="${br(u.camelot)}"`);let f=rb(Os(s,n));f&&d.push(`Location="${br(f)}"`),i.push(`    <TRACK ${d.join(" ")}/>`),a.push(`        <TRACK Key="${l}"/>`)}),['<?xml version="1.0" encoding="UTF-8"?>','<DJ_PLAYLISTS Version="1.0.0">',`  <PRODUCT Name="Diaton" Version="${ot}" Company="Diaton"/>`,`  <COLLECTION Entries="${r.length}">`,...i,"  </COLLECTION>","  <PLAYLISTS>",'    <NODE Type="0" Name="ROOT" Count="1">',`      <NODE Name="${o}" Type="1" KeyType="0" Entries="${r.length}">`,...a,"      </NODE>","    </NODE>","  </PLAYLISTS>","</DJ_PLAYLISTS>"].join(`
`)}function Ae(e,t=!1){typeof Spicetify<"u"&&Spicetify?.showNotification&&Spicetify.showNotification(e,t)}function La(e){let t=m("button","crate-btn crate-btn--ghost crate-btn--icon");return t.type="button",t.dataset.crateFocus=`preview:${e}`,t.innerHTML=pu,t.title="Preview",t.setAttribute("aria-label","Preview"),t.addEventListener("click",n=>{n.stopPropagation(),Us(e)}),t}function Us(e){try{if(Spicetify?.Player?.playUri)return Spicetify.Player.playUri(e),!0;if(Spicetify?.Platform?.PlayerAPI?.play)return Spicetify.Platform.PlayerAPI.play({uri:e}),!0}catch(t){Ae(`Could not preview: ${t.message}`,!0)}return!1}async function Ia(e){let t=(Array.isArray(e)?e:[e]).filter(Boolean);if(t.length===0)return!1;let n=t.map(r=>({uri:r}));try{return typeof Spicetify?.Platform?.PlayerAPI?.addToQueue=="function"?(await Spicetify.Platform.PlayerAPI.addToQueue(n),!0):typeof Spicetify?.addToQueue=="function"?(await Spicetify.addToQueue(n),!0):(Ae("Queue API is not available in this Spotify client",!0),!1)}catch(r){return Ae(`Could not queue tracks: ${r.message}`,!0),!1}}async function Da(e){let t=(Array.isArray(e)?e:[e]).filter(Boolean);if(t.length===0)return!1;try{return typeof Spicetify?.removeFromQueue=="function"?(await Spicetify.removeFromQueue(t.map(n=>({uri:n}))),!0):(Ae("This Spotify client cannot remove tracks from the queue; it is still queued",!0),!1)}catch(n){return Ae(`Could not remove from the queue: ${n.message}`,!0),!1}}async function ao(e,t){let n=(Array.isArray(t)?t:[]).filter(Boolean);if(n.length===0)return null;let r=Spicetify?.Platform;try{if(typeof r?.RootlistAPI?.createPlaylist=="function"&&typeof r?.PlaylistAPI?.add=="function"){let o=await r.RootlistAPI.createPlaylist(e,{before:"start"}),i=typeof o=="string"?o:o?.uri;if(!i)throw new Error("Spotify did not return a playlist URI");return await r.PlaylistAPI.add(i,n,{after:"end"}),Ae(`Saved new playlist "${e}" (${n.length} tracks)`),i}if(typeof Spicetify?.CosmosAsync?.post=="function"){let o=await Spicetify.CosmosAsync.post("https://api.spotify.com/v1/me/playlists",{name:e,public:!1}),i=o?.id,a=o?.uri||(i?`spotify:playlist:${i}`:null);if(!i)throw new Error("Spotify did not return a playlist ID");for(let s=0;s<n.length;s+=100)await Spicetify.CosmosAsync.post(`https://api.spotify.com/v1/playlists/${i}/tracks`,{uris:n.slice(s,s+100)});return Ae(`Saved new playlist "${e}" (${n.length} tracks)`),a}return Ae("Playlist creation is not available in this Spotify client",!0),null}catch(o){return Ae(`Could not save playlist: ${o.message}`,!0),null}}function Fs(e,t,n){let r=new Blob([e],{type:n}),o=URL.createObjectURL(r),i=m("a");i.href=o,i.download=t,i.rel="noopener",document.body.appendChild(i),i.click(),i.remove(),setTimeout(()=>URL.revokeObjectURL(o),6e4)}function Ra(e){let t=new Map;for(let n of e||[])n?.uri&&t.set(n.uri,n);return t}function vr(e){let t=(e?.id?ie[e.id]:null)??e?.info??null,n=uf(e,t??e);return n?{...n,album:e.album||"",duration_ms:e.duration_ms??t?.duration_ms??null,isrc:e.isrc??t?.isrc??null,year:t?.release_date||e.year||""}:null}function sb(e,t){let n=Ct(t.tempo);return`${e+1}. ${t.artist?`${t.artist} \u2014 `:""}${t.title} \xB7 ${t.camelot||"?"} \xB7 ${n.bpm} BPM`}function Hf(e){return e.map((t,n)=>sb(n,t)).join(`
`)}function Na(e){if(typeof document>"u"||typeof document.querySelectorAll!="function")return null;for(let n of document.querySelectorAll("[data-crate-uri]")){if(n?.dataset?.crateUri!==e)continue;let r=n.querySelector?.('a[href*="/track/"]')?.textContent?.trim()||"",o=Array.from(n.querySelectorAll?.('a[href*="/artist/"]')??[]).map(a=>a.textContent?.trim()).filter(Boolean).join(", "),i=n.querySelector?.('a[href*="/album/"]')?.textContent?.trim()||"";return{title:r,artist:o,album:i}}let t=globalThis.Spicetify?.Player?.data?.item;if(t?.uri===e&&t?.name){let n=(t.artists||[]).map(r=>r?.name).filter(Boolean).join(", ");return{title:t.name,artist:n,album:t.album?.name||""}}return null}function Bs(e,t){return`${String(e||"Diaton Set").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60)||"diaton-set"}.${t}`}function Wf(e,t,n){if(n===0)return"";let r=e==="xml"?"Rekordbox":"A player";if(t===n)return`Exported ${n} track${n===1?"":"s"}, all linked to your downloaded files.`;let o=e==="xml"?"the rest carry name, key and BPM only":"the rest are Spotify links, which most players cannot open";return t===0?`None of these ${n} tracks are downloaded. ${r} can only load files on this computer, so ${o.replace("the rest","they")}.`:`Linked ${t} of ${n} tracks to your downloaded files; ${o}.`}function Pa(e,t){let n=m("div","crate-drawer__actions"),r=(c,l,u,p)=>{c.addEventListener("click",async()=>{if(!c.disabled){c.disabled=!0;try{let d=e(),f=await sd();Fs(u(d,f),Bs(t,l),p);let h=Wf(l,$f(d,f),d.length);h&&Ae(h)}finally{c.disabled=!1}}})},o=m("button","crate-btn crate-btn--ghost crate-btn--small","M3U8");o.type="button",o.dataset.crateFocus="export:m3u8",r(o,"m3u8",(c,l)=>Ff(c,{title:t,locations:l}),"audio/x-mpegurl;charset=utf-8");let i=m("button","crate-btn crate-btn--ghost crate-btn--small","Rekordbox XML");i.type="button",i.dataset.crateFocus="export:xml",r(i,"xml",(c,l)=>Uf(c,{playlistName:t,locations:l}),"application/xml;charset=utf-8");let a=m("button","crate-btn crate-btn--ghost crate-btn--small","CSV");a.type="button",a.dataset.crateFocus="export:csv",a.addEventListener("click",()=>{Fs(Bf(e()),Bs(t,"csv"),"text/csv;charset=utf-8")});let s=m("button","crate-btn crate-btn--ghost crate-btn--small","Copy text");return s.type="button",s.dataset.crateFocus="export:text",s.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(Hf(e())),s.textContent="Copied",setTimeout(()=>{s.textContent="Copy text"},1500)}catch{s.textContent="Copy failed"}}),n.append(o,i,a,s),n}var Hs=250;function cb(e){let t=e.length,n=m("details","crate-drawer__leftout"),r=m("summary","crate-drawer__leftout-summary",`${t} track${t===1?" is":"s are"} left out: Spotify has no key or BPM for ${t===1?"it":"them"}`);r.dataset.crateFocus="leftout",n.appendChild(r);let o=m("ul","crate-drawer__leftout-list");for(let i of e)o.appendChild(m("li","",i.artist?`${i.artist} \u2014 ${i.title}`:i.title||i.uri));return n.appendChild(o),n}async function lb(e,{signal:t,onProgress:n}={}){let r=Array.from(new Set((Array.isArray(e)?e:[]).filter(o=>rt(o))));if(r.length>1){let i=r.map(a=>_e(a)).filter(Boolean).filter(a=>!ie[a]);if(i.length>0&&(n?.({done:0,total:i.length}),await mn(i,{signal:t}),n?.({done:i.length,total:i.length})),t?.aborted)throw t.reason??new DOMException("Aborted","AbortError");return r.map(a=>{let s=Na(a),c=_e(a)||"";return{uri:a,id:c,title:s?.title||"Unknown track",artist:s?.artist||"",album:s?.album||"",duration_ms:ie[c]?.duration_ms??null}})}return Yn({signal:t,onProgress:n})}function zf(e,t){for(let n of e?.querySelectorAll?.("[data-crate-focus]")??[])if(n.dataset?.crateFocus===`row:${t}`){n.focus?.();return}}async function Ws(e){let t=Array.isArray(e)?e:e?[e]:[],n=t.length===1?t[0]:null,r=t.length>1,o=globalThis.Spicetify?.Platform?.History?.location?.pathname||"",[,i,a]=o.split("/"),s=!r&&i==="playlist"&&!!a,c=s?`spotify:playlist:${a}`:null,l=null,u=null,p=null,d=eo(),f=wa({title:"Order as a set",subtitle:r?`${t.length} selected tracks`:"Reading the list\u2026",body:m("p","crate-drawer__empty","Reading track list\u2026"),onClose:()=>{u&&!u.signal.aborted&&u.abort(new DOMException("Drawer closed","AbortError")),l?.(),l=null,pr(!1)}});pr(!0),l=ga(P=>{d=P,!f.signal.aborted&&p&&p()});let h;try{h=await lb(t,{signal:f.signal,onProgress:({done:P,total:$})=>{f.signal.aborted||$>0&&(f.setSubtitle(`Loading track details\u2026 ${P} / ${$}`),f.setBody(m("p","crate-drawer__empty","Loading track details\u2026")))}})}catch(P){if(P?.name==="AbortError"||f.signal.aborted)return;f.close(),Ae(`Could not read the list: ${P.message}`,!0);return}if(f.signal.aborted)return;let g=h.map(vr).filter(Boolean),v=Rf(h,g);if(g.length<2){f.setSubtitle("Not enough analysed tracks"),f.setBody(m("p","crate-drawer__empty","Not enough tracks with key and BPM data to order a set."));return}let b=Nf(g,{startUri:n}),T=!1,x=!1,S="",C=!1,O=s,F=null,G=null,Q=!1,Z=!1,le=!1,q="Reordering",z={done:0,total:0},D=null,y=()=>{let P=b.getState(),{ordered:$,analysis:B,arc:_,excludeOutliers:R,excludedCount:W,manual:Y}=P,oe=B.roughIndices.length,J=yr.find(U=>U.id===_)?.label||"Smooth",K=`Diaton Set (${Y?"Custom":J})`,se=Lf($),E=If($);f.setSubtitle([`${$.length} tracks`,se,E,v.length>0?`${v.length} left out`:"",oe===0?"every transition mixes":`${oe} clash${oe===1?"":"es"}`,Y?"your order":"",S].filter(Boolean).join(" \xB7 ")),S="";let N=m("div");v.length>0&&N.appendChild(cb(v));let I=m("div","crate-drawer__section"),M=m("div","crate-drawer__pills");for(let U of yr){let j=m("button",`crate-drawer__pill${U.id===_?" crate-drawer__pill--active":""}`);j.type="button",j.dataset.crateFocus=`arc:${U.id}`,j.setAttribute("aria-pressed",String(U.id===_));let he=m("span","crate-plan__arc-icon");he.innerHTML=U.icon,j.append(he,m("span","",U.label)),j.addEventListener("click",()=>{b.setArc(U.id),y()}),M.appendChild(j)}I.appendChild(M);let A=Df(P),L=m("button","crate-plan__options-toggle");L.type="button",L.dataset.crateFocus="options-toggle",L.setAttribute("aria-expanded",String(T)),L.setAttribute("aria-controls","crate-plan-options");let X=m("span","crate-plan__options-left");X.appendChild(m("span","crate-plan__options-title","Options")),A&&X.appendChild(m("span","crate-plan__options-summary",A));let ee=m("span","crate-plan__options-chevron",T?"\u25B4":"\u25BE");ee.setAttribute("aria-hidden","true"),L.append(X,ee),L.addEventListener("click",()=>{T=!T,y()}),I.appendChild(L);let V=m("div","crate-plan__options-panel");V.id="crate-plan-options",V.hidden=!T;let ae=(U,j,he,we,Fe,{disabled:Be=!1,note:ve=""}={})=>{let Pe=m("div","crate-plan__option-group");Pe.appendChild(m("span","crate-plan__option-label",j));let _t=m("div","crate-plan__segmented");_t.setAttribute("role","group"),_t.setAttribute("aria-label",j);for(let Ce of he){let on=we(Ce),Qe=m("button",`crate-plan__seg-btn${on?" crate-plan__seg-btn--active":""}`,Ce.label);Qe.type="button",Qe.dataset.crateFocus=`opt:${U}:${Ce.id}`,Qe.setAttribute("aria-pressed",String(on)),Qe.disabled=Be,Qe.addEventListener("click",()=>{Qe.disabled||(Fe(Ce),y())}),_t.appendChild(Qe)}Pe.appendChild(_t),ve&&Pe.appendChild(m("p","crate-plan__option-note",ve)),V.appendChild(Pe)};if(ae("harmonic","Harmonic style",Ta,U=>U.id===P.harmonicStyle,U=>b.setHarmonicStyle(U.id)),ae("length","Set length",Tf,U=>U.value===P.targetMinutes,U=>b.setTargetMinutes(U.value),{note:P.overBudgetFloor?"Pinned and locked tracks already exceed the target length.":""}),ae("artist","Artist spacing",Mf,U=>U.value===P.artistWindow,U=>b.setArtistWindow(U.value)),ae("mood","Mood",Ma,U=>U.id===(P.moodAvailable?P.moodDirection:"off"),U=>b.setMoodDirection(U.id),{disabled:!P.moodAvailable,note:P.moodAvailable?"":"Mood needs valence data on at least half of these tracks."}),I.appendChild(V),Y){let U=m("div","crate-plan__notice");U.appendChild(m("span","",`You moved tracks by hand, so this order is kept. Re-order sequences it again as ${J}; locked and pinned tracks stay where they are.`));let j=m("button","crate-btn crate-btn--small","Re-order");j.type="button",j.dataset.crateFocus="reorder",j.addEventListener("click",()=>{b.reorder(),S=`re-ordered as ${J}`,y()}),U.appendChild(j),I.appendChild(U)}if(P.excludableCount>0||W>0){let U=m("div","crate-drawer__actions"),j=P.excludableCount,he=R?`Restore ${W} excluded`:`Exclude ${j} outlier${j===1?"":"s"}`,we=m("button","crate-btn crate-btn--ghost",he);we.type="button",we.dataset.crateFocus="outliers",we.addEventListener("click",()=>{b.toggleExcludeOutliers(),y()}),U.appendChild(we),I.appendChild(U)}N.appendChild(I);let ne=m("div","crate-drawer__list"),ce=$.slice(0,Hs),me=[];ne.appendChild(m("p","crate-picker__hint","Drag or press Alt+\u2191 / Alt+\u2193 to move \xB7 lock tracks to hold their slot."));let ue=U=>b.getState().ordered.findIndex(j=>j.uri===U)+1,Te=(U,j)=>{S=j,y(),f.bodyEl.contains?.(document.activeElement)||zf(f.bodyEl,U)},Xe=(U,j)=>{let he=b.moveTarget(U.uri,j);he<0||he>=ce.length||(b.moveBy(U.uri,j),Te(U.uri,`${U.title} moved to ${ue(U.uri)} of ${$.length}`))};for(let U=0;U<ce.length;U+=1){if(U>0){let be=B.seams[U-1];if(be){let Oa=m("div",`crate-drawer__seam${be.level==="clash"?" crate-drawer__seam--rough":""}`,be.level==="clash"?`${$o(be)} \xB7 ${be.summary}`:be.summary);ne.appendChild(Oa)}}let j=ce[U],he=P.startUri===j.uri,we=P.endUri===j.uri,Fe=P.lockedUris.has(j.uri),Be=he||we||Fe,ve=m("div",`crate-drawer__row crate-plan__row${Be?" crate-plan__row--held":""}`);ve.setAttribute("role","group"),ve.setAttribute("aria-label",[`${U+1}. ${j.artist?`${j.title} \u2014 ${j.artist}`:j.title}`,j.camelot,je(j.tempo),he?"start of the set":we?"end of the set":Fe?"locked":""].filter(Boolean).join(", ")),ve.setAttribute("aria-keyshortcuts","Alt+ArrowUp Alt+ArrowDown"),ve.tabIndex=0,ve.dataset.crateFocus=`row:${j.uri}`,ve.title=Be?"Click to preview. Unlock or unpin to move.":"Click to preview. Drag, or press Alt+\u2191 or Alt+\u2193, to move.";let Pe=m("span","crate-picker__index",String(U+1)),_t=m("span","crate-picker__title");_t.append(gt(j.camelot),m("span",null,j.artist?`${j.title} \u2014 ${j.artist}`:j.title));let Ce=m("span","crate-picker__meta",je(j.tempo)),on=m("span","crate-plan__flag");he?on.textContent="Start":we?on.textContent="End":Fe&&(on.innerHTML=Ni);let Qe=(be,Oa,Vs,Zf,Jf)=>{let Pt=m("button","crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool");return Pt.type="button",Pt.dataset.crateFocus=`${be}:${j.uri}`,Pt.innerHTML=Oa,Pt.title=Vs,Pt.setAttribute("aria-label",`${Vs}: ${j.title}`),Pt.setAttribute("aria-pressed",String(Zf)),Pt.addEventListener("click",ep=>{ep.stopPropagation(),Jf()}),Pt},js=m("span","crate-drawer__actions crate-plan__tools"),qs=Qe("lock",Ni,Fe?"Unlock":"Lock in place",Fe,()=>{b.toggleLock(j.uri),Te(j.uri,`${j.title} ${Fe?"unlocked":`locked at ${U+1}`}`)});qs.disabled=he||we,js.append(Qe("start",mu,he?"Unpin from the start":"Start here",he,()=>{b.setStart(j.uri),Te(j.uri,`${j.title} ${he?"unpinned":"starts the set"}`)}),Qe("end",hu,we?"Unpin from the end":"End here",we,()=>{b.setEnd(j.uri),Te(j.uri,`${j.title} ${we?"unpinned":"ends the set"}`)}),qs),ve.append(Pe,_t,on,Ce,js);let Ks=()=>Us(j.uri);ve.addEventListener("click",()=>{C||Ks()}),ve.addEventListener("keydown",be=>{if(be.target===ve){if(be.altKey&&(be.key==="ArrowUp"||be.key==="ArrowDown")){be.preventDefault(),be.stopPropagation(),Xe(j,be.key==="ArrowUp"?-1:1);return}(be.key==="Enter"||be.key===" ")&&(be.preventDefault(),Ks())}}),Be||Of(ve,U,me,{scrollHost:f.bodyEl,onDrop:be=>{C=!0,setTimeout(()=>{C=!1},0),be!==U&&(b.move(j.uri,be),ue(j.uri)!==U+1&&(Te(j.uri,`${j.title} moved to ${ue(j.uri)} of ${$.length}`),zf(f.bodyEl,j.uri)))}}),me.push(ve),ne.appendChild(ve)}$.length>Hs&&ne.appendChild(m("p","crate-picker__hint",`Showing the first ${Hs}; only these can be moved, locked or pinned. Queue, Save, and Export include all ${$.length} tracks.`)),N.appendChild(ne),f.setBody(N),w()},w=()=>{let P=b.getState(),{ordered:$,arc:B,manual:_}=P,R=yr.find(M=>M.id===B)?.label||"Smooth",W=`Diaton Set (${_?"Custom":R})`,Y=null,oe=[];if(s&&F&&!F.renderedOnly&&F.loadedCount===F.totalLength&&Array.isArray(F.items)&&F.items.every(M=>!!M?.uid)&&!F.hasDuplicateTrackUris&&(Y=kf(F.items,$.map(M=>M.uri)),Y.targetUids.length===F.items.length))try{oe=Ea(F.items.map(M=>M.uid),Y.targetUids)}catch{oe=[]}let J=s?O?{ok:!1,reason:"Checking playlist edit permissions\u2026"}:Ps({isPlaylist:s,snapshot:F,setLength:P.targetMinutes==null?"all":`${P.targetMinutes}m`,excludeOutliers:P.excludeOutliers,moveCount:oe.length,idbAvailable:Q}):{ok:!1,reason:"Only available on a single playlist view"};J.ok||(Z=!1);let K=F?.name||"this playlist",se=m("div","crate-plan__foot");if(d?.active){let M=m("div","crate-plan__dl-status");M.setAttribute("role","status"),M.setAttribute("aria-live","polite");let A=m("div","crate-plan__dl-body"),L=Math.min(d.done+1,Math.max(1,d.total));A.appendChild(m("span","crate-plan__dl-counts",`Downloading ${L} of ${d.total} (${d.remaining} left)`)),A.appendChild(m("span","crate-plan__dl-detail",d.currentTitle?`${d.stage} \xB7 ${d.currentTitle}`:d.stage));let X=m("button","crate-btn crate-btn--ghost crate-btn--small","Cancel");X.type="button",X.dataset.crateFocus="download-cancel",X.addEventListener("click",()=>{to()}),M.append(A,X),se.appendChild(M)}if(s){if(le){let M=m("div","crate-plan__reorder-bar");M.setAttribute("role","status"),M.setAttribute("aria-live","polite");let A=z.total>0?`${q}\u2026 ${z.done} / ${z.total} moves`:`${q}\u2026`;M.appendChild(m("span","crate-plan__reorder-text",A));let L=m("button","crate-btn crate-btn--ghost crate-btn--small","Cancel");L.type="button",L.dataset.crateFocus="reorder-abort",L.addEventListener("click",()=>{u?.abort(new DOMException("Cancelled by user","AbortError"))});let X=m("div","crate-plan__reorder-actions");X.appendChild(L),M.appendChild(X),se.appendChild(M)}else if(Z&&J.ok){let M=m("div","crate-plan__reorder-bar"),A=Y?.sequencedCount??$.length,L=Y?.trailingUnsequencedCount??0,X=L>0?` ${L} unanalyzed item${L===1?"":"s"} move to the end.`:"";M.appendChild(m("span","crate-plan__reorder-text",`Reorder ${A} track${A===1?"":"s"} in "${K}"?${X}`));let ee=m("div","crate-plan__reorder-actions"),V=m("button","crate-btn crate-btn--small","Confirm reorder");V.type="button",V.dataset.crateFocus="reorder-confirm",V.addEventListener("click",async()=>{let ne=new AbortController;u=ne,Z=!1,le=!0,q="Reordering",z={done:0,total:oe.length},D=null,w();let ce=new Map;for(let ue of F?.items??[])ue?.kind==="track"&&ue?.uid&&!ce.has(ue.uri)&&ce.set(ue.uri,ue.uid);let me=$.map(ue=>ce.get(ue.uri)).filter(Boolean);try{let ue=await Af(c,me,{signal:ne.signal,onProgress:({done:Te,total:Xe})=>{z={done:Te,total:Xe},f.signal.aborted||w()}});if(f.signal.aborted)return;G=await Nn(c).catch(()=>null),F=await hn(c,{signal:f.signal}).catch(()=>F),Ae(ue.movesExecuted>0?`Reordered "${K}" (${ue.movesExecuted} move${ue.movesExecuted===1?"":"s"})`:"Playlist is already in this order")}catch(ue){if(f.signal.aborted)return;G=await Nn(c).catch(()=>null),ue?.name==="AbortError"||ne.signal.aborted?Ae("Playlist reorder cancelled"):Ae(`Could not reorder playlist: ${ue?.message||ue}`,!0)}finally{le=!1,u===ne&&(u=null),f.signal.aborted||w()}});let ae=m("button","crate-btn crate-btn--ghost crate-btn--small","Cancel");ae.type="button",ae.dataset.crateFocus="reorder-cancel",ae.addEventListener("click",()=>{Z=!1,w()}),ee.append(V,ae),M.appendChild(ee),se.appendChild(M)}else if(D){let M=m("div","crate-plan__reorder-bar");M.appendChild(m("span","crate-plan__reorder-text","Playlist changed since it was reordered. Cannot undo in place."));let A=m("div","crate-plan__reorder-actions"),L=m("button","crate-btn crate-btn--small","Save original as backup playlist");L.type="button",L.dataset.crateFocus="reorder-backup",L.addEventListener("click",async()=>{L.disabled=!0;let ee=D;await ao(`${K} (Backup)`,ee),D=null,f.signal.aborted||w()});let X=m("button","crate-btn crate-btn--ghost crate-btn--small","Dismiss");X.type="button",X.dataset.crateFocus="reorder-dismiss",X.addEventListener("click",()=>{D=null,w()}),A.append(L,X),M.appendChild(A),se.appendChild(M)}else if(G){let M=m("div","crate-plan__reorder-bar"),A=G.status==="interrupted"?"Previous reorder was interrupted.":"Playlist reordered.";M.appendChild(m("span","crate-plan__reorder-text",A));let L=m("button","crate-btn crate-btn--small","Undo reorder");L.type="button",L.dataset.crateFocus="reorder-undo",L.addEventListener("click",async()=>{let ee=new AbortController;u=ee,le=!0,q="Undoing reorder",z={done:0,total:0},D=null,w();try{let V=await Cf(c,{signal:ee.signal,onProgress:({done:ae,total:ne})=>{z={done:ae,total:ne},f.signal.aborted||w()}});if(f.signal.aborted)return;V?.status==="conflict"?D=Array.isArray(V.originalUris)?V.originalUris:[]:V?.status==="undone"&&(G=await Nn(c).catch(()=>null),F=await hn(c,{signal:f.signal}).catch(()=>F),Ae("Restored original playlist order"))}catch(V){if(f.signal.aborted)return;G=await Nn(c).catch(()=>null),V?.name==="AbortError"||ee.signal.aborted?Ae("Undo cancelled"):Ae(`Could not undo reorder: ${V?.message||V}`,!0)}finally{le=!1,u===ee&&(u=null),f.signal.aborted||w()}});let X=m("div","crate-plan__reorder-actions");X.appendChild(L),M.appendChild(X),se.appendChild(M)}}let E=m("div","crate-drawer__actions"),N=m("button","crate-btn crate-btn--primary","Queue in Spotify");N.type="button",N.dataset.crateFocus="queue",N.addEventListener("click",async()=>{await Ia($.map(A=>A.uri))&&Ae(`Queued ${$.length} tracks in Spotify`)});let I=m("button","crate-btn","Save as new playlist");if(I.type="button",I.dataset.crateFocus="save",I.addEventListener("click",async()=>{I.disabled=!0,await ao(W,$.map(M=>M.uri)),I.disabled=!1}),E.append(N,I),s){let M=m("button","crate-btn crate-btn--ghost","Reorder this playlist");M.type="button",M.dataset.crateFocus="reorder-playlist",M.disabled=!J.ok||le||Z,!J.ok&&J.reason&&(M.title=J.reason),M.addEventListener("click",()=>{M.disabled||(Z=!0,D=null,w())}),E.appendChild(M)}if(Bt()){let M=!!(d?.active||x),A=tt[k.downloadFormat]?.shortLabel||"FLAC",L=m("button","crate-btn",M?"Downloading\u2026":`Download (${A})`);L.type="button",L.dataset.crateFocus="download",L.disabled=M,L.addEventListener("click",async()=>{x=!0,w();try{await mr($.map(X=>X.uri),{trackMetaMap:Ra($)})}finally{x=!1,f.signal.aborted||w()}}),E.appendChild(L)}se.append(E,Pa(()=>b.getState().ordered,W)),f.setFooter(se)};p=w,y(),s&&c&&Promise.all([hn(c,{signal:f.signal}).catch(()=>null),Nn(c).catch(()=>null),re.isAvailable().catch(()=>!1)]).then(([P,$,B])=>{f.signal.aborted||(F=P,G=$,Q=!!B,O=!1,w())})}function jf(){let e=new Spicetify.ContextMenu.Item("Order this list as a set",t=>Ws(t),t=>Array.isArray(t)&&t.length>0&&t.every(n=>rt(n)),"queue");return e.register(),()=>{e.deregister?.()}}var ub=12,io="this-list",Kf=[{id:"steady",label:"Steady"},{id:"build",label:"Build"},{id:"cooldown",label:"Cool down"}];function db(e,t){let n=Oo(e,t);if(n==null)return"";let r=Math.round(n*10)/10||0,o=r>0?"+":r<0?"\u2212":"",i=Kt({tempo:e},{tempo:t});return`${o}${Math.abs(r)}%${So(i.tempoFactor)}`}function fb(e,t,{maxSuggestions:n=ub}={}){let r=Array.isArray(t)?t.slice():[],o=e?[e]:[],i="steady",a=n,s=()=>new Set(o.map(l=>l.uri)),c=()=>{let l=s();return r.filter(u=>u?.uri&&!l.has(u.uri))};return{getPicked(){return o.slice()},currentAnchor(){return o[o.length-1]??null},getBias(){return i},setBias(l){return Kf.some(u=>u.id===l)&&(i=l,a=n),i},setPool(l){r=Array.isArray(l)?l.slice():[],a=n},canUndo(){return o.length>1},pick(l){return!l?.uri||s().has(l.uri)?!1:(o.push(l),a=n,!0)},undo(){return o.length<=1?null:(a=n,o.pop())},removeAt(l){if(o.length<=1||l<=0||l>=o.length)return null;a=n;let[u]=o.splice(l,1);return u??null},suggestionCount(){return o.length>0?c().length:0},moreCount(){return Math.max(0,Math.min(n,this.suggestionCount()-a))},showMore(){return this.moreCount()>0&&(a+=n),a},suggestions(){let l=o[o.length-1];return l?c().map(u=>({candidate:u,score:df(l,u,{bias:i})})).sort((u,p)=>p.score-u.score).slice(0,a).map(({candidate:u,score:p})=>({...u,score:p,move:Ei(l.camelot,u.camelot),level:Kt(l,u).level,pitch:db(l.tempo,u.tempo)})):[]}}}function pb(e,t){return t.find(n=>n.uri===e)??null}function mb(e,t=!1){typeof Spicetify<"u"&&Spicetify?.showNotification&&Spicetify.showNotification(e,t)}function Vf(e,t,n){let r=m("span","crate-track");r.appendChild(m("span","crate-track__title",e));let o=m("span","crate-track__sub");return n&&o.appendChild(n),t&&o.appendChild(m("span","crate-track__artist",t)),r.appendChild(o),r}var hb={great:qo,ok:er,clash:Ko},Gf=null;function gb(e){let t=m("div","crate-drawer__row crate-suggest"),n=m("span",`crate-suggest__fit crate-suggest__fit--${e.level}`);n.innerHTML=hb[e.level]||er;let r=String(e.pitch||""),o=/\((half|double)-time\)$/.exec(r),i=m("span","crate-suggest__move");i.append(n,m("span","",o?`${e.move} \xB7 ${o[1]}-time`:e.move));let a=m("div","crate-picker__title");a.append(gt(e.camelot),Vf(e.title,e.artist,i));let s=m("div","crate-suggest__stats");s.append(m("span","crate-suggest__bpm",je(e.tempo)),m("span","crate-suggest__pitch",o?r.slice(0,o.index).trim():r));let c=m("button","crate-btn crate-btn--ghost crate-btn--icon crate-suggest__add");c.type="button",c.dataset.crateFocus=`add:${e.uri}`,c.innerHTML=fu,c.title="Add to set",c.setAttribute("aria-label",`Add ${e.title} to the set`),c.addEventListener("click",()=>Gf?.(e));let l=m("div","crate-drawer__actions");return l.append(La(e.uri),c),t.append(a,s,l),t}async function qf(e){if(!e)return;let t=null,n=null,r=eo(),o=wa({title:"Build a set",subtitle:"Reading the list\u2026",body:m("p","crate-drawer__empty","Reading track list\u2026"),onClose:()=>{t?.(),t=null,pr(!1)}});pr(!0),t=ga(D=>{r=D,!o.signal.aborted&&n&&n()});let i;try{i=await Yn({signal:o.signal,onProgress:({done:D,total:y})=>{o.signal.aborted||y>0&&(o.setSubtitle(`Loading track details\u2026 ${D} / ${y}`),o.setBody(m("p","crate-drawer__empty","Loading track details\u2026")))}})}catch(D){if(D?.name==="AbortError"||o.signal.aborted)return;o.close(),mb(`Could not read the list: ${D.message}`,!0);return}if(o.signal.aborted)return;let a=i.map(vr).filter(Boolean),s=pb(e,a);if(!s){let D=_e(e);if(D?ie[D]:null){let w=Na(e);s=vr({uri:e,id:D,title:w?.title||"This track",artist:w?.artist||""})}}if(!s){o.setSubtitle("No key data yet"),o.setBody(m("p","crate-drawer__empty","No key or BPM data for that track yet."));return}let c=fb(s,a),l=!1,u={sources:[],liked:!0,playlists:!0},p=io,d=io,f="",h=null,g=null,v=new Map([[io,{candidates:a,note:""}]]),b=D=>Number(D).toLocaleString("en-US"),T=D=>D===io?"this list":u.sources.find(y=>y.uri===D)?.name||"that source",x=()=>h&&h.total>0?`Loading key and BPM\u2026 ${b(h.done)} / ${b(h.total)}`:"Reading the track list\u2026",S=()=>{h&&(h.controller.abort(new DOMException("Source load cancelled","AbortError")),h=null)};o.signal.addEventListener?.("abort",S);let C=D=>{let y=v.get(D);y&&(p=D,d=D,f=y.note,c.setPool(y.candidates))},O=async D=>{S();let y=new AbortController,w={uri:D,controller:y,done:0,total:0};h=w,f="",q();let P;try{P=await Jl(D,{signal:y.signal,onProgress:({done:R,total:W})=>{h===w&&(w.done=R,w.total=W,g&&(g.textContent=x()))}})}catch(R){if(h!==w||y.signal.aborted)return;h=null,d=p,f=`Could not load ${T(D)}: ${R?.message||"unknown error"}. Still suggesting from ${T(p)}.`,q();return}if(h!==w||y.signal.aborted)return;h=null;let $=P.map(vr).filter(Boolean),B=[];P.capped&&B.push(`Only the ${b(P.length)} most recently added of ${b(P.total)} tracks are loaded.`);let _=P.length-$.length;_>0&&B.push(`${b(_)} track${_===1?" has":"s have"} no key or BPM and cannot be suggested.`),v.set(D,{candidates:$,note:B.join(" ")}),C(D),q()},F=D=>{S(),d=D,v.has(D)?C(D):f="",q()},G=()=>{let D=m("div","crate-drawer__section"),y=m("label","crate-drawer__label","Suggest from"),w=m("select","crate-source__select");w.dataset.crateFocus="source",w.id="crate-source-select",y.setAttribute("for",w.id);let P=[{uri:io,name:"This list"},...u.sources];for(let B of P){let _=m("option","",B.name);_.value=B.uri,_.selected=B.uri===d,w.appendChild(_)}if(w.value=d,w.addEventListener("change",()=>F(w.value)),D.append(y,w),h){let B=m("div","crate-source__line");g=m("span","crate-picker__meta",x()),g.setAttribute("role","status");let _=m("button","crate-btn crate-btn--ghost crate-btn--small","Cancel");_.type="button",_.dataset.crateFocus="source-cancel",_.addEventListener("click",()=>{S(),d=p,q()}),B.append(g,_),D.appendChild(B)}else if(d!==p){let B=m("div","crate-source__line");B.appendChild(m("span","crate-picker__meta",`Loading fetches key and BPM for every track, up to the ${b(Ti)} most recently added.`));let _=m("button","crate-btn crate-btn--small","Load");_.type="button",_.dataset.crateFocus="source-load",_.addEventListener("click",()=>O(d)),B.appendChild(_),D.appendChild(B)}f&&D.appendChild(m("p","crate-source__note",f));let $=[u.liked?"":"Liked Songs",u.playlists?"":"your playlists"].filter(Boolean);return $.length>0&&D.appendChild(m("p","crate-source__note",`This Spotify client cannot list ${$.join(" or ")}, so ${$.length===2?"suggestions come from this list":"that source is not offered"}.`)),D},Q=new Map;Gf=async D=>{if(!c.pick(D))return;q();let y=Ia([D.uri]);Q.set(D.uri,y),await y};let Z=async()=>{let D=c.undo();if(!D)return;q();let y=Q.get(D.uri);Q.delete(D.uri),y&&await y&&await Da([D.uri])},le=async D=>{let y=c.removeAt(D);if(!y)return;q();let w=Q.get(y.uri);Q.delete(y.uri),w&&await w&&await Da([y.uri])},q=()=>{g=null;let D=c.currentAnchor(),y=c.getPicked(),w=c.suggestions(),P=c.getBias(),$=ht(D.key,D.mode,{showKey:k.key,showCamelot:k.camelot||!k.key}),B=je(D.tempo);o.setSubtitle(`From ${D.title}${$?` \xB7 ${$}`:""}${B?` \xB7 ${B}`:""}`);let _=m("div"),R=m("div","crate-drawer__section"),W=m("div","crate-drawer__bar"),Y=Math.max(1,Math.round(oo(y)/6e4));W.appendChild(m("span","crate-drawer__label",`Your set \xB7 ${y.length} track${y.length===1?"":"s"} \xB7 ~${Y}m`));let oe=m("button","crate-btn crate-btn--ghost crate-btn--small","Undo");oe.type="button",oe.dataset.crateFocus="undo",oe.disabled=!c.canUndo(),oe.addEventListener("click",Z),W.appendChild(oe),R.appendChild(W);let J=m("div","crate-drawer__trail");y.forEach((I,M)=>{if(M>0){let V=Kt(y[M-1],I);V&&V.summary&&J.appendChild(m("div",`crate-drawer__seam${V.level==="clash"?" crate-drawer__seam--rough":""}`,V.summary))}let A=M===y.length-1,L=m("div",`crate-drawer__row${A?" crate-drawer__row--active":""}`),X=m("span","crate-picker__title");X.append(m("span","crate-picker__index",String(M+1)),gt(I.camelot),Vf(I.title,I.artist));let ee=m("div","crate-drawer__actions");if(ee.appendChild(La(I.uri)),M>0){let V=m("button","crate-btn crate-btn--ghost crate-btn--icon","\xD7");V.type="button",V.dataset.crateFocus=`remove:${I.uri}`,V.title="Remove from set",V.setAttribute("aria-label",`Remove ${I.title} from set`),V.addEventListener("click",()=>le(M)),ee.appendChild(V)}L.append(X,ee),J.appendChild(L)}),R.appendChild(J),_.appendChild(R);let K=m("div","crate-drawer__section");K.appendChild(m("span","crate-drawer__label","Energy"));let se=m("div","crate-drawer__pills");se.setAttribute("role","group"),se.setAttribute("aria-label","Energy direction");for(let I of Kf){let M=m("button",`crate-drawer__pill${I.id===P?" crate-drawer__pill--active":""}`,I.label);M.type="button",M.dataset.crateFocus=`bias:${I.id}`,M.setAttribute("aria-pressed",String(I.id===P)),M.addEventListener("click",()=>{c.setBias(I.id),q()}),se.appendChild(M)}K.appendChild(se),_.appendChild(K),_.appendChild(G());let E=m("div","crate-drawer__section"),N=c.suggestionCount();if(E.appendChild(m("span","crate-drawer__label",N>w.length?`Suggestions \xB7 ${b(w.length)} of ${b(N)}`:"Suggestions")),w.length===0)E.appendChild(m("p","crate-drawer__empty",`No remaining unpicked tracks with key data in ${T(p)}.`));else{let I=m("div","crate-drawer__list");for(let A of w)I.appendChild(gb(A));E.appendChild(I);let M=c.moreCount();if(M>0){let A=m("button","crate-btn crate-btn--ghost",`Show ${M} more`);A.type="button",A.dataset.crateFocus="more",A.addEventListener("click",()=>{c.showMore(),q()}),E.appendChild(A)}}_.appendChild(E),o.setBody(_),z()},z=()=>{let D=c.getPicked(),y=`Diaton Set (${D[0]?.title||"Mix"})`,w=m("div","crate-plan__foot");if(r?.active){let _=m("div","crate-plan__dl-status");_.setAttribute("role","status"),_.setAttribute("aria-live","polite");let R=m("div","crate-plan__dl-body"),W=Math.min(r.done+1,Math.max(1,r.total));R.appendChild(m("span","crate-plan__dl-counts",`Downloading ${W} of ${r.total} (${r.remaining} left)`)),R.appendChild(m("span","crate-plan__dl-detail",r.currentTitle?`${r.stage} \xB7 ${r.currentTitle}`:r.stage));let Y=m("button","crate-btn crate-btn--ghost crate-btn--small","Cancel");Y.type="button",Y.dataset.crateFocus="download-cancel",Y.addEventListener("click",()=>{to()}),_.append(R,Y),w.appendChild(_)}let P=m("div","crate-drawer__actions"),$=m("button","crate-btn crate-btn--primary","Save as new playlist");if($.type="button",$.dataset.crateFocus="save",$.addEventListener("click",async()=>{$.disabled=!0,await ao(y,D.map(_=>_.uri)),$.disabled=!1}),P.appendChild($),D.length>=2){let _=m("button","crate-btn crate-btn--ghost","Refine in Planner");_.type="button",_.dataset.crateFocus="open-planner",_.addEventListener("click",()=>{Ws(D.map(R=>R.uri))}),P.appendChild(_)}if(Bt()){let _=!!(r?.active||l),R=tt[k.downloadFormat]?.shortLabel||"FLAC",W=m("button","crate-btn",_?"Downloading\u2026":`Download (${R})`);W.type="button",W.dataset.crateFocus="download",W.disabled=_,W.addEventListener("click",async()=>{l=!0,z();try{await mr(D.map(Y=>Y.uri),{trackMetaMap:Ra(D)})}finally{l=!1,o.signal.aborted||z()}}),P.appendChild(W)}let B=Pa(()=>c.getPicked(),y);w.append(P,B),o.setFooter(w)};n=z,q(),Zl({signal:o.signal}).then(D=>{o.signal.aborted||(u=D,q())})}var Pn=null;function Yf(){let e=new Spicetify.ContextMenu.Item("Build a set from this track",t=>{t?.length&&qf(t[0])},t=>Array.isArray(t)&&t.length>0&&t.every(n=>rt(n)),"enhance");return e.register(),typeof document<"u"&&(Pn&&document.removeEventListener("crate-open-setbuilder",Pn),Pn=t=>{let n=t?.detail?.uri;rt(n)&&qf(n)},document.addEventListener("crate-open-setbuilder",Pn)),()=>{e.deregister?.(),typeof document<"u"&&Pn&&(document.removeEventListener("crate-open-setbuilder",Pn),Pn=null)}}var Xf='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="currentcolor"><path d="M19.43,20.11 A11,11 0 0 1 15.85,22.3 L14.19,17.85 A6.25,6.25 0 0 0 16.22,16.61 Z M14.94,22.6 A11,11 0 0 1 10.75,22.93 L11.29,18.21 A6.25,6.25 0 0 0 13.67,18.02 Z M9.81,22.78 A11,11 0 0 1 5.93,21.17 L8.55,17.21 A6.25,6.25 0 0 0 10.75,18.12 Z M5.15,20.61 A11,11 0 0 1 2.43,17.42 L6.56,15.08 A6.25,6.25 0 0 0 8.11,16.89 Z M1.99,16.56 A11,11 0 0 1 1.01,12.48 L5.76,12.27 A6.25,6.25 0 0 0 6.31,14.59 Z M1.01,11.52 A11,11 0 0 1 1.99,7.44 L6.31,9.41 A6.25,6.25 0 0 0 5.76,11.73 Z M2.43,6.58 A11,11 0 0 1 5.15,3.39 L8.11,7.11 A6.25,6.25 0 0 0 6.56,8.92 Z M5.93,2.83 A11,11 0 0 1 9.81,1.22 L10.75,5.88 A6.25,6.25 0 0 0 8.55,6.79 Z M10.75,1.07 A11,11 0 0 1 14.94,1.4 L13.67,5.98 A6.25,6.25 0 0 0 11.29,5.79 Z M15.85,1.7 A11,11 0 0 1 19.43,3.89 L16.22,7.39 A6.25,6.25 0 0 0 14.19,6.15 Z"/></svg>';function yb(e=globalThis.Spicetify){return!!(e?.showNotification&&e?.Platform?.History?.listen&&e?.Menu?.Item&&e?.ContextMenu?.Item)}function On(e,t){try{return t()}catch(n){console.error(`Diaton: ${e} failed to start:`,n);return}}var Qf=typeof document<"u"&&/^https?:\/\//i.test(String(document.currentScript?.src||""))?"remote":"local";function bb(e,t,{incomingSource:n="local",activeSource:r="local"}={}){if(!t)return!1;let o=ts(e,t);return o<0||o===0&&r==="local"&&n==="remote"}async function zs(){for(;!yb();)await new Promise(e=>setTimeout(e,500));try{await wb()}catch(e){console.error("Diaton: failed to start:",e);try{Spicetify?.showNotification?.("Diaton failed to start. See the console for details.",!0)}catch{}}}async function wb(){if(bb(ot,window.__crateVersion,{incomingSource:Qf,activeSource:window.__crateSource}))return;if(typeof window.__crateDispose=="function")try{window.__crateDispose()}catch{}window.__crateVersion=ot,window.__crateSource=Qf;let e=[],t=x=>{typeof x=="function"&&e.push(x)};Hc(),ac(),t(On("key filter",()=>iu())),t(On("key popover",()=>xu()));let n=Spicetify.Platform.History.listen(()=>{bs(),Vt(),bn({keepMatchNowPlaying:!0}),fe.clearGroupCache()});t(n),jc(),await Sl(),On("settings menu",()=>{let x=new Spicetify.Menu.Item("Diaton settings",!1,qr,Xf);x.register(),t(()=>x.deregister?.())}),t(On("download menu",()=>of())),t(On("set builder menu",()=>Yf())),t(On("setlist menu",()=>jf())),Lu(Rd),Dd(Ur),t(On("Now Playing listener",()=>zd()));let r=new IntersectionObserver(x=>{for(let S of x){if(!S.isIntersecting)continue;let C=S.target,O=C.closest('[data-testid="recommended-track"]')!==null;Ur(C,O),r.unobserve(C)}},{rootMargin:"200px"});t(()=>r.disconnect());let o=new Set,i=new WeakSet,a=x=>{if(x.nodeType!==Node.ELEMENT_NODE)return!1;let S=x;return S.classList.contains("crateCell")||S.classList.contains("crateHeaderCol")||S.classList.contains("crate-info")||S.classList.contains("crate-header-grip")||S.classList.contains("crate-chip")||S.classList.contains("crate-top")||S.classList.contains("crate-meta")},s=x=>{for(let S=0;S<x.length;S+=1){let C=x[S];if(C.target instanceof Element&&C.target.closest(".crateCell, .crateHeaderCol"))continue;let O=!1;for(let F=0;F<C.addedNodes.length;F+=1){let G=C.addedNodes[F];if(G.nodeType===Node.ELEMENT_NODE&&(O=!0,!a(G)))return!1}for(let F=0;F<C.removedNodes.length;F+=1){let G=C.removedNodes[F];if(G.nodeType===Node.ELEMENT_NODE&&(O=!0,!a(G)))return!1}if(!O)return!1}return!0};function c(x){let S=new WeakMap;return(C,O)=>{let F=S.get(C);if(F){if(!O)return}else{let G=!1,Q=()=>{G=!1,C.isConnected&&x(C,r)};F=()=>{G||(G=!0,queueMicrotask(Q))};let Z=new MutationObserver(le=>{s(le)||F()});Z.observe(C,{childList:!0,subtree:!0}),i.add(C),o.add({root:C,stop:()=>{Z.disconnect(),i.delete(C),S.delete(C)}}),S.set(C,F)}F()}}let l=c(Bu),u=c(Uu);function p(x=!1){for(let C of o)C.root.isConnected||(C.stop(),o.delete(C));Fu().forEach(C=>l(C,x)),document.querySelectorAll('[data-testid="recommended-track"]').forEach(C=>u(C,x));let S=Ss();k.nowPlaying?S&&(!S.querySelector(".crate-np")||x)&&As(S)&&Yr():Xr()}let d=$a(()=>p(),10),f=()=>{p(!0),Yr()};document.addEventListener("crate-config-changed",f),t(()=>document.removeEventListener("crate-config-changed",f));let h=typeof window<"u"&&window.innerWidth<550,g=$a(()=>{let x=typeof window<"u"&&window.innerWidth<550;x!==h&&(h=x,p(!0))},150);window.addEventListener("resize",g),t(()=>window.removeEventListener("resize",g)),p();let v=x=>{let S=x;for(;S&&S!==document.body;){if(S instanceof Element&&i.has(S))return!0;S=S.parentNode}return!1},b=x=>{for(let S=0;S<x.length;S+=1){let C=x[S];if(C.nodeType===Node.ELEMENT_NODE&&!a(C))return!0}return!1},T=new MutationObserver(x=>{for(let S=0;S<x.length;S+=1){let{target:C,addedNodes:O,removedNodes:F}=x[S];if(!(O.length===0&&F.length===0)&&!(C instanceof Element&&C.closest(".crate-drawer, .crate-popover, .crate-dl-pill, .crate-np"))&&!v(C)&&(b(O)||b(F))){d();return}}});T.observe(document.body,{childList:!0,subtree:!0}),t(()=>T.disconnect()),window.__crateDispose=()=>{for(delete window.__crateVersion,delete window.__crateSource,bs(),Jd(),Yo(),Xr(),Iu(),o.forEach(x=>x.stop()),o.clear(),fe.cleanup();e.length>0;){let x=e.pop();try{x()}catch{}}}}zs();})();
