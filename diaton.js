(async()=>{for(;!Spicetify.React||!Spicetify.ReactDOM;)await new Promise(e=>setTimeout(e,10));var t,r,$,R,z,q,s,O,U,W,H,k,K,V,G,a,Q,Y,Z,X,J,ee,te,re,ae,ne,ie,p,oe,le,se,ce,c,i,de,ue,pe,d,fe,me,_,v,he,ve,ge,ye,be,we,ke,_e,xe,Se,Ce,Ae,Me,Ee,Pe,Le,De,Be,Ne,Fe,Te,Ie,je,$e,Re,ze,qe,Oe,Ue,We,He,Ke,Ve,Ge,o,l,Qe,u,Ye,Ze,Xe,Je,et,tt,e,rt,at,nt,it,ot,lt,st,ct,dt,ut,pt,ft,f,m,mt,ht,vt,gt,yt,bt,wt,kt,_t,xt,St,Ct,At,Mt,Et,Pt,Lt,Dt,Bt,Nt,Ft,Tt,It,jt,$t,Rt,zt,qt,Ot,Ut,h,Wt,Ht,Kt,Vt,Gt,Qt,Yt,Zt,Xt,Jt,er,tr,rr,ar,nr,ir,or,lr,sr,cr,dr,ur,pr,fr,mr,hr,vr,gr,yr,br,wr,kr,_r,xr,Sr,Cr,Ar,Mr,Er,Pr,Lr,Dr,Br,g,y,b,w,x,S,C,Nr,Fr,Tr,Ir,jr,$r,Rr,zr,qr,Or,Ur,Wr,Hr,Kr,Vr,Gr,Qr,Yr,Zr,Xr,Jr,ea,ta,ra,aa,na;function A(e,t,r){e=document.createElement(e);return t&&(e.className=t),null!=r&&(e.textContent=r),e}function ia(t,r){let a=null;var e=(...e)=>{null!==a&&clearTimeout(a),a=setTimeout(()=>{a=null,t(...e)},r)};return e.cancel=()=>{null!==a&&(clearTimeout(a),a=null)},e}function oa(e){var e=String(e??"").trim(),e=/^#([0-9a-f]{6})$/i.exec(e);return e?[(e=parseInt(e[1],16))>>16&255,e>>8&255,255&e]:null}function la(e,t){e=oa(e);return e?`rgba(${e[0]}, ${e[1]}, ${e[2]}, ${t})`:`rgba(255, 255, 255, ${t})`}function sa(e){var t,r,e=oa(e);return e?([e,t,r]=e.map(e=>{e/=255;return e<=.03928?e/12.92:((.055+e)/1.055)**2.4}),.2126*e+.7152*t+.0722*r):0}function ca(e,t){var e=sa(e),t=sa(t),[t,e]=t<=e?[e,t]:[t,e];return(t+.05)/(e+.05)}function da(e){var t,e=r[String(e??"").toUpperCase()];return e?(t=ca($,t=e)>=ca(R,t)?$:R,{fill:e,ink:t,contrast:ca(t,e),tint:la(e,.16),edge:la(e,.45)}):null}function ua(){{let e=document.getElementById(t);e||((e=document.createElement("style")).id=t,document.head.appendChild(e)),e.textContent=`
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
    --crate-z-drawer: 2147482900;
    --crate-z-popover: 2147483000;
  }
`+`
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
`}let e=document.getElementById(z);e||((e=document.createElement("style")).id=z,document.head.appendChild(e)),e.textContent=`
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
  `}function pa(){K+=1}function fa(e){e=Math.round(Number(e));return Number.isFinite(e)?Math.min(U,Math.max(O,e)):s.columnWidth}function ma(){let e=null;try{e=JSON.parse(Spicetify?.LocalStorage?.get?.(q)||"null")}catch{e=null}var t,r=(e=>{var t,r={...s};if(e&&"object"==typeof e&&!Array.isArray(e))for(var a of Object.keys(s))a in e&&("boolean"==(t=typeof s[a])?"boolean"==typeof e[a]&&(r[a]=e[a]):"string"==t&&"string"!=typeof e[a]||(r[a]=e[a]));return r.columnWidth=fa(r.columnWidth),r.endpoint=String(r.endpoint||"").trim().replace(/\/+$/,""),r.token=String(r.token||"").trim(),W.has(r.chipStyle)||(r.chipStyle=s.chipStyle),H.has(r.downloadFormat)||(r.downloadFormat=s.downloadFormat),r})(e);for(t of Object.keys(k))delete k[t];Object.assign(k,r),pa()}function ha(){pa();try{Spicetify?.LocalStorage?.set?.(q,JSON.stringify(k))}catch(e){console.warn("Diaton: failed to persist config",e)}}function va({keepBridge:e=!0}={}){var t,e=e?Object.fromEntries(V.map(e=>[e,k[e]])):{};for(t of Object.keys(k))delete k[t];Object.assign(k,s,e),ha()}function ga(){return!k.endpoint||Boolean(k.token)}function M(e){var t,e=/^(\d{1,2})([AB])$/i.exec(String(e??"").trim());return!e||(t=Number(e[1]))<1||12<t?null:""+t+e[2].toUpperCase()}function ya(e){return Number.isInteger(e)&&0!==e?e<0?"♭".repeat(Math.abs(e)):"♯".repeat(e):""}function ba(e,t){return Number.isInteger(e)&&0<=e&&e<=11&&(t===a||t===Q)}function E(e,t){return ba(e,t)?(7*e+(t===a?4:7))%12+1+(t===a?"A":"B"):null}function wa(e){var e=M(e);return e?{key:(parseInt(e,10)-1-((e=e.endsWith("A")?a:Q)===a?4:7)+12)%12*7%12,mode:e}:null}function ka(e){var e=M(e);return e?(e=ee[e])[0]+ya(e[1]):null}function _a(e){return 2===e?" (double-time)":.5===e?" (half-time)":""}function xa(e,t){var e=E(e,t);return(e=e&&ka(e))?e+(t===a?"m":""):G}function Sa(e){var t;return!Number.isFinite(e)||e<=0||(t=Math.round(e))<=0?{bpm:null,alternate:null}:120<=t?{bpm:t,alternate:{bpm:Math.round(e/2),label:"half-time"}}:t<90?{bpm:t,alternate:{bpm:Math.round(2*e),label:"double-time"}}:{bpm:t,alternate:null}}function Ca(e){e=M(e);if(!e)return[];var[t,r]=ee[e],e=e.endsWith("A")?X:J;let a=(Z[t]+r+12)%12,n=Y.indexOf(t);return e.map((e,t)=>{t=Y[(n+t)%7];let r=(((a+e)%12-Z[t])%12+12)%12;return 6<r&&(r-=12),t+ya(r)})}function Aa(e){var t,r,a,e=M(e);return e?(t=parseInt(e,10),r=e.slice(-1),{adjacent:[""+(a=e=>(e-1+12)%12+1)(t-1)+r,""+a(t+1)+r],relative:(e=M(e=e))?""+parseInt(e,10)+(e.endsWith("A")?"B":"A"):null,energy:""+a(t+2)+r}):null}function Ma(e){var t,r,e=M(e);return e?(t=wa(e),r=Aa(e),{code:e,tonic:ka(e),mode:t.mode===a?"minor":"major",name:xa(t.key,t.mode),notes:Ca(e),relative:r.relative,compatible:[r.adjacent[0],e,r.adjacent[1],r.relative],energy:r.energy}):null}function Ea(n,i,e=n.length){var o=Math.min(e,n.length);if(!(i<0||o<=i)){let e=0,t=0,r=0,a=0;for(;i<o&&a<10;){var l=n[i++];if(r<28?e|=(127&l)<<r:28===r?(e|=(15&l)<<28,t|=(112&l)>>>4):t|=(127&l)<<r-32,r+=7,a+=1,0==(128&l))return[4294967296*(t>>>0)+(e>>>0),i]}}return[0,o]}function Pa(a,n,e=a.length){var i=Math.min(e,a.length);if(!(n<0||i<=n)){let e=0,t=0,r=0;for(;n<i&&r<10;){var o=a[n++];if(t<32&&(e|=(127&o)<<t),t+=7,r+=1,0==(128&o))return[0|e,n]}}return[0,i]}function La(e){return e>>>1^-(1&e)}function Da(e,t,r=e.length){r=Math.min(r,e.length);return t<0||r<t+8?[NaN,r]:[new DataView(e.buffer,e.byteOffset+t,8).getFloat64(0,!0),t+8]}function Ba(e,t,r=e.length){r=Math.min(r,e.length);return t<0||r<t+4?[NaN,r]:[new DataView(e.buffer,e.byteOffset+t,4).getFloat32(0,!0),t+4]}function P(e,t,r=e.length){var r=Math.min(r,e.length),[t,a]=Ea(e,t,r);return r<=a||!Number.isFinite(t)||t<=0?[a,a,a]:[a,a=Math.min(a+t,r),a]}function Na(e,t,r=e.length){var[t,r,a]=P(e,t,r);return r<=t?["",a]:[ae.decode(e.subarray(t,r)),a]}function Fa(e,t,r,a=e.length){a=Math.min(a,e.length);return a<=t?a:r===ne?Ea(e,t,a)[1]:r===ie?Math.min(t+8,a):r===p?P(e,t,a)[2]:r===oe?Math.min(t+4,a):a}function L(t,e,r,a){var n=Math.min(r,t.length);let i=Math.max(0,e);for(;i<n;){var o=i,[l,s]=Ea(t,i,n);if(s<=o||0===l)break;var c=l>>>3,l=7&l;if(0==c)break;let e=a(c,l,s,n);if(null==e&&(e=Fa(t,s,l,n)),!Number.isFinite(e)||e<=o)break;i=Math.min(e,n)}}function Ta(t,r){let e=Math.floor(t);if(!Number.isFinite(e)||e<0){let e=BigInt.asUintN(64,BigInt(Math.trunc(t||0)));for(;0x80n<=e;)r.push(Number(0x7fn&e|0x80n)),e>>=7n;void r.push(Number(e))}else{for(;128<=e;)r.push(127&e|128),e=Math.floor(e/128);r.push(127&e)}}function Ia(e,t,r){Ta(e<<3|t,r)}function ja(e,t,r){Ia(e,p,r),Ta(t.length,r);for(let e=0;e<t.length;e+=1)r.push(t[e])}function $a(e,t,r){null!=t&&ja(e,re.encode(String(t)),r)}function Ra(e,t,r){var a=[];t(a),ja(e,a,r)}function za(n,e,t){let i=null;return L(n,e,t,(e,t,r,a)=>{if(6===e&&t===p)return[e,t,r]=P(n,r,a),i=((n,e,t)=>{let i=0,o=1,l=1;return L(n,e,t,(e,t,r,a)=>{if(t===ne&&(1===e||2===e||3===e))return[t,r]=Ea(n,r,a),a=La(t),1===e?i=a:2===e?o=a:3===e&&(l=a),r}),{year:i,month:o,day:l}})(n,e,t),r}),i}function qa(l,e,t){let s=null,c=null,d=null,u=null;return L(l,e,t,(e,t,r,a)=>{var n,i,o;return 3===e&&t===p?([n,i,o]=P(l,r,a),c=za(l,n,i),o):7===e&&t===ne?([n,i]=Ea(l,r,a),0<(o=La(n))&&(d=o),i):8===e&&t===ne?([n,o]=Ea(l,r,a),0<=(i=La(n))&&(s=i),o):10===e&&t===p?([n,i,o]=P(l,r,a),"isrc"===(e=((o,e,t)=>{let l="",s="";return L(o,e,t,(e,t,r,a)=>{var n,i;return t===p&&1===e?([n,i]=Na(o,r,a),l=n,i):t===p&&2===e?([n,i]=Na(o,r,a),s=n,i):void 0}),{type:l,id:s}})(l,n,i)).type.toLowerCase()&&e.id.trim()&&(u=e.id.trim()),o):void 0}),{popularity:s,releaseDate:c,durationMs:d,isrc:u}}function Oa(o,e,t){let l="",s=null;return L(o,e,t,(e,t,r,a)=>{var n,i;return 2===e&&t===p?([n,i]=Na(o,r,a),l=n,i):3===e&&t===p?([n,i,e]=P(o,r,a),s=((n,e,t)=>{let i=null;return L(n,e,t,(e,t,r,a)=>{if(2===e&&t===p)return[e,t,r]=P(n,r,a),i={start:e,end:t},r}),i})(o,n,i),e):void 0}),l&&s&&(t="spotify"===(e=l.split(":"))[0]&&e[2]?e[2]:null)?{entityUri:l,id:t,start:s.start,end:s.end}:null}function Ua(c){if(!(c instanceof Uint8Array)||0===c.length)return[];let d=[];return L(c,0,c.length,(e,t,r,a)=>{var n,i,o,l,s;return 2===e&&t===p?([o,l,s]=P(c,r,a),n=c,o=o,l=l,i=d,L(n,o,l,(e,t,r,a)=>{if(3===e&&t===p)return[e,t,r]=P(n,r,a),(a=Oa(n,e,t))&&i.push(a),r}),s):3===e&&t===p?([o,l,s]=P(c,r,a),(e=Oa(c,o,l))&&d.push(e),s):void 0}),d}function Wa(e){return"number"==typeof e&&Number.isFinite(e)?Math.round(100*e):null}function Ha(e){return null!=e&&(e=String(e).trim().split("-")[0],/^\d{4}$/.test(e))?e:""}function Ka(e){return Boolean(e&&"none"===e.source)}function Va(e,t=Date.now()){return Ka(e)&&(!Number.isFinite(e.fetchedAt)||t-e.fetchedAt>=se)}function Ga(e,t,r){for(e.has(t)&&e.delete(t),e.set(t,r);e.size>pe;){var a=e.keys().next().value;if(void 0===a)break;e.delete(a)}}function Qa(e,t){var r;if(e.has(t))return r=e.get(t),e.delete(t),e.set(t,r),r}function Ya(e,t={}){if(e)return t={v:le,source:"none",fetchedAt:Number.isFinite(t.fetchedAt)?t.fetchedAt:Date.now(),popularity:t.popularity,release_date:t.release_date??"",isrc:t.isrc??null,duration_ms:t.duration_ms??null},Ga(fe,e,t),t}function Za(e,t=Date.now()){var r=Qa(fe,e);return r?Va(r,t)?(fe.delete(e),null):r:null}function Xa(e,t=Date.now()){return null!==Za(e,t)}function Ja(a,n,i){return new Promise((t,r)=>{if("undefined"==typeof indexedDB)r(new Error("IndexedDB unavailable"));else{let e;try{e=null==n?indexedDB.open(a):indexedDB.open(a,n)}catch(e){return void r(e)}i&&(e.onupgradeneeded=e=>{try{i(e.target.result,e)}catch(e){r(e)}}),e.onsuccess=e=>t(e.target.result),e.onerror=e=>r(e?.target?.error||e),e.onblocked=()=>r(new Error("IndexedDB open blocked for "+a))}})}async function en(){if("undefined"==typeof indexedDB)return null;if(v.db)return v.db;try{return await v.init(),v.db}catch{return null}}async function tn(){var e="dj-info-tracks",t=Spicetify?.LocalStorage?.get?.(e);if(!t)return 0;try{var r=JSON.parse(t),a=Object.entries(r).map(([e,t])=>({id:e,val:(e=>{if("string"!=typeof e)return e&&"object"==typeof e?{...r=e,release_date:Ha(r.release_date)}:null;{let t=e.split(",");var r=e=>""===t[e]||null==t[e]?null:Number(t[e]);return{key:r(0),mode:r(1),tempo:r(2),energy:r(3),danceability:r(4),popularity:r(5),release_date:Ha(t[6])}}})(t)})).filter(e=>null!==e.val);return 0<a.length&&!await v.setMany(a)?0:(Spicetify?.LocalStorage?.remove?.(e),a.length)}catch(e){return console.error("Diaton: local storage migration failed",e),0}}function rn(){{var e;for(e of["dj-info-config","tiddl-dl-config"])try{null!=Spicetify?.LocalStorage?.get?.(e)&&Spicetify.LocalStorage.remove(e)}catch{}let t=void 0!==globalThis.localStorage&&"function"==typeof globalThis.localStorage.key?globalThis.localStorage:"function"==typeof Spicetify?.LocalStorage?.key?Spicetify.LocalStorage:null;if(t&&Number.isFinite(t.length)){var r=[];for(let e=0;e<t.length;e+=1){var a=t.key(e);"string"==typeof a&&a.startsWith("djinfo-")&&"dj-info-tracks"!==a&&r.push(a)}r.forEach(e=>{try{Spicetify?.LocalStorage?.remove?.(e),t.removeItem?.(e)}catch{}})}}v.init().then(()=>(async()=>{if("undefined"==typeof indexedDB)return 0;if(!await en())return 0;if((await v.getMeta(de))?.done)return 0;if("function"==typeof indexedDB.databases)try{if(!(await indexedDB.databases()).some(e=>e?.name===ce))return await v.setMeta(de,{done:!0,migratedAt:Date.now(),count:0}),0}catch{}let a=null;try{if(!(a=await Ja(ce,void 0)).objectStoreNames.contains(c)){a.close(),a=null;try{indexedDB.deleteDatabase?.(ce)}catch{}return await v.setMeta(de,{done:!0,migratedAt:Date.now(),count:0}),0}var e=(await new Promise((e,t)=>{let r=a.transaction([c],"readonly").objectStore(c).getAll();r.onsuccess=()=>e(r.result||[]),r.onerror=e=>t(e?.target?.error||e)})).filter(e=>e&&e.id&&e.val).map(e=>({id:e.id,val:e.val}));if(0<e.length)if(!await v.setMany(e))return 0;return await v.setMeta(de,{done:!0,migratedAt:Date.now(),count:e.length}),e.length}catch(e){return console.warn("Diaton: legacy IndexedDB migration failed",e),0}finally{try{a?.close?.()}catch{}}})()).then(()=>tn()).catch(e=>{console.warn("Diaton: track DB initialization completed in memory-only mode",e)})}function an({country:t="US",catalogue:r="premium",taskId:a,entityUris:e=[],extensionKind:n}){var i=[];Ra(1,e=>{t&&$a(1,t,e),r&&$a(2,r,e),a&&0<a.length&&ja(3,a,e)},i);for(let t of e)Ra(2,e=>{$a(1,t,e),Ra(2,e=>{var t;t=n,Ia(1,ne,e=e),Ta(t>>>0,e)},e)},i);return Uint8Array.from(i)}function nn(e){var t;return e?(t=Number(e),Number.isFinite(t)&&0<=t?1e3*t:(t=Date.parse(e),Number.isFinite(t)?Math.max(0,t-Date.now()):null)):null}function D(e,t=ge){var r="undefined"!=typeof AbortSignal&&"function"==typeof AbortSignal.timeout?AbortSignal.timeout(t):null;if(!e&&r)return{signal:r,cleanup:()=>{}};if(e&&r&&"function"==typeof AbortSignal.any)return{signal:AbortSignal.any([e,r]),cleanup:()=>{}};let a=new AbortController,n=setTimeout(()=>a.abort(new DOMException("Timeout","TimeoutError")),t),i=()=>a.abort(e.reason);return e&&(e.aborted?(clearTimeout(n),a.abort(e.reason)):e.addEventListener("abort",i,{once:!0})),{signal:a.signal,cleanup:()=>{clearTimeout(n),e&&e.removeEventListener("abort",i)}}}function on(e={}){var t=Spicetify?.Platform?.AuthorizationAPI?.getState?.()?.token?.accessToken;if(t)return t={Authorization:"Bearer "+t,...e},Spicetify?.Platform?.version&&(t["Spotify-App-Version"]=Spicetify.Platform.version),Spicetify?.Platform?.PlatformData?.app_platform&&(t["App-Platform"]=Spicetify.Platform.PlatformData.app_platform),t;throw(e=new Error("Diaton: missing Spotify access token")).code="NO_TOKEN",e}async function ln(e,t,{signal:r,timeoutMs:a=ge}={}){if(Date.now()<be)throw(n=new Error(`extended-metadata (kind ${t}) skipped: rate-limited, retrying later`)).status=429,n.code="RATE_LIMITED",n.retryAfterMs=be-Date.now(),n;var n=new Uint8Array(16),n=(globalThis.crypto?.getRandomValues&&globalThis.crypto.getRandomValues(n),an({country:we,catalogue:ke,taskId:n,entityUris:e,extensionKind:t})),{signal:e,cleanup:r}=D(r,a);try{var i,o,l=await fetch(ve,{method:"POST",body:n,headers:on({"Content-Type":"application/protobuf"}),signal:e});if(l.ok)return new Uint8Array(await l.arrayBuffer());throw(i=new Error(`extended-metadata (kind ${t}) failed with HTTP `+l.status)).status=l.status,i.retryAfterMs=nn(l.headers?.get?.("retry-after")),429===l.status&&(o=Math.max(i.retryAfterMs||0,ye),be=Math.max(be,Date.now()+o)),i}finally{r()}}function sn(o,e,t){let l="",s=null,c=null;return L(o,e,t,(e,t,r,a)=>{var n,i;return 1===e&&t===p?([n,i]=Na(o,r,a),l=n,i):2===e&&t===ne?([n,i]=Pa(o,r,a),s=n,i):3===e&&t===p?([n,i,e]=P(o,r,a),c=((o,e,t)=>{let l="",s="";return L(o,e,t,(e,t,r,a)=>{var n,i;return 1===e&&t===p?([n,i]=Na(o,r,a),l=n,i):2===e&&t===p?([n,i]=Na(o,r,a),s=n,i):void 0}),{value:l,color:s}})(o,n,i),e):void 0}),{key:l,mode:s,camelot:c}}function cn(e){var t,r,a;return e?(t=wa(e.key?.camelot?.value),a=e.key?.key,a=String(a??"").trim().replace(/♯/g,"#").replace(/♭/g,"b"),r=(a=/^([A-Ga-g])([#bB]?)(?:-?\d+)?$/.exec(a))?(r=a[1].toUpperCase(),a="B"===a[2]?"b":a[2],te[r+a]??null):null,a=0===e.key?.mode||1===e.key?.mode?e.key.mode:null,null!==r&&null!==a?{key:r,mode:a}:t||null):null}function dn(e){var t,r=[];for(t of Ua(e)){var a=((o,e,t)=>{let l=null,s=null;return L(o,e,t,(e,t,r,a)=>{var n,i;return 1===e&&t===ie?([n,i]=Da(o,r,a),Number.isFinite(n)&&0<n&&(l=n),i):1===e&&t===oe?([n,i]=Ba(o,r,a),Number.isFinite(n)&&0<n&&(l=n),i):2===e&&t===p?([n,i,e]=P(o,r,a),s=sn(o,n,i),e):void 0}),{bpm:l,key:s}})(e,t.start,t.end),n=Number.isFinite(a.bpm)&&0<a.bpm?a.bpm:null,a=cn(a);null===n&&!a||r.push({id:t.id,tempo:n,key:a?.key??null,mode:a?.mode??null,source:"attributes"})}return r}async function un(t,{signal:r}={}){var a=[],n=new Set;if(t?.length)for(let e=0;e<t.length;e+=xe){var i=t.slice(e,e+xe);if(r?.aborted)for(var o of i)n.add(o);else try{var l=await ln(i.map(e=>"spotify:track:"+e),_e,{signal:r});a.push(...dn(l))}catch(e){for(var s of i)n.add(s);"AbortError"!==e?.name&&"RATE_LIMITED"!==e?.code&&console.warn("Diaton: audio attributes fallback failed",e)}}return{entries:a,failedIds:n}}async function pn(t,{signal:e}={}){var r;return t?([e,r]=[[t],e],(await(await un(e,{signal:r})).entries).find(e=>e.id===t)??null):null}async function fn(e){await v.setMany(e)||Ne||(Ne=!0,console.warn("Diaton: could not save track data to IndexedDB; it is kept in memory for this session only"))}function mn(){return De===Number.POSITIVE_INFINITY}function hn(e){return Boolean(e&&Number.isInteger(e.key)&&0<=e.key&&e.key<=11&&(0===e.mode||1===e.mode))}function vn(e){return Boolean(e&&"number"==typeof e.tempo&&Number.isFinite(e.tempo)&&0<e.tempo)}async function gn(o,{signal:t}={}){if(t?.aborted)return{features:[],answered:!1};if(Date.now()<De)return{features:[],answered:mn()};try{var r=await(async(e,{signal:t})=>{var{signal:t,cleanup:r}=D(t,Ce);try{var a,n=await fetch(e,{headers:on({Accept:"application/json"}),signal:t});if(n.ok)return n.json();throw(a=new Error(`GET ${e} failed with `+n.status)).status=n.status,a.retryAfterMs=nn(n.headers?.get?.("retry-after")),a}finally{r()}})("https://spclient.wg.spotify.com/audio-attributes/v1/audio-features?ids="+o.join(","),{signal:t});return Array.isArray(r?.audio_features)?{features:r.audio_features.map((e,t)=>{t=o[t];if(!e||e.error)return null;var r=e.audio_features?.[0]??e;if(!r||r.error)return null;var e="number"==typeof r.tempo&&Number.isFinite(r.tempo)&&0<r.tempo,a=Number.isInteger(r.key)&&0<=r.key&&(0===r.mode||1===r.mode);if(!e&&!a&&null==r.tempo)return null;var n,i={id:r.id??t};for(n of Te)i[n]=r[n];return i}),answered:!0}:{features:[],answered:!0}}catch(e){if("AbortError"!==e?.name){if(Le.has(e?.status))return t=e.status,r=e.retryAfterMs,De=429===t?(r=Math.max(r||Ae,Me),Math.max(De,Date.now()+r)):401===t?Math.max(De,Date.now()+Ee):Number.POSITIVE_INFINITY,console.warn(`Diaton: audio-features returned ${e.status}; switching to AUDIO_ATTRIBUTES_V2`),{features:[],answered:mn()};console.warn("Diaton: batch audio features request failed:",e)}return{features:[],answered:!1}}}async function yn(e,{signal:t}={}){if(!e?.length)return[];var r,a=[];for(r of Fe(e,Se)){if(t?.aborted)break;var n=await ln(r.map(e=>"spotify:track:"+e),he.TRACK_V4,{signal:t});a.push(...(e=>{var t,r=[];for(t of Ua(e)){var a=qa(e,t.start,t.end),n=a.releaseDate,n=n&&0<n.year?`${n.year}-${String(n.month||1).padStart(2,"0")}-`+String(n.day||1).padStart(2,"0"):"";r.push({id:t.id,popularity:a.popularity??0,release_date:n,isrc:a.isrc,duration_ms:a.durationMs})}return r})(n))}return a}function bn(e,t=Date.now()){return e&&!Ka(e)&&(!e.partial||t-e.fetchedAt<Pe)&&le<=e.v&&("audio-features"===e.source||"audio-attributes-v2"===e.source)}function wn(e,t,r,a,n,i){t=t&&!Ka(t)?t:null;let o;r?(hn(o=ue.fromQueries(r,n??{}))&&(o.keySource="features"),vn(o)&&(o.tempoSource="features")):o=t?{...t,v:le,fetchedAt:i}:{v:le,source:"none",fetchedAt:i,key:-1,mode:-1,tempo:null,energy:null,danceability:null,acousticness:null,instrumentalness:null,liveness:null,loudness:null,speechiness:null,valence:null,time_signature:null,popularity:void 0,release_date:"",isrc:null,duration_ms:null},!hn(o)&&hn(t)&&(o.key=t.key,o.mode=t.mode,t.keySource)&&(o.keySource=t.keySource),!vn(o)&&vn(t)&&(o.tempo=t.tempo,t.tempoSource)&&(o.tempoSource=t.tempoSource),a&&(hn(a)&&(o.key=a.key,o.mode=a.mode,o.keySource="attributes"),vn(a))&&(o.tempo=Math.round(a.tempo),o.tempoSource="attributes"),n&&(Number.isFinite(n.popularity)&&(o.popularity=n.popularity),(a=(r=n.release_date)&&(r=String(r).trim().split("-")[0],/^\d{4}$/.test(r))?r:"")&&(o.release_date=a),n.isrc&&(o.isrc=n.isrc),Number.isFinite(n.duration_ms))&&0<n.duration_ms&&(o.duration_ms=n.duration_ms);r=hn(o),a=vn(o),r||delete o.keySource,a||delete o.tempoSource,n=r?o.keySource:o.tempoSource;return o.source=r||a?"attributes"===n||"features"!==n&&"audio-attributes-v2"===t?.source?"audio-attributes-v2":"audio-features":"none",o.v=le,o.fetchedAt=i,o}async function kn(a,{signal:n}={}){if(a.length&&!n?.aborted){let[e,t,r]=await Promise.allSettled([(async(e,{signal:t})=>{var r=[],a=new Set;if(e?.length)for(var n of Fe(e,Se)){var i=await gn(n,{signal:t});if(r.push(...i.features),!i.answered)for(var o of n)a.add(o)}return{features:r,unanswered:a}})(a,{signal:n}),yn(a,{signal:n}),un(a,{signal:n})]);if(!n?.aborted){var i=new Map;if("fulfilled"===e.status)for(var o of e.value.features)o?.id&&i.set(o.id,o);var l=new Map;if("fulfilled"===t.status&&Array.isArray(t.value))for(var s of t.value)s?.id&&l.set(s.id,s);var c=new Map;if("fulfilled"===r.status)for(var d of r.value.entries)d?.id&&c.set(d.id,d);var u="fulfilled"===t.status;if(!n?.aborted){var p,f=Date.now(),m=[];for(p of a){var h,v=wn(0,_[p],i.get(p)??null,c.get(p)??null,l.get(p)??null,f),g=(g=p,"fulfilled"===e.status&&!e.value.unanswered.has(g)&&(g=p,"fulfilled"===r.status)&&!r.value.failedIds.has(g));"none"===v.source?g&&(h=Ya(p,v),m.push({id:p,val:h})):(g&&u?delete v.partial:v.partial=!0,_[p]=v,m.push({id:p,val:v}))}0<m.length&&await fn(m)}}}}async function _n(e,{signal:a}={}){if(!e?.length)return[];var t=Array.from(new Set(e.filter(Boolean)));let r=Date.now();var n=t.filter(e=>!bn(_[e])&&!Za(e,r)&&!Be.has(e));if(0<n.length&&!a?.aborted){var i,o=[];for(i of await v.getMany(n))Ka(i.val)?Va(i.val,r)?o.push(i.id):Ya(i.id,i.val):!bn(i.val)&&_[i.id]||(_[i.id]=i.val);0<o.length&&await v.deleteMany(o)}var l,s,c=[],d=[],u=[];for(l of t)bn(_[l])||Za(l,r)||((s=Be.get(l))?(c.push(s),u):d).push(l);n=t=>{var e,r=(async()=>{try{await kn(t,{signal:a})}catch(e){"AbortError"!==e?.name&&console.error("Diaton: Error fetching batch track info:",e)}finally{for(var e of t)Be.delete(e)}})();for(e of t)Be.set(e,r);return r};if(0<d.length&&!a?.aborted&&c.push(n(d)),0<c.length&&await Promise.allSettled(c),0<u.length&&!a?.aborted){var p,f=Date.now(),m=new Set,h=[];for(p of u)bn(_[p])||Za(p,f)||(Be.has(p)?m.add(Be.get(p)):h.push(p));0<h.length&&m.add(n(h)),0<m.size&&await Promise.allSettled([...m])}return e.map(e=>_[e]??null)}async function xn(e,{signal:t}={}){return e?bn(_[e])?_[e]:Za(e)?null:([e]=await _n([e],{signal:t}),e??null):null}function Sn(e){e=M(e);return e?{number:parseInt(e,10),letter:e.slice(-1)}:null}function Cn(e){return e&&"object"==typeof e?M(e.camelot)??E(e.key,e.mode):null}function An(e){return"number"==typeof e&&Number.isFinite(e)&&0<e}function Mn(e,t){if(!An(e)||!An(t))return null;let r=1,a=t/e,n=Math.abs(Math.log2(a));for(var i of Ie){var o=t*i/e,l=Math.abs(Math.log2(o));l<n-1e-12&&(n=l,r=i,a=o)}return{factor:r,ratio:a,pitchPct:100*(a-1)}}function En(e,t){e=Mn(e,t);return e?e.pitchPct:null}function Pn(e,t){e=(e=M(e=e))?[e,...(e=Aa(e)).adjacent,e.relative,e.energy]:[],t=M(t);return 0!==e.length&&t&&e.includes(t)}function Ln(e,t,r){return"A"===e.letter&&"B"===t.letter&&3===r||"B"===e.letter&&"A"===t.letter&&9===r}function Dn(e,t){var r,a,n,e=Sn(e),t=Sn(t);return e&&t?(r=(t.number-e.number+12)%12,a=Math.min(r,12-r),n=e.letter===t.letter,0===a&&n?1:0===a?.9:n&&1===a?.85:n&&2===a?.7:n||1!==a?Ln(e,t,r)?.55:n||2!==a?n&&7==r?.35:3===a?.3:4===a?.22:5===a?.18:.1:.45:.6):0}function Bn(e,t){e=e?.time_signature??e?.timeSignature,t=t?.time_signature??t?.timeSignature;return"number"==typeof e&&Number.isFinite(e)&&0<e&&"number"==typeof t&&Number.isFinite(t)&&0<t&&Math.round(e)!==Math.round(t)}function Nn(e,t,{pitchWindow:r=6,maxPitch:a=10,bias:n="steady"}={}){var i=Cn(e),o=Cn(t),i=Math.min(1,Dn(i,o)+(i=i,o=o,"build"!==(l=n)&&"cooldown"!==l||(i=Sn(i),o=Sn(o),!i)||!o||i.letter!==o.letter||(o=(o.number-i.number+12)%12,("build"!==l||1!=o&&2!=o&&7!=o)&&("cooldown"!==l||11!=o&&10!=o))?0:.04)),l=((e,t,{pitchWindow:r=6,maxPitch:a=10})=>{if(!(e=Mn(e,t)))return.5;t=Math.abs(e.pitchPct);let n=0;return t<=r?n=1-t/r*.65:t<a&&(n=.35*(1-(t-r)/(a-r))),1!==e.factor&&(n*=je),Math.max(0,Math.min(1,n))})(e?.tempo,t?.tempo,{pitchWindow:r,maxPitch:a}),n=(o=e?.energy,r=t?.energy,a=n,"number"==typeof o&&Number.isFinite(o)&&"number"==typeof r&&Number.isFinite(r)?(r=r-o,"build"===a?Math.max(0,1-Math.abs(r-10)/100):"cooldown"===a?Math.max(0,1-Math.abs(10+r)/100):Math.max(0,1-Math.abs(r)/100)):.5);let s=i*Re.key+l*Re.tempo+n*Re.energy;return s=Bn(e,t)?Math.max(0,s-$e):s}function Fn(e,t){var r,a,e=Sn(e),t=Sn(t);return e&&t?(r=(t.number-e.number+12)%12,a=e.letter===t.letter,0==r&&a?"same key":0==r?"relative":a&&1==r?"+1":a&&11==r?"−1":a&&2==r?"+2 energy":a&&10==r?"−2 energy":a||1!=r?a||11!=r?Ln(e,t,r)?"mood switch":a&&7==r?"semitone boost (+7)":(t=(0<(e=r<=6?r:r-12)?"+":"−")+Math.abs(e),a?t+" steps":"diagonal "+t):"diagonal −1":"diagonal +1"):"unknown key"}function Tn(e,t){var r,a=Cn(e),n=Cn(t),i=Fn(a,n),o=Mn(e?.tempo,t?.tempo),l=o?Math.round(10*o.pitchPct)/10:null,s=o?o.factor:null,c=Nn(e,t);let d,u=null;a&&n?(p=Dn(a,n),r=o?Math.abs(o.pitchPct):0,(f=Bn(e,t))||p<.45||null!==o&&8<r?(d="clash",u=f?"meter":p<.45?"key":"tempo"):d=Pn(a,n)&&(null===o||r<=6)?"great":"ok"):d="unknown";var p,f=[i];return null!==l&&(p=_a(s),f.push((0<l?"+":"")+l+"%"+p)),Bn(e,t)&&(a=Math.round(e.time_signature??e.timeSignature),n=Math.round(t.time_signature??t.timeSignature),f.push(a+`/4→${n}/4`)),{level:d,reason:u,score:c,move:i,pitchPct:l,tempoFactor:s,summary:f.join(" · ")}}function In(e){return e?"clash"===e.level?qe[e.reason]||ze.clash:ze[e.level]||"":""}function jn(e){if(e?.aborted)throw e.reason??new DOMException("Aborted","AbortError")}function $n(e,t=""){var r,a,e=e?.track??e,n=e?.uri;return"string"==typeof n&&n.startsWith("spotify:track:")?(r=Array.isArray(e.artists)?e.artists.map(e=>e?.name).filter(Boolean).join(", "):e.artist||"",a=e.duration?.milliseconds??(Number.isFinite(e.duration_ms)?e.duration_ms:null),{uri:n,id:n.split(":")[2],title:e.name??e.title??"",artist:r,album:e.album?.name??t??"",duration_ms:Number.isFinite(a)&&0<a?a:null}):null}async function Rn(t,{signal:r}={}){var a=[];let n=0,i=null;for(let e=0;e<We;e+=1){jn(r);var o=await t(n,Ue),l=(jn(r),o?.items??[]);if(!Array.isArray(l)||0===l.length)break;var s=l.slice(0,He).map(e=>(e?.track??e)?.uri??null);if(0===e)i={length:l.length,head:s};else if(l.length===i.length&&s.some(Boolean)&&s.every((e,t)=>e===i.head[t]))break;a.push(...l),n+=l.length;s=Number.isFinite(o?.totalLength)?o.totalLength:Number.isFinite(o?.total)?o.total:null;if(null!=s){if(n>=s)break}else if(l.length<Ue)break}return a}async function zn({onProgress:t,signal:a}={}){jn(a);var e=Spicetify.Platform.History.location.pathname;if(Ke?.key===e)return Ke.tracks;let r=[];try{r=await(async(e,{signal:a})=>{let n=Spicetify.Platform;var[,r,i]=e.split("/");if("playlist"===r&&i){let r="spotify:playlist:"+i;if(n.PlaylistAPI?.getContents)return(await Rn(async(e,t)=>{e=await n.PlaylistAPI.getContents(r,{offset:e,limit:t});return{items:e?.items??[],totalLength:e?.totalLength??e?.total}},{signal:a})).map(e=>$n(e)).filter(Boolean);if(n.PlaylistAPI?.getPlaylist)return(await Rn(async(e,t)=>{e=await n.PlaylistAPI.getPlaylist(r,{offset:e,limit:t}),t=e?.contents??e;return{items:t?.items??[],totalLength:t?.totalLength??t?.total}},{signal:a})).map(e=>$n(e)).filter(Boolean)}if("album"===r&&i&&n.AlbumAPI?.getAlbum){jn(a);r=await n.AlbumAPI.getAlbum("spotify:album:"+i);jn(a);let t=r?.name??"";return(r?.tracks?.items??r?.discs?.flatMap(e=>e.tracks?.items??[])??[]).map(e=>$n(e,t)).filter(Boolean)}if("/collection/tracks"===e){let r=n.LibraryAPI??n.CollectionAPI;if(r?.getTracks)return(await Rn(async(e,t)=>{e=await r.getTracks({offset:e,limit:t});return Array.isArray(e)?{items:e,totalLength:e.length}:{items:e?.items??[],totalLength:e?.totalLength??e?.total}},{signal:a})).map(e=>$n(e)).filter(Boolean)}return[]})(e,{signal:a})}catch(e){if("AbortError"===e?.name||a?.aborted)throw e;console.warn("Diaton: could not read the full list, using rendered rows",e)}jn(a);var n,i=0===r.length;i&&(r=(()=>{if("undefined"==typeof document)return[];var e,t=new Set,r=[];for(e of document.querySelectorAll("[data-crate-uri]")){var a,n=e.dataset.crateUri;n&&!t.has(n)&&(t.add(n),a=e.querySelector('a[href*="/track/"]'),r.push({uri:n,id:n.split(":")[2],title:a?.textContent?.trim()||n,artist:"",album:"",duration_ms:null}))}return r})());let o=new Set,l=(r=r.filter(e=>!o.has(e.uri)&&o.add(e.uri)),new Map);for(n of r){var s=_[n.id];s&&l.set(n.id,s)}var c=r.map(e=>e.id).filter(e=>!l.has(e));let d=!1;for(let e=0;e<c.length;e+=Oe){jn(a),t?.({done:e,total:c.length});var u=c.slice(e,e+Oe);try{let r=await _n(u,{signal:a});u.forEach((e,t)=>{r[t]&&l.set(e,r[t])})}catch(e){if("AbortError"===e?.name||a?.aborted)throw e;d=!0,console.warn("Diaton: metadata batch failed",e)}}jn(a),t?.({done:c.length,total:c.length});var p=r.map(e=>({...e,info:l.get(e.id)??null})),i=(Object.defineProperty(p,"renderedOnly",{value:i}),p.every(e=>e.info||Xa(e.id)));return!d&&i&&0<l.size&&(Ke={key:e,tracks:p}),p}function qn(){Ke=null}function On(e,t=e,r={}){var a=da(e),t=A("span",["crate-chip","crate-chip--"+(k.chipStyle||"filled"),a?"":"crate-chip--muted",r.small?"crate-chip--sm":""].filter(Boolean).join(" "),t),a=(a&&(t.style.setProperty("--crate-chip-hue",a.fill),t.style.setProperty("--crate-chip-ink",a.ink),t.style.setProperty("--crate-chip-tint",a.tint),t.style.setProperty("--crate-chip-edge",a.edge)),r.camelot??(r.interactive&&a?String(e).toUpperCase():""));return a&&(t.dataset.camelot=a),Number.isFinite(r.tempo)&&0<r.tempo&&(t.dataset.crateTempo=String(Math.round(r.tempo))),r.source&&(t.dataset.crateSource=String(r.source)),r.uri&&(t.dataset.crateUri=String(r.uri)),r.nowPlaying&&(t.dataset.crateNowPlaying="true"),r.interactive&&a&&(t.setAttribute("role","button"),t.tabIndex=0,t.setAttribute("aria-pressed",String(Boolean(r.pressed)))),r.ariaLabel&&t.setAttribute("aria-label",r.ariaLabel),t}function Un(e){var t,e=M(e);return e?!k.camelot&&k.key&&(t=wa(e))?xa(t.key,t.mode):e:"?"}function Wn(e,t={}){e=M(e)||"";return On(k.camelot?e:"",Un(e),t)}function Hn(e){e=Number(e);return Number.isFinite(e)&&0<e?e:null}function Kn(e){return"undefined"==typeof document||"function"!=typeof document.querySelectorAll?[]:Array.from(document.querySelectorAll(e))}function Vn(){return{code:o,tempo:l,pitchWindow:Qe,matchNowPlaying:u}}function Gn(e){if(o){if(!e||"object"!=typeof e)return!1;var t=E(e.key,e.mode);if(!t||!Pn(o,t))return!1;if(null!=l){t=En(l,e.tempo);if(null===t||Math.abs(t)>Qe)return!1}}return!0}function Qn(e,t={}){var e=e?M(e)||String(e).toUpperCase():null;u=e?(o=e,l=Hn(t.tempo),e=Number(t.pitchWindow),Qe=Number.isFinite(e)&&0<e?e:Ge,Boolean(t.matchNowPlaying)):(l=o=null,Qe=Ge,Boolean(t.keepMatchNowPlaying&&u)),ni()}function Yn(e,t=null){u?Xn():(e=e?M(e)||String(e).toUpperCase():null)&&Qn(e,{tempo:t,matchNowPlaying:!0})}function Zn(e,t=null){u&&((e=e?M(e)||String(e).toUpperCase():null)?Qn(e,{tempo:t,matchNowPlaying:!0}):(l=o=null,ni()))}function Xn({keepMatchNowPlaying:e=!1}={}){e&&u?ei():(u=!1,Qn(null))}function Jn(){for(var e of Kn(".crate-chip[data-camelot]")){var t="true"===e.dataset?.crateNowPlaying,t=u?t:Boolean(o&&!t&&e.dataset?.camelot===o);e.setAttribute?.("aria-pressed",String(t))}}function ei(){Je&&(Je.abort(),Je=null),Xe=Ze=null}function ti(){if(o){let r=[o,l,Qe,(()=>{try{return String(globalThis.Spicetify?.Platform?.History?.location?.pathname??"")}catch{return""}})()].join("|");if(r!==Ze){ei(),Ze=r;let t=new AbortController;Je=t,Promise.resolve().then(()=>zn({signal:t.signal})).then(e=>{t.signal.aborted||Ze!==r||(Je=null,Array.isArray(e)&&0!==e.length&&!e.renderedOnly&&(Xe=e.filter(e=>Gn(_[e.id]??e.info)).length,ri()))}).catch(()=>{Je===t&&(Je=null)})}}else ei()}function ri(){var e,t,r,a,n=Boolean(o||u),i=o?(e=["Diaton",Un(o)],null!=l&&e.push(`±${Qe}%`),null!=Xe&&e.push(String(Xe)),e.join(" · ")):u?"Diaton · Now Playing":"Diaton";for(t of Kn(".crateHeaderCol .crateheader"))t.textContent!==i&&(t.textContent=i);for(r of Kn(".crateHeaderCol"))n?(a=null!=l?` within ±${Qe}% of ${Math.round(l)} BPM`:"",a=o?`Showing tracks that mix with ${o}${a}${u?" (Match Now Playing)":""}. Click header or press Esc to clear.`:"Match Now Playing active — waiting for key data. Click header or press Esc to clear.",r.title!==a&&(r.title=a),r.setAttribute?.("data-filter-active","true")):(r.removeAttribute?.("title"),r.removeAttribute?.("data-filter-active"))}function ai(e){var t;e&&(o?(t=(t=(t=e.dataset?.crateUri)?t.split(":")[2]:null)?_[t]:null,e.classList?.toggle?.(Ve,!Gn(t))):e.classList?.remove?.(Ve),null===et)&&(et=setTimeout(()=>{et=null,ri(),Jn()},0))}function ni(){if(o)for(var e of Kn(tt)){var t=e.dataset?.crateUri,t=t?t.split(":")[2]:null,t=t?_[t]:null;e.classList?.toggle?.(Ve,!Gn(t))}else for(var r of Kn("."+Ve))r.classList?.remove?.(Ve);ti(),ri(),Jn()}function ii(e,{shiftKey:t=!1}={}){var r=e.dataset?.camelot;r&&(t=t?null:Hn(e.dataset?.crateTempo),"true"===e.dataset?.crateNowPlaying?Yn(r,t):(e={tempo:t},(t=(t=r)?M(t)||String(t).toUpperCase():null)?e.matchNowPlaying?Yn(t,e.tempo):(r=Hn(e.tempo),u||o!==t||l!==r?Qn(t,{...e,tempo:r,matchNowPlaying:!1}):Xn()):Xn()))}function oi(){ei(),null!==et&&(clearTimeout(et),et=null),Ye&&(Ye.abort(),Ye=null)}function li(){oi();var e=(Ye=new AbortController).signal;return document.addEventListener("click",e=>{var t,r=e.target;r instanceof Element&&(r.closest("#crate-popover")||((t=r.closest(".crate-chip[data-camelot]"))?(e.preventDefault(),e.stopPropagation(),ii(t,{shiftKey:e.shiftKey})):(o||u)&&!r.closest(".crate-header-grip")&&r.closest('.crateHeaderCol[data-filter-active="true"]')&&(e.preventDefault(),e.stopPropagation(),Xn())))},{capture:!0,signal:e}),document.addEventListener("keydown",e=>{if("Escape"===e.key&&(o||u))return"undefined"!=typeof document&&"function"==typeof document.querySelector&&Boolean(document.querySelector('#crate-popover:not([hidden]), .crate-drawer--open, .GenericModal, [role="dialog"]:not([hidden])'))?void 0:void Xn();var t;"Enter"!==e.key&&" "!==e.key||(t=e.target)instanceof Element&&(t.closest("#crate-popover")||(t=t.closest(".crate-chip[data-camelot]"))&&(e.preventDefault(),e.stopPropagation(),ii(t,{shiftKey:e.shiftKey})))},{signal:e}),oi}function si(e){var t=(e=>{if(!(e=M(e)))return[];var[t,r]=ee[e];let a=(Z[t]+r+12)%12;return(e.endsWith("A")?X:J).map(e=>(a+e)%12)})(e);let r=new Set(t),a=t[0],n=k.camelot?da(e)?.fill:null;var i,o;let l=(e,t)=>{var r,a,n=document.createElementNS("http://www.w3.org/2000/svg",e);for([r,a]of Object.entries(t))n.setAttribute(r,String(a));return n},s=l("svg",{viewBox:"0 0 140 36",class:"crate-popover__keys",role:"img","aria-label":"Scale on a keyboard: "+Ca(e).join(", ")}),c=[],d=(e,t,r)=>{e=l("circle",{cx:e,cy:t,r:r===a?3.25:2.75,class:r===a?"crate-popover__dot crate-popover__dot--tonic":"crate-popover__dot"});n&&e.setAttribute("style","fill:"+n),c.push(e)};bt.forEach((e,t)=>{s.appendChild(l("rect",{x:20*t+.5,y:.5,width:19,height:35,rx:2.5,class:r.has(e)?"crate-popover__key":"crate-popover__key crate-popover__key--off"})),r.has(e)&&d(20*t+10,29,e)});for([i,o]of wt){var u=20*o-6.5;s.appendChild(l("rect",{x:u,y:.5,width:13,height:22,rx:2,class:"crate-popover__black"})),r.has(i)&&d(6.5+u,16,i)}return c.forEach(e=>s.appendChild(e)),s}function ci(t,e,r){var a=Ma(t),n=A("button","crate-popover__move"),a=(n.type="button",a?a.tonic+" "+a.mode:t),i=(n.setAttribute("aria-label",`Show tracks that mix with ${Un(t)}, `+e),n.title="Show tracks that mix with "+Un(t),A("span","crate-popover__move-text"));return i.append(A("span","crate-popover__move-name",a),A("span","crate-popover__move-kind",e)),n.append(Wn(t,{small:!0}),i),n.addEventListener("click",e=>{e.preventDefault(),e.stopPropagation(),Qn(t,{tempo:r}),B()}),n}function di(t,r){f.textContent="";var e=Sa(r.tempo);let a=e.bpm??null;var n=A("div","crate-popover__head"),i=A("div","crate-popover__heading"),e=(i.appendChild(A("span","crate-popover__title",t.tonic+" "+t.mode)),e.bpm&&i.appendChild(A("span","crate-popover__sub",e.bpm+" BPM"+(e.alternate?` · ${e.alternate.bpm} `+e.alternate.label:""))),n.append(Wn(t.code),i),f.appendChild(n),A("div","crate-popover__scale")),i=A("div","crate-popover__notes-line"),n=(i.append(A("span","crate-popover__notes",t.notes.join("  ")),((e,t,r)=>{let a=A("button","crate-btn crate-btn--ghost crate-btn--icon");return a.type="button",a.innerHTML=e,a.title=t,a.setAttribute("aria-label",t),a.addEventListener("click",e=>{e.preventDefault(),e.stopPropagation(),r(a)}),a})(ot,"Copy notes",async e=>{try{await navigator.clipboard.writeText(t.notes.join(" ")),e.title="Copied",e.classList.add("crate-btn--done")}catch{e.title="Copy failed"}})),e.append(si(t.code),i),f.appendChild(e),Aa(t.code)),i=(f.appendChild(A("div","crate-popover__section","Mixes with")),A("div","crate-popover__moves")),e=(i.append(ci(n.adjacent[0],"−1",a),ci(n.adjacent[1],"+1",a),ci(n.relative,"relative",a),ci(n.energy,"+2 energy",a)),f.appendChild(i),A("div","crate-popover__actions")),n=A("button","crate-btn crate-btn--primary"),n=(n.type="button",n.innerHTML=st+"<span>Show matches</span>",n.addEventListener("click",e=>{e.preventDefault(),e.stopPropagation(),Qn(t.code,{tempo:a}),B()}),e.appendChild(n),r.uri&&((i=A("button","crate-btn")).type="button",i.innerHTML=ct+"<span>Build a set</span>",i.addEventListener("click",e=>{e.preventDefault(),e.stopPropagation(),B(),document.dispatchEvent(new CustomEvent("crate-open-setbuilder",{detail:{uri:r.uri}}))}),e.appendChild(i)),f.appendChild(e),A("div","crate-popover__note"));if(n.innerHTML=lt,n.appendChild(A("span","","audio-attributes-v2"===(i=r.source)||"attributes"===i?"Spotify's mixing data, as in its Mix view · still an estimate":"Spotify's older estimate · about 1 in 6 keys is wrong")),f.appendChild(n),r.uri&&r.uri.startsWith("spotify:track:")&&("audio-features"===r.source||"features"===r.source)){e=r.uri.split(":")[2];if(e){let a=(vt=new AbortController).signal,n=m;(async(e,{signal:t})=>{var r,a,n,i,o,l;return e?(r=_[e]??null,t=await pn(e,{signal:t}),a=r&&t&&hn(r)&&hn(t)?r.key===t.key&&r.mode===t.mode:null,n=r&&t&&vn(r)&&vn(t)?Math.abs(Math.round(r.tempo)-Math.round(t.tempo)):null,i=_[e],t&&i&&!Ka(i)&&(l=hn(t)&&"attributes"!==i.keySource,o=vn(t)&&"attributes"!==i.tempoSource,l||o)&&((l=wn(0,i,null,t,null,Date.now())).fetchedAt=i.fetchedAt,l.v=i.v,await fn([{id:e,val:_[e]=l}])),{id:e,cached:r,attributes:t,keyMatches:a,tempoDiff:n}):null})(e,{signal:a}).then(e=>{var t,r;a.aborted||!f||f.hidden||m!==n||e&&!1===e.keyMatches&&e.attributes&&(t=E(e.attributes.key,e.attributes.mode))&&(r=Sa(e.attributes.tempo).bpm,e=null!=e.tempoDiff&&2<=e.tempoDiff&&r?` · ${r} BPM`:"",f.appendChild(A("div","crate-popover__disagree","Spotify mixing view reads "+t+e)),ui())}).catch(()=>{})}}}function ui(){if(m&&m.isConnected){var t=m.getBoundingClientRect();if(0===t.width||0===t.height||t.bottom<0||t.top>window.innerHeight)B();else{var r=f.getBoundingClientRect();let e=t.bottom+6;e+r.height>window.innerHeight-8&&(e=Math.max(8,t.top-r.height-6));t=Math.min(Math.max(8,t.left-4),Math.max(8,window.innerWidth-r.width-8));f.style.top=Math.round(e)+"px",f.style.left=Math.round(t)+"px"}}else B()}function pi(){m&&(ht=ht||requestAnimationFrame(()=>{ht=0,m&&ui()}))}function fi(e){var t=Ma(e.dataset.camelot);t&&(clearTimeout(mt),vt&&(vt.abort(),vt=null),f||((f=A("div","crate-popover")).id=ut,f.setAttribute("role","dialog"),f.setAttribute("aria-label","Key details"),f.tabIndex=-1,f.hidden=!0,document.body.appendChild(f)),m&&m!==e&&(m.removeAttribute("aria-controls"),m.removeAttribute("aria-expanded")),m=e,di(t,{tempo:Number(e.dataset.crateTempo),source:e.dataset.crateSource||"audio-features",uri:e.dataset.crateUri||""}),f.hidden=!1,ui(),e.setAttribute("aria-controls",ut),e.setAttribute("aria-expanded","true"))}function B({restoreFocus:e=!1}={}){if(clearTimeout(mt),ht&&(cancelAnimationFrame(ht),ht=0),vt&&(vt.abort(),vt=null),f){var t=m,r=f.contains(document.activeElement);if(t&&(t.removeAttribute("aria-controls"),t.removeAttribute("aria-expanded")),m=null,f.hidden=!0,e&&r&&t?.isConnected){yt=!0;try{t.focus()}finally{yt=!1}}}}function mi(){clearTimeout(mt),mt=setTimeout(()=>B(),pt)}function hi(){clearTimeout(mt)}function vi(e){e=e.target;return e instanceof Element?e.closest("[data-camelot]"):null}function gi(){var e;return gt||(e=(gt=new AbortController).signal,document.addEventListener("mouseover",e=>{var t;k.keyPopover&&((t=vi(e))?(hi(),t!==m&&fi(t)):f&&e.target instanceof Node&&f.contains(e.target)?hi():m&&mi())},{signal:e}),document.addEventListener("mouseout",e=>{var t,r;m&&(t=e.relatedTarget,r=vi(e)===m,e=f&&e.target instanceof Node&&f.contains(e.target),r||e)&&(r=t instanceof Node&&f&&f.contains(t),e=t instanceof Node&&(t===m||m.contains(t)),(r||e?hi:mi)())},{signal:e}),document.addEventListener("focusin",e=>{k.keyPopover&&!yt&&(f&&e.target instanceof Node&&f.contains(e.target)?hi():(e=vi(e))&&fi(e))},{signal:e}),document.addEventListener("focusout",e=>{var t,r;m&&(t=e.target===m,r=f&&e.target instanceof Node&&f.contains(e.target),t||r)&&(r=(t=e.relatedTarget)instanceof Node&&(t===m||m.contains(t)),e=t instanceof Node&&f&&f.contains(t),r||e||B())},{signal:e}),document.addEventListener("keydown",e=>{var t;m&&f&&!f.hidden&&("Escape"===e.key?(e.preventDefault(),e.stopImmediatePropagation(),B({restoreFocus:!0})):"Tab"===e.key&&0!==(t=!f||f.hidden?[]:Array.from(f.querySelectorAll(ft))).length&&(e.target!==m||e.shiftKey?(e.target===t[0]&&e.shiftKey||e.target===t[t.length-1]&&!e.shiftKey)&&(e.preventDefault(),B({restoreFocus:!0})):(e.preventDefault(),t[0].focus())))},{capture:!0,signal:e}),window.addEventListener("scroll",pi,{capture:!0,signal:e}),window.addEventListener("resize",pi,{signal:e}),window.addEventListener("blur",()=>B(),{signal:e})),yi}function yi(){B(),gt&&(gt.abort(),gt=null),f?.remove(),f=null}function bi(e,t,{showKey:r=!0,showCamelot:a=!0,useSharp:n=!1,fallback:i=G}={}){var o;return r||a?(o=E(e,t))?(n=n,n=ba(e=e,t=t)?n?kt[e]+(0===t?"m":""):xa(e,t):G,r&&a?n+` (${o})`:a?o:n):i:""}function wi(e,{showHalfDouble:t=!1}={}){return"number"==typeof e&&Number.isFinite(e)&&!(e<=0)&&(e=Sa(e)).bpm?t&&e.alternate?`${e.bpm} (${e.alternate.bpm}) BPM`:e.bpm+" BPM":""}function n(e){return"number"==typeof e&&Number.isFinite(e)}function ki(e,t={}){var r;return e&&"object"==typeof e?(r=[],t.energy&&n(e.energy)&&r.push("E "+Math.round(e.energy)),t.danceability&&n(e.danceability)&&r.push("D "+Math.round(e.danceability)),t.acousticness&&n(e.acousticness)&&r.push("A "+Math.round(e.acousticness)),t.instrumentalness&&n(e.instrumentalness)&&r.push("I "+Math.round(e.instrumentalness)),t.liveness&&n(e.liveness)&&r.push("L "+Math.round(e.liveness)),t.loudness&&n(e.loudness)&&r.push("dB "+Math.round(10*e.loudness)/10),t.speechiness&&n(e.speechiness)&&r.push("S "+Math.round(e.speechiness)),t.valence&&n(e.valence)&&r.push("V "+Math.round(e.valence)),t.timeSignature&&n(e.time_signature)&&0<e.time_signature&&r.push(Math.round(e.time_signature)+"/4"),t.popularity&&n(e.popularity)&&r.push("♥ "+Math.round(e.popularity)),t.year&&null!=e.release_date&&(t="number"==typeof e.release_date?n(e.release_date)&&0<e.release_date?String(Math.round(e.release_date)):"":String(e.release_date).trim())&&"NaN"!==t&&"undefined"!==t&&!t.startsWith("-")&&r.push(t),r):[]}function _i(e){return"string"==typeof e&&e.includes(_t)?e:null}function xi(e){if(e&&"object"==typeof e){e=(e=>{for(var t of Object.keys(e))if(t.startsWith("__reactFiber")&&e[t]&&"object"==typeof e[t])return e[t];for(var r of Object.values(e))if(r&&"object"==typeof r&&("pendingProps"in r||"memoizedProps"in r))return r;return null})(e);if(e){let t=e.return;for(let e=0;t&&e<St;e+=1,t=t.return){var r=t.memoizedProps,r=_i(r?.uri)??_i(r?.item?.uri)??_i(r?.children?.props?.uri);if(r)return r}e=e.pendingProps??e.memoizedProps;if(e&&"object"==typeof e)for(var a=new WeakSet,n=[{node:e,depth:0}];0<n.length;){var{node:i,depth:o}=n.pop();if(!(Ct<o||a.has(i))){a.add(i);var l=_i(i.uri)??_i(i.item?.uri)??_i(i.value?.item?.uri);if(l)return l;var s=o+1,c=(i.props&&"object"==typeof i.props&&i.props!==i&&n.push({node:i.props,depth:s}),i.children??i.props?.children);if(Array.isArray(c))for(let e=c.length-1;0<=e;--e){var d=c[e];d&&"object"==typeof d&&n.push({node:d.props&&"object"==typeof d.props?d.props:d,depth:s})}else c&&"object"==typeof c&&n.push({node:c,depth:s})}}}}return null}function Si(e){if(e){var t=xi(e);if(t)return t;var r,t=e.getAttribute?.("data-uri")||e.getAttribute?.("data-context-item-uri");if("string"==typeof t&&t.startsWith(_t))return t;for(r of e.querySelectorAll?.('a[href*="/track/"]')??[]){var a=r.getAttribute?.("href")?.match(xt);if(a)return""+_t+a[1]}}return null}function Ci(e){return!("undefined"==typeof window||e&&e.closest("main")&&null===e.closest(Lt))}function Ai(e,t){var r=e.querySelector(".main-trackList-rowSectionEnd");return r||(0<(r=e.querySelectorAll((t?'[role="columnheader"]':'[role="gridcell"]')+":not(.crateSeparateCol)")).length?r[r.length-1]:e.lastElementChild)}function Mi(){var e="undefined"!=typeof document?document.querySelector?.("main"):null;if(!e)return[];var t,r=[];for(t of e.querySelectorAll(Bt))Ci(t)||!t.classList.contains("main-trackList-trackListHeaderRow")&&null===t.querySelector('[role="columnheader"]')||r.push(t);return r}function Ei(){var e="undefined"!=typeof document?document.querySelector?.("main"):null;if(!e)return[];var t,r=[];for(t of e.querySelectorAll(Nt))Ci(t)||t.classList.contains("main-trackList-trackListHeaderRow")||null!==t.querySelector('[role="columnheader"]')||"tracklist-row"!==t.dataset.testid&&!t.classList.contains("main-trackList-trackListRow")&&null===t.querySelector('[role="gridcell"]')||r.push(t);return r}function Pi(t,r){var a=[];let n=0,i="";for(let e=0;e<t.length;e+=1){var o,l=t[e];"("===l||"["===l?n+=1:")"!==l&&"]"!==l||--n,0===n&&r(l)?((o=i.trim())&&a.push(o),i=""):i+=l}var e=i.trim();return e&&a.push(e),a}function Li(e,t){t=t?.originalInline??"";t?e.style.setProperty("grid-template-columns",t):e.style.removeProperty("grid-template-columns")}function Di(e,t,r){var a,n=[];for(a of e){let e=Ft.get(a);var i=a.style.getPropertyValue("grid-template-columns"),o=(e?i&&i!==e.appliedTemplate&&(e.originalInline=i):(e={node:a,originalInline:i,appliedTemplate:"",signature:"",strategy:""},Ft.set(a,e)),t+`|${r}|`+("px"===e.strategy?Math.round(a.clientWidth):""));!$t&&e.signature===o&&i===e.appliedTemplate||n.push({node:a,record:e,candidateTemplate:null,computedColumns:"",strategy:""})}if(0!==n.length){for(var l of n)Li(l.node,l.record);for(var s of n){let e=s.record.originalInline||null;e||(c=s.node,d=void 0,d=c.querySelectorAll(".crateSeparateCol").length,d=Math.max(0,c.childElementCount-d),c=`${c.className}|${c.getAttribute("aria-colcount")??""}|`+d,Tt.has(c)||Tt.set(c,(i=>{let o=null,l=-1,s=t=>{for(let e=0;e<t.length;e+=1){var r=t[e];if(1===r.type){var a=r.style?.getPropertyValue("grid-template-columns");if(a)for(var n of Pi(r.selectorText,e=>","===e)){let e=!1;try{e=i.matches(n)}catch{e=!1}e&&(n=1e4*((n=n).match(/#[\w-]+/g)??[]).length+100*(n.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+(?:\([^)]*\))?/g)??[]).length+(n.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::?[\w-]+(?:\([^)]*\))?/g," ").match(/(^|[\s>+~])[a-z][\w-]*/gi)??[]).length)>=l&&(l=n,o=a)}}else!r.cssRules||r.media&&!window.matchMedia(r.media.mediaText).matches||s(r.cssRules)}};for(var e of Array.from(document.styleSheets))try{s(e.cssRules)}catch{}return o})(s.node)),e=Tt.get(c)??null);d=((e,t)=>{let r=e;for(let e=0;r&&e<4;e+=1){var a=r.trim().match(/^var\(\s*(--[\w-]+)\s*(?:,([\s\S]*))?\)$/);if(!a)break;var n=getComputedStyle(t).getPropertyValue(a[1]).trim();r=n||(a[2]?a[2].trim():null)}return r})(e,s.node);s.candidateTemplate=d&&!/^\s*var\(/.test(d)?((e,t,r)=>{var a=Pi(e,e=>/\s/.test(e));let n=a.length-1;for(;0<=n&&a[n].startsWith("[");)--n;if(n<0)return null;let i=n;for(;0<i&&a[i-1].startsWith("[");)--i;if(0<t){e=a[n];if(e.startsWith("minmax(")&&e.endsWith(")")){var o=Pi(e.slice(7,-1),e=>","===e);if(2!==o.length)return null;a[n]=`minmax(max(${o[0]},${t}px),${o[1]})`}else a[n]=`minmax(${t}px,${e})`}return 0<r&&a.splice(i,0,"[diaton]",r+"px"),a.join(" ")})(d,t,r):null,s.candidateTemplate||(s.computedColumns=getComputedStyle(s.node).gridTemplateColumns)}var c,d,u,p=[];for(u of n)u.candidateTemplate&&(u.node.style.setProperty("grid-template-columns",u.candidateTemplate,"important"),p.push(u));var f,m,h,v,g,y=[];for(f of p)m=f.node,(0<(m=getComputedStyle(m).gridTemplateColumns.trim().split(/\s+/).filter(e=>/^[\d.]+px$/.test(e))).length?parseFloat(m[m.length-1]):0)>=t-1?f.strategy="css":y.push(f);if(0<y.length){for(var b of y)Li(b.node,b.record);for(var w of y)w.computedColumns=getComputedStyle(w.node).gridTemplateColumns}for(h of n)h.strategy||(v=((e,t,r)=>{let a=e.trim().split(/\s+/);var n=[];for(let e=0;e<a.length;e+=1)/^[\d.]+px$/.test(a[e])&&n.push(e);if(n.length<3)return null;var i,e=n[n.length-1],o=parseFloat(a[e]),l=Math.max(0,t-o)+r;if(l<=.5)return null;let s=0;for(i of n.slice(1,-1).sort((e,t)=>parseFloat(a[t])-parseFloat(a[e]))){var c=parseFloat(a[i]),d=Math.max(0,c-Et),d=Math.min(l-s,d);if(0<d&&(a[i]=c-d+"px",s+=d),l-s<=.5)break}return s<=0?null:(0<r?(t=Math.max(0,s-r),a[e]=o+t+"px",a.splice(e,0,r+"px")):a[e]=o+s+"px",a.join(" "))})(h.computedColumns,t,r))&&(h.node.style.setProperty("grid-template-columns",v,"important"),h.strategy="px");for(g of n){var{node:k,record:_,strategy:x}=g;_.strategy=x,_.appliedTemplate=k.style.getPropertyValue("grid-template-columns"),_.signature=t+`|${r}|`+("px"===x?Math.round(k.clientWidth):""),k.setAttribute(Mt,x||"none")}}}function Bi(e){return null!==e.querySelector(".crateCell, .crateHeaderCol")}function Ni(){if("undefined"!=typeof document){if(!jt&&"undefined"!=typeof document){let e=document.getElementById(At);e||((e=document.createElement("style")).id=At,document.head.appendChild(e)),e.textContent=`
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
  `,jt=!0}let i=new Map,o=new Set;var e,t,r=(e,t)=>{var r,a=Ai(e,t),n=a?.parentElement;n&&(Bi(e)?"grid"===getComputedStyle(n).display&&((r=(e=>{e=e.closest(Dt)??document.body;let t=i.get(e);return t||(t={grids:[],headerEndCell:null,widestRowEndCell:null,widestRowRank:-1,columnCells:[]},i.set(e,t)),t})(e)).grids.push(n),r.columnCells.length<10&&(e=e.querySelector(".crateSeparateCol"))&&r.columnCells.push(e),t?r.headerEndCell||(r.headerEndCell=a):(e=(a.textContent?.length??0)+10*a.childElementCount)>r.widestRowRank&&(r.widestRowRank=e,r.widestRowEndCell=a)):n.hasAttribute(Mt)&&o.add(n))};for(e of Mi())r(e,!0);for(t of Ei())r(t,!1);var a,n,l,s=document.querySelector("main");if(s)for(var c of s.querySelectorAll(`[${Mt}]`))Bi(c)||o.add(c);for(a of o)n=a,Li(n,Ft.get(n)),Ft.delete(n),n.removeAttribute(Mt);for(l of i.values()){let e=0,t=(l.headerEndCell&&(e=Math.max(e,Math.ceil(l.headerEndCell.getBoundingClientRect().width))),l.widestRowEndCell&&(e=Math.max(e,Math.ceil(l.widestRowEndCell.getBoundingClientRect().width))),0);if(0<l.columnCells.length){for(var d of l.columnCells)t=Math.max(t,Math.ceil(d.getBoundingClientRect().width));t<=0&&(t=Pt)}Di(l.grids,e,t)}}}function Fi(){if("undefined"!=typeof document&&"undefined"!=typeof window){var e=document.querySelector("main");if(e&&((Ot=Ot||"function"!=typeof ResizeObserver?Ot:new ResizeObserver(()=>{Tt.clear(),Ti(!0)}))&&qt!==e&&(Ot.disconnect(),Ot.observe(e),qt=e),Ut=Ut||"function"!=typeof MutationObserver?Ut:new MutationObserver(e=>{zt||e.some(e=>{var t,e=e.target;return!!e?.style&&((t=Ft.get(e))?e.style.getPropertyValue("grid-template-columns")!==t.appliedTemplate:e.style.cssText.includes("--")&&null!==e.querySelector(`[${Mt}]`))})&&(zt=requestAnimationFrame(()=>{$t=!(zt=0);try{Ni()}finally{$t=!1}}))})))for(var t of e.querySelectorAll(Dt))It.has(t)||(Ut.observe(t,{attributes:!0,attributeFilter:["style"],subtree:!0}),It.add(t))}}function Ti(e=!1){"function"==typeof requestAnimationFrame&&(e&&($t=!0),Fi(),Rt&&cancelAnimationFrame(Rt),Rt=requestAnimationFrame(()=>{Rt=0;try{Ni()}catch(e){console.error("Diaton: tracklist grid layout error:",e)}finally{$t=!1}}))}function Ii(e=k.columnWidth){return Qt?Math.min(e,Ht):e}function ji(t=null){var e,r=h.getAllHeaderRows();for(e of t?r.filter(e=>t.contains(e)):r)for(var a of e.querySelectorAll('[role="columnheader"]'))if(!a.closest(".crateHeaderCol")&&Jt.has(a.textContent.trim().toLowerCase()))return!0;return!1}function $i(e){return Boolean(e||k.key||k.camelot||([e=k]=[k],Boolean(e.energy||e.danceability||e.acousticness||e.instrumentalness||e.liveness||e.loudness||e.speechiness||e.valence||e.timeSignature||e.popularity||e.year)))}function Ri(e,t,{mixing:r=Qt}={}){return[e??"",t?.key??"",t?.mode??"",t?.tempo??"",t?.popularity??"",t?.release_date??"",t?.v??"",r?"mix":"",K].join("|")}function zi(e=document){e.querySelectorAll(".crateHeaderCol, .crateCell").forEach(e=>{e.closest('[data-testid="recommended-track"]')||e.remove()})}function qi(e,{persist:t=!0}={}){e=fa(e);if(null==e)return null;k.columnWidth=e,t&&ha();let r=Ii(e);return document.querySelectorAll(".crateSeparateCol").forEach(e=>{e.style.width=e.style.minWidth=r+"px"}),h.scheduleFit(!0),e}function Oi(e,t,r){var a,n,i=t.parentElement;i&&(k.separateColumn?(n=e,n=(a=(a=i).lastElementChild)&&a!==n?a:null,e.classList.add("crateSeparateCol"),e.setAttribute("role",r?"columnheader":"gridcell"),e.style.cssText="",a=Ii(k.columnWidth)+"px",e.style.width=a,e.style.minWidth=a,!n||e.parentElement===i&&e.nextElementSibling===n||i.insertBefore(e,n)):(e.classList.remove("crateSeparateCol"),e.removeAttribute("role"),e.style.cssText=r?Vt:Kt,t.firstElementChild!==e&&t.insertBefore(e,t.firstChild)))}function Ui(o){var t=h.getRowInsertionPoint(o,!0);if(t){t.classList.add("diaton-end-cell");let e=o.querySelector(".crateHeaderCol");e||(e=A("div","crateHeaderCol")).appendChild(((e,t,r)=>{var a=A("span",null,t);if(t=e.querySelector('[role="columnheader"] span')){a.className=t.className;for(var{name:n,value:i}of Array.from(t.attributes))"class"!==n&&"style"!==n&&a.setAttribute(n,i)}else a.className="encore-text encore-text-body-small",a.style.color="var(--spice-subtext, #b3b3b3)",a.style.fontSize="12px",a.style.fontWeight="400";return r&&a.classList.add(r),a})(o,"Diaton","crateheader"));{o=e;let i=o.querySelector(".crate-header-grip");if(k.separateColumn){if(!i){(i=A("span","crate-header-grip")).setAttribute("role","separator"),i.setAttribute("aria-orientation","vertical"),i.setAttribute("aria-label","Resize Diaton column"),i.tabIndex=0;let t=!1,r=0,a=k.columnWidth,n=e=>{qi(e,{persist:!0}),document.dispatchEvent(new CustomEvent("crate-config-changed"))};i.addEventListener("pointerdown",e=>{0===e.button&&(e.preventDefault(),e.stopPropagation(),t=!0,r=e.clientX,a=k.columnWidth,i.classList.add("crate-header-grip--dragging"),i.setPointerCapture?.(e.pointerId))}),i.addEventListener("pointermove",e=>{t&&(e.preventDefault(),qi(fa(a+(e.clientX-r)),{persist:!1}))});var l=e=>{t&&(t=!1,i.classList.remove("crate-header-grip--dragging"),i.releasePointerCapture?.(e.pointerId),n(k.columnWidth))};i.addEventListener("pointerup",l),i.addEventListener("pointercancel",l),i.addEventListener("click",e=>{e.preventDefault(),e.stopPropagation()}),i.addEventListener("dblclick",e=>{e.preventDefault(),e.stopPropagation(),n(s.columnWidth)}),i.addEventListener("keydown",e=>{"ArrowRight"===e.key?(e.preventDefault(),n(k.columnWidth+10)):"ArrowLeft"===e.key?(e.preventDefault(),n(k.columnWidth-10)):"Home"===e.key&&(e.preventDefault(),n(s.columnWidth))}),o.appendChild(i)}}else i?.remove()}Oi(e,t,!0)}}function Wi(e,t=!1){var r,a,n,i,o,l;e&&!h.isInsideSearchBarDropdown(e)&&(((t=t||null!==e.closest?.('[data-testid="recommended-track"]'))||k.playlist)&&(!t||k.recommendations)&&(l=!t&&k.hideWithMixing&&ji(),Qt=l,$i(r=k.bpm&&!l))?(a=null!==e.querySelector?.(".crate-info"),(n=Si(e))&&n.includes("track")&&"local"!==n.split(":")[1]?(delete e.dataset.crateSkip,!t&&Xt()||(e.dataset.crateUri=n,t=(e=>{var t=h.getRowInsertionPoint(e,!1);if(!t)return null;t.classList.add("diaton-end-cell");let r=e.querySelector(".crateCell");return Oi(r=r||A("div","crateCell"),t,!1),r})(e),i=n.split(":")[2],(o=_[i])?(delete e.dataset.crateQueued,bn(o)||Zt.has(i)||(Zt.add(i),Gt?.(i,e)),l=Ri(i,o,{mixing:l}),a&&e.dataset.crateVer===l||(e.dataset.crateVer=l,t&&(t.textContent="",t.appendChild(((e,t,{trackUri:r=""})=>{(o=Boolean(r)&&!Yt.has(r))&&Yt.add(r);var a,n,i,o=A("div",o?"crate-info crate-animate":"crate-info"),l=A("div","crate-top");(k.key||k.camelot)&&(a=E(e.key,e.mode),n=bi(e.key,e.mode,{showKey:k.key,showCamelot:k.camelot}),i=Vn(),i=Boolean(!i.matchNowPlaying&&a&&i.code===a),n=On(k.camelot&&a?a:"",n,{interactive:Boolean(a),pressed:i,camelot:a||"",tempo:e.tempo,source:e.source||e.keySource||"audio-features",uri:r,ariaLabel:a?xa(e.key,e.mode)+` (${a})`:void 0}),l.appendChild(n)),t&&(i=wi(e.tempo))&&((r=A("span","crate-bpm")).appendChild(A("span","crate-bpm__value",i.replace(/ BPM$/,""))),i.endsWith(" BPM")&&r.appendChild(A("span","crate-bpm__unit"," BPM")),l.appendChild(r)),0<l.childElementCount&&o.appendChild(l);let s=ki(e,k);if(0<s.length){let r=A("div","crate-meta");s.forEach((e,t)=>{r.appendChild(A("span","crate-meta__item",e)),t<s.length-1&&r.appendChild(A("span","crate-meta__sep","·"))}),o.appendChild(r)}return o})(o,r,{trackUri:n}))),ai(e))):(a&&e.querySelector?.(".crate-info")?.remove(),Xa(i)?(e.dataset.crateVer="miss",delete e.dataset.crateQueued):(e.dataset.crateQueued=i,Gt?.(i,e))),h.scheduleFit())):(e.dataset.crateSkip=n||"non-track",a&&e.querySelector?.(".crate-info")?.remove(),delete e.dataset.crateUri,delete e.dataset.crateVer,delete e.dataset.crateQueued,e.classList?.remove?.("crate-dimmed"))):e.querySelector?.(".crateCell")?.remove())}function Hi(e,t){if(e)if(k.playlist){for(var r of document.querySelectorAll(".crateHeaderCol, .crateCell"))h.isInsideSearchBarDropdown(r)&&r.remove();if(Xt())zi(e),h.scheduleFit(!0);else if(Qt=k.hideWithMixing&&ji(e),$i(k.bpm&&!Qt)){for(var a of h.getAllHeaderRows())e.contains(a)&&Ui(a);ni();for(var n of h.getAllTrackRows())if(e.contains(n)){var i=null!==n.closest('[data-testid="recommended-track"]');if(!i||k.recommendations){var i=null!==n.querySelector(".crate-info"),o=Si(n),l=o&&o.includes("track")?o.split(":")[2]:null;if(l)n.dataset.crateSkip&&delete n.dataset.crateSkip;else if(n.dataset.crateSkip===(o||"non-track"))continue;if(!i&&l){if(n.dataset.crateQueued===l&&!_[l])continue;if("miss"===n.dataset.crateVer&&Xa(l))continue}l=n.dataset.crateUri?n.dataset.crateUri.split(":")[2]:null,o=i&&(o&&o!==n.dataset.crateUri||l&&_[l]&&n.dataset.crateVer!==Ri(l,_[l]));n.classList.contains("crate-observed")&&i&&!o||(n.classList.add("crate-observed"),t.observe(n))}}h.scheduleFit()}else zi(e),h.scheduleFit(!0)}else zi(e),h.scheduleFit(!0)}function Ki(e,t){var r,a,n,i;if(e)if(k.recommendations)for(r of e.querySelectorAll('[data-testid="tracklist-row"], .main-trackList-trackListRow, [role="row"]'))r.querySelector('[role="columnheader"]')||(a=null!==r.querySelector(".crate-info"),!(i=(n=Si(r))&&n.includes("track")?n.split(":")[2]:null)&&r.dataset.crateSkip===(n||"non-track"))||!a&&i&&r.dataset.crateQueued===i&&!_[i]||!a&&i&&"miss"===r.dataset.crateVer&&Xa(i)||r.classList.contains("crate-observed")&&a||(r.classList.add("crate-observed"),t.observe(r));else[e=document]=[e],e.querySelectorAll(".crateCell").forEach(e=>e.remove())}function N(e=k.endpoint){return String(e||"").trim().replace(/\/+$/,"")||tr}function Vi(e=k.endpoint){try{return hr.has(new URL(N(e)).hostname.toLowerCase())}catch{return!1}}function Gi(e=k.endpoint){return Vi(e)?"the helper":"the bridge"}function Qi(e=k.endpoint){return Vi(e)?"The helper":"The bridge"}function Yi(e){return Qi()+" replied "+e}function F({endpoint:e=k.endpoint,token:t=k.token,json:r=!0}={}){var a={},e=!String(e||"").trim(),t=String(t||"").trim();return t&&!e&&(a.Authorization="Bearer "+t),r&&(a["Content-Type"]="application/json"),a}function Zi(e){e=Math.round(e/6e4);return e+" minute"+(1===e?"":"s")}function Xi(e){e=String(e||"").trim();if(!e)return!1;try{var t=new URL(e);return"https:"===t.protocol?!1:"http:"!==t.protocol||!hr.has(t.hostname.toLowerCase())}catch{return!0}}function Ji(e){return"https://tidal.com/track/"+e}function eo(e,t="flac"){e=String(e||"").split(/[\\/]/).pop();let r=String(e||"").replace(/[\x00-\x1f\x7f]/g,"").replace(/[<>:"/\\|?*]/g,"_").replace(/\.\.+/g,".").replace(/^[\s.]+|[\s.]+$/g,"").replace(/\s+/g," ");return r=r||"download."+t,r=vr.test(r)?"_"+r:r}async function to(e,{onUpdate:t,signal:r,pollIntervalMs:a=lr,timeoutMs:n=dr,queuedTimeoutMs:i=sr,runningTimeoutMs:o=cr,maxTransientErrors:l=mr}={}){var s=Date.now();let c=s,d=null,u=null,p=0;for(;;){if(r?.aborted)throw r.reason??new DOMException("Aborted","AbortError");try{var f=await(async(e,{signal:t})=>{var{signal:t,cleanup:r}=D(t,ur);try{var a,n,i=await fetch(N()+"/jobs/"+encodeURIComponent(e),{headers:F(),signal:t}),o=await i.json().catch(()=>({}));if(404===i.status)throw(a=new Error(Gi()+" forgot this job (restarted?)")).status=404,a;if(i.ok)return o;throw(n=new Error(o.error||Yi(i.status))).status=i.status,n}finally{r()}})(e,{signal:r}),m=(p=0,f.status+"@"+(f.updated??""));if(m!==d&&(d=m,c=Date.now()),f.status!==u&&(u=f.status,t)&&t(f),"queued"!==f.status&&"running"!==f.status)return f}catch(e){if(h=e,r?.aborted||!h||!(null==h.status||500<=h.status||408===h.status||429===h.status))throw e;if((p+=1)>l)throw e}var h=Date.now();if(n<=h-s)throw new Error(`still not finished after ${Zi(n)}; check `+Gi());var v="running"===u,g=v?o:i;if(h-c>=g)throw new Error(`still ${v?"downloading":"queued"} after ${Zi(g)}; check `+Gi());await((n,i)=>new Promise((e,t)=>{if(i?.aborted)return void t(i.reason??new DOMException("Aborted","AbortError"));let r=setTimeout(()=>{i&&i.removeEventListener("abort",a),e()},n),a=()=>{clearTimeout(r),t(i.reason??new DOMException("Aborted","AbortError"))};i&&i.addEventListener("abort",a,{once:!0})}))(a,r)}}function ro(e){var t="aiff"===e?.format?"aiff":"flac",r=String(e?.file||"").split(/[\\/]/).pop();return eo(r||(e?.track?.title||"download")+"."+t,t)}async function ao({signal:e,limit:t}={}){var{signal:e,cleanup:r}=D(e,ur);try{var a=t?"jobs?limit="+encodeURIComponent(t):"",n=await fetch(N()+"/"+a,{headers:F(),signal:e});if(n.ok)return(await n.json()).jobs??[];throw new Error(Yi(n.status))}finally{r()}}function no(e){e=e?.download_url;if("string"!=typeof e)return null;try{var t=new URL(e).protocol;return"http:"===t||"https:"===t?e:null}catch{return null}}async function io({format:e=k.downloadFormat,check:t=async function({endpoint:e=k.endpoint,token:t=k.token,signal:r,timeoutMs:a=fr}={}){var n=N(e),t=String(t||"").trim();if(!Vi(n)&&!t)return{ok:!1,error:"A remote bridge needs its token.",payload:null};var{signal:r,cleanup:a}=D(r,a);try{var i=await fetch(n+"/health",{headers:F({endpoint:e,token:t,json:!1}),signal:r}),o=await i.json().catch(()=>({}));return i.ok&&o.ok?!("music_py_exists"in o||"tiddl_available"in o)||o.music_py_exists||o.tiddl_available?{ok:!0,status:i.status,insecure:Xi(n),payload:o}:{ok:!1,status:i.status,error:"Bridge is reachable, but neither music.py nor tiddl is available on the host.",payload:o}:{ok:!1,status:i.status,error:`Bridge replied ${i.status}: `+(o.error||"no detail"),payload:o}}catch(e){return{ok:!1,error:"AbortError"===e?.name||"TimeoutError"===e?.name?Qi(n)+" did not answer in time.":`Could not reach ${Gi(n)}: `+e.message,payload:null}}finally{a()}}}={}){var r=Vi(),t=await t(),a=t.payload||{},n=Boolean(t.payload&&t.payload.ok),i=[{id:"helper",ok:n,label:r?"Download helper running":"Bridge reachable",detail:n?"Version "+(a.version||"unknown"):t.error||""}],e=(n&&(i.push({id:"tiddl",ok:Boolean(a.tiddl_available||a.music_py_exists),label:"tiddl installed"}),i.push({id:"tidal",ok:!1!==a.tidal_signed_in,label:"Signed in to Tidal"}),"aiff"===e)&&i.push({id:"ffmpeg",ok:Boolean(a.ffmpeg_available),label:"ffmpeg for AIFF"}),i.every(e=>e.ok));return{local:r,reachable:n,ready:e,steps:i,folder:a.download_root||null,savesLocally:r||"local"===a.mode,payload:a,error:t.ok?null:t.error}}async function oo(n,i){let o=await new Promise((e,t)=>{let r=indexedDB.open(yr,1);r.onupgradeneeded=()=>r.result.createObjectStore(br),r.onsuccess=()=>e(r.result),r.onerror=()=>t(r.error)});try{return await new Promise((e,t)=>{var r=o.transaction(br,n);let a=i(r.objectStore(br));a.onsuccess=()=>e(a.result),a.onerror=()=>t(a.error)})}finally{o.close()}}async function lo(){try{return await oo("readonly",e=>e.get(wr))??null}catch{return null}}async function so(e){if(!e||"function"!=typeof e.queryPermission)return"stale";try{var t=await e.queryPermission({mode:"readwrite"});return"granted"===t||"prompt"===t||"denied"===t?t:"stale"}catch{return"stale"}}async function co(e,{request:t=!1}={}){if(!e)return!1;var r={mode:"readwrite"};try{return"granted"===await e.queryPermission?.(r)?!0:!!t&&"granted"===await e.requestPermission?.(r)}catch{return!1}}function uo(){ha(),document.dispatchEvent(new CustomEvent("crate-config-changed"))}function po(e,t){var r=A("div","crate-row"),a=A("div","crate-row__text"),e=(a.appendChild(A("div","crate-row__label",e)),t&&a.appendChild(A("div","crate-row__hint",t)),A("div","crate-row__control"));return r.append(a,e),{row:r,control:e}}function fo(e){return A("h3","crate-section",e)}function T(e,t,r,a){var{row:t,control:n}=po(e,t);let i=A("button","crate-switch");return i.type="button",i.setAttribute("role","switch"),i.setAttribute("aria-checked",String(Boolean(k[r]))),i.setAttribute("aria-label",e),i.addEventListener("click",()=>{var e="true"!==i.getAttribute("aria-checked");i.setAttribute("aria-checked",String(e)),k[r]=e,uo(),a?.(e)}),n.appendChild(i),t}function mo(e,t,a,n,i){var{row:t,control:r}=po(e,t);let o=A("div","crate-segmented"),l=(o.setAttribute("role","radiogroup"),o.setAttribute("aria-label",e),[]),s=(r,e=!1)=>{var t=n[r];t&&(k[a]=t.value,l.forEach((e,t)=>{t=t===r;e.setAttribute("aria-checked",String(t)),e.tabIndex=t?0:-1}),e&&l[r].focus(),uo(),i?.(t.value))};return n.forEach((e,t)=>{var r=k[a]===e.value,e=A("button","crate-segmented__item",e.label);e.type="button",e.setAttribute("role","radio"),e.setAttribute("aria-checked",String(r)),e.tabIndex=r?0:-1,e.addEventListener("click",()=>s(t)),e.addEventListener("keydown",e=>{"ArrowRight"===e.key||"ArrowDown"===e.key?(e.preventDefault(),s((t+1)%n.length,!0)):"ArrowLeft"!==e.key&&"ArrowUp"!==e.key||(e.preventDefault(),s((t-1+n.length)%n.length,!0))}),l.push(e),o.appendChild(e)}),!l.some(e=>0===e.tabIndex)&&l[0]&&(l[0].tabIndex=0),r.appendChild(o),t}function ho(e,t,r,{password:a=!1,placeholder:n="",onChange:i}={}){var{row:t,control:o}=po(e,t);let l=A("input","crate-field");return l.type=a?"password":"text",l.placeholder=n,l.value=k[r]??"",l.setAttribute("aria-label",e),l.style.width="var(--crate-field-w)",l.addEventListener("change",()=>{k[r]=a?l.value.trim():l.value.trim().replace(/\/+$/,""),uo(),i?.(k[r])}),o.appendChild(l),t}async function vo(r){if(r.textContent="",ga()){r.appendChild(A("p","crate-row__hint","Loading…"));let t;try{t=await ao()}catch(e){return r.textContent="",void r.appendChild(A("p","crate-row__hint crate-status--err","Could not list downloads: "+e.message))}if(r.textContent="",0===t.length)r.appendChild(A("p","crate-row__hint","Nothing downloaded yet."));else for(let e of t.slice(0,8)){var a,n=A("div","crate-download"),i=A("span","crate-download__name",ro(e)),i=(i.title=e.file||i.textContent,n.appendChild(i),A("span","crate-download__status",e.status)),i=("failed"===e.status||"error"===e.status?i.classList.add("crate-status--err"):"downloaded"!==e.status&&"exists"!==e.status||i.classList.add("crate-status--ok"),n.appendChild(i),A("div","crate-download__actions"));e.saved_locally&&e.file&&((a=A("button","crate-btn","Show")).type="button",a.setAttribute("aria-label",`Show ${ro(e)} in its folder`),a.addEventListener("click",()=>{(async(e,{signal:t}={})=>{var{signal:t,cleanup:r}=D(t,ur);try{return(await fetch(`${N()}/jobs/${encodeURIComponent(e)}/reveal`,{method:"POST",headers:F(),signal:t})).ok}finally{r()}})(e.id).catch(()=>{})}),i.appendChild(a));let t=no(e);if(t){let e=A("button","crate-btn","Copy link");e.type="button",e.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(t),e.textContent="Copied"}catch{e.textContent="Copy failed"}}),i.appendChild(e)}if("failed"===e.status||"error"===e.status){let t=A("button","crate-btn","Retry");t.type="button",t.addEventListener("click",async()=>{t.disabled=!0,t.textContent="Retrying…";try{await(async(e,{signal:t}={})=>{var{signal:t,cleanup:r}=D(t,ur);try{var a,n=await fetch(`${N()}/jobs/${encodeURIComponent(e)}/retry`,{method:"POST",headers:F(),signal:t}),i=await n.json().catch(()=>({}));if(n.ok)return i;throw(a=new Error(i.error||Yi(n.status))).status=n.status,a}finally{r()}})(e.id),await vo(r)}catch(e){t.disabled=!1,t.textContent="Retry",Spicetify?.showNotification?.("Retry failed: "+e.message,!0)}}),i.appendChild(t)}if(e.id){let t=A("button","crate-btn crate-btn--ghost","Delete");t.type="button",t.setAttribute("aria-label","Delete job "+ro(e)),t.addEventListener("click",async()=>{t.disabled=!0;try{await(async(e,{deleteFile:t=!1,signal:r}={})=>{var t=t?"?delete_file=1":"",{signal:r,cleanup:a}=D(r,ur);try{var n,i=await fetch(N()+"/jobs/"+encodeURIComponent(e)+t,{method:"DELETE",headers:F(),signal:r}),o=await i.json().catch(()=>({}));if(i.ok)return o;throw(n=new Error(o.error||Yi(i.status))).status=i.status,n}finally{a()}})(e.id),await vo(r)}catch(e){t.disabled=!1,Spicetify?.showNotification?.("Delete failed: "+e.message,!0)}}),i.appendChild(t)}n.appendChild(i),r.appendChild(n)}}else r.appendChild(A("p","crate-row__hint","Add the bridge token to see downloads."))}function go(){var{row:e,control:t}=po("Downloads folder","Where finished files are written. Left empty, they go to the browser instead.");let r=A("span","crate-row__hint"),a=A("span","crate-row__hint"),n=A("button","crate-btn","Grant"),i=(n.type="button",n.hidden=!0,A("button","crate-btn","Choose")),o=A(i.type="button","crate-btn crate-btn--ghost","Clear"),l=(o.type="button",null),s=async()=>{"undefined"==typeof window||"function"!=typeof window.showDirectoryPicker?(r.textContent="Not supported by this client",a.textContent="",i.disabled=!0,n.hidden=!0,o.hidden=!0):(l=await lo(),i.textContent=l?"Change":"Choose",o.hidden=!l,l?(r.textContent=l.name,"granted"===await(async e=>{if(!e)return"none";try{return await so(e)}catch{return"prompt"}return await co(e,{request:!1})?"granted":"prompt"})(l)?(a.textContent="Granted",a.className="crate-row__hint crate-status--ok",n.hidden=!0):(a.textContent="Needs access",a.className="crate-row__hint crate-status--warn",n.hidden=!1)):(r.textContent="Browser downloads",a.textContent="",a.className="crate-row__hint",n.hidden=!0))};return n.addEventListener("click",async()=>{if(l)try{await co(l,{request:!0}),await s()}catch(e){"AbortError"!==e?.name&&(r.textContent=e.message)}}),i.addEventListener("click",async()=>{try{await co(await(async()=>{let t=await window.showDirectoryPicker({mode:"readwrite",id:"crate-downloads"});return await oo("readwrite",e=>e.put(t,wr)),t})(),{request:!0}),await s()}catch(e){"AbortError"!==e?.name&&(r.textContent=e.message)}}),o.addEventListener("click",async()=>{try{await oo("readwrite",e=>e.delete(wr))}catch{}await 0,await s()}),t.append(r,a,n,i,o),s(),e}function yo(e,t){e=A("a","crate-btn crate-btn--ghost",e);return e.href=t,e.target="_blank",e.rel="noopener noreferrer",e}function bo(e){var t=A("div","crate-setup__command"),r=A("code","crate-code",e);let a=A("button","crate-btn crate-btn--ghost","Copy");return a.type="button",a.setAttribute("aria-label","Copy "+e),a.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(e),a.textContent="Copied"}catch{a.textContent="Select and copy"}}),t.append(r,a),t}function wo(i){var e=A("div","crate-setup__body");let o=A("p","crate-row__hint","Opens Tidal in your browser to approve this helper."),l=A("button","crate-btn","Sign in to Tidal");return l.type="button",l.addEventListener("click",async()=>{l.disabled=!0;try{var e=await(async({signal:e}={})=>{var{signal:e,cleanup:t}=D(e,3e4);try{var r=await fetch(N()+"/auth/login",{method:"POST",headers:F(),signal:e}),a=await r.json().catch(()=>({}));if(r.ok)return a;throw new Error(a.error||Yi(r.status))}finally{t()}})();if("signed_in"!==e.status){o.textContent="Approve the sign-in in your browser. This updates on its own.";var t=yo("Open the Tidal page",e.url);o.after(t),window.open?.(e.url,"_blank","noopener");{var[r,{intervalMs:a=3e3,timeoutMs:n=3e5}={}]=[i];let e=Date.now(),t=async()=>{((await io().catch(()=>null))?.steps.find(e=>"tidal"===e.id))?.ok?r():Date.now()-e<n&&setTimeout(t,a)};setTimeout(t,a)}}else i()}catch(e){o.textContent="Could not start the sign-in: "+e.message,o.classList.add("crate-status--err"),l.disabled=!1}}),e.append(o,l),e}function ko(e,t,r){return"helper"===e.id?t.local?((t=A("div","crate-setup__body")).append(A("p","crate-row__hint","Spotify cannot run programs, so downloads go through a small helper on this computer. It needs uv, the Python tool installer."),A("p","crate-setup__n","1. Install uv"),yo("Get uv",ir),A("p","crate-setup__n","2. Install the helper"),bo(ar),A("p","crate-setup__n","3. Sign in to Tidal and start it at login"),bo(nr)),t):A("p","crate-row__hint crate-status--err",e.detail||"No answer."):"tiddl"===e.id?((t=A("div","crate-setup__body")).append(A("p","crate-row__hint","tiddl comes with the helper. Reinstall it:"),bo(ar.replace("uv tool install","uv tool install --reinstall"))),t):"tidal"===e.id?wo(r):"ffmpeg"===e.id?((t=A("div","crate-setup__body")).append(A("p","crate-row__hint","AIFF is made from the FLAC with ffmpeg. FLAC downloads work without it."),yo("Get ffmpeg",or)),t):null}async function _o(e,t){e.textContent="",e.appendChild(A("p","crate-row__hint","Checking the download helper…"));var r,a,n,i,o,l,s=()=>_o(e,t),c=await io(),d=(e.textContent="",A("div","crate-setup__title "+(c.ready?"crate-status--ok":""),c.ready?"Ready to download":"Set up downloads"));e.appendChild(d);for(r of c.steps)e.appendChild((a=r,n=ko(r,c,s),l=o=i=void 0,i=A("div","crate-setup__step"+(a.ok?" crate-setup__step--ok":"")),o=A("div","crate-setup__head"),(l=A("span","crate-setup__mark",a.ok?"✓":"•")).setAttribute("aria-hidden","true"),o.append(l,A("span","crate-setup__label",a.label)),o.setAttribute("aria-label",a.label+": "+(a.ok?"done":"to do")),i.appendChild(o),!a.ok&&n&&i.appendChild(n),i));var d=A("div","crate-setup__actions"),u=A("button","crate-btn crate-btn--ghost","Check again");u.type="button",u.addEventListener("click",s),d.append(u,yo("Setup guide",rr)),e.appendChild(d),c.ready&&c.savesLocally&&c.folder&&e.appendChild(A("p","crate-row__hint","Files are saved to "+c.folder)),c.ready&&t?.()}function xo(){let a=A("div","crate-downloads-area"),n=()=>{a.textContent="";var e=Vi();let t=A("div","crate-setup"),r=A("div","crate-downloads");a.append(t,mo("Download format","FLAC for archival libraries, AIFF for Pioneer/Rekordbox CDJ compatibility.","downloadFormat",[{value:"flac",label:"FLAC"},{value:"aiff",label:"AIFF (CDJ)"}],()=>_o(t,()=>vo(r)))),e?a.appendChild(po("Where files go",`The helper writes them straight into a folder on this computer. To change it, run ${nr} --dir <folder>.`).row):a.append(T("Also save to this device","Pull the finished file down instead of leaving it on the bridge only.","saveToDevice"),go()),a.appendChild(r),a.appendChild((e=>{var t=A("details","crate-advanced"),r=(k.endpoint&&(t.open=!0),t.appendChild(A("summary","crate-advanced__summary","Advanced: use a remote bridge")),A("div","crate-warning","Non-HTTPS bridge URL sends your token in plain text. Use HTTPS or localhost."));return r.hidden=!Xi(k.endpoint),t.append(A("p","crate-row__hint","Leave the URL empty to use the helper on this computer. Set it to run downloads on another machine."),ho("Bridge URL","Where the remote bridge listens.","endpoint",{placeholder:"https://host.tailnet.ts.net:8446",onChange:e}),r,ho("Token","Shared secret from the bridge host.","token",{password:!0,onChange:e})),t})(n)),_o(t,()=>vo(r))};return n(),a}function So({section:e=null}={}){var t,r,a,n=A("div"),i=(n.style.paddingBottom="var(--crate-s3)",n.append(fo("Display"),T("Show Diaton in playlists","Adds a column with key, BPM and the fields below.","playlist"),T("Give Diaton its own column","Off docks the info at the end of the row instead.","separateColumn"),(()=>{var{row:e,control:t}=po("Column width",`Width of the Diaton column, ${O}–${U} px.`);let r=A("input","crate-field"),a=(r.type="number",r.min=String(O),r.max=String(U),r.step="1",r.value=String(k.columnWidth),r.setAttribute("aria-label","Column width"),r.style.width="var(--crate-field-w-sm)",r.style.textAlign="right",()=>{var e=qi(r.value,{persist:!0});null!=e?(r.value=String(e),document.dispatchEvent(new CustomEvent("crate-config-changed"))):r.value=String(k.columnWidth)});return r.addEventListener("change",a),r.addEventListener("keydown",e=>{"Enter"===e.key&&a()}),t.appendChild(r),e})(),T("Show in Now Playing","Key, BPM, and Next Up fit beside the current track.","nowPlaying"),T("Now Playing on the left","Places the info before the track details.","nowPlayingLeft"),T("Show in recommendations","Rows at the bottom of a playlist.","recommendations")),[["Danceability","Deprecated by Spotify; omitted when unavailable.","danceability"],["Acousticness","Deprecated by Spotify; omitted when unavailable.","acousticness"],["Instrumentalness","Deprecated by Spotify; omitted when unavailable.","instrumentalness"],["Liveness","Deprecated by Spotify; omitted when unavailable.","liveness"],["Speechiness","Deprecated by Spotify; omitted when unavailable.","speechiness"],["Valence","Musical positivity. Deprecated by Spotify; omitted when unavailable.","valence"]]),o=A("details","crate-details");o.open=i.some(([,,e])=>Boolean(k[e])),o.appendChild(A("summary","crate-details__summary","More audio features (deprecated by Spotify)"));for([t,r,a]of i)o.appendChild(T(t,r,a));n.append(fo("Fields"),T("Key","Written musical key (e.g. F♯m). Combine with Camelot notation below.","key"),T("Camelot notation","Show the wheel code (12B) and colour the badge.","camelot"),T("BPM","Tempo in beats per minute.","bpm"),T("Energy","Not available on every track anymore.","energy"),T("Popularity","Spotify popularity score.","popularity"),T("Year","Release year.","year"),T("Loudness","Average loudness in dB.","loudness"),T("Time signature","Beats per bar, when Spotify reports it.","timeSignature"),o),n.append(fo("Behaviour"),mo("Key badge style","How much colour the key badge carries.","chipStyle",[{value:"filled",label:"Filled"},{value:"tinted",label:"Tinted"},{value:"dot",label:"Dot"}]),T("Scale popover","Hover or focus a key badge to see its scale, relative key and harmonic neighbours.","keyPopover"),T("Hide when Spotify shows its own BPM and Key","Spotify's mixing view adds native BPM/Key columns. Diaton steps aside while they are visible.","hideWithMixing"));let l=fo("Downloads");n.append(l,xo()),n.append(fo("Maintenance"),((e,t,r,a)=>{var{row:e,control:t}=po(e,t);let n=A("button","crate-btn",r);return n.type="button",n.addEventListener("click",()=>a(n)),t.appendChild(n),e})("Cached track data","Clears stored key/BPM data so it is fetched again.","Clear",async()=>{d.clear(),fe.clear(),await v.clear();for(var e of me)try{e()}catch(e){console.warn("Diaton: cache clear hook failed",e)}await 0,Spicetify.showNotification("Diaton cache cleared")}),(()=>{var{row:e,control:t}=po("Reset settings","Restore display and field options to defaults. Your download settings are kept unless you choose Reset all.");let r=!1,a=null,n=A("button","crate-btn","Reset"),i=A(n.type="button","crate-btn crate-btn--primary","Reset display"),o=(i.type="button",i.hidden=!0,A("button","crate-btn","Reset all")),l=(o.type="button",o.hidden=!0,A("button","crate-btn crate-btn--ghost","Cancel")),s=(l.type="button",l.hidden=!0,e=>{r=e,clearTimeout(a),n.hidden=e,i.hidden=!e,o.hidden=!e,l.hidden=!e,e&&(a=setTimeout(()=>s(!1),8e3))});return n.addEventListener("click",()=>{r||s(!0)}),i.addEventListener("click",()=>{clearTimeout(a),va({keepBridge:!0}),document.dispatchEvent(new CustomEvent("crate-config-changed")),Spicetify.PopupModal.hide(),Spicetify.showNotification("Diaton display settings reset (download settings kept)")}),o.addEventListener("click",()=>{clearTimeout(a),va({keepBridge:!1}),document.dispatchEvent(new CustomEvent("crate-config-changed")),Spicetify.PopupModal.hide(),Spicetify.showNotification("All Diaton settings reset")}),l.addEventListener("click",()=>s(!1)),t.append(n,i,o,l),e})()),Spicetify.PopupModal.display({title:"Diaton",content:n}),"downloads"===e&&setTimeout(()=>l.scrollIntoView?.({block:"start"}),0)}function Co(){null!==Sr&&(clearTimeout(Sr),Sr=null),xr.clear(),Ar?.abort(),Ar=null}async function Ao(e={}){if(0!==xr.size){var t,r=new Map(xr),a=(xr.clear(),[...r.keys()]),n=e.signal||(Ar=Ar&&!Ar.signal.aborted?Ar:new AbortController).signal;for(let e=0;e<a.length;e+=_r){if(n.aborted)return;await _n(a.slice(e,e+_r),{signal:n})}if(!n.aborted&&Cr)for(var[i,o]of r)if(_[i])for(var l of o)l?.isConnected&&(t=null!==l.closest('[data-testid="recommended-track"]'),Cr(l,t))}}function Mo(t,r){if(t&&!Xa(t)){let e=xr.get(t);e||(e=new Set,xr.set(t,e)),r&&e.add(r),null!==Sr&&clearTimeout(Sr),Sr=setTimeout(()=>{Sr=null,Ao()},kr)}}function Eo(e,t,r){return!e||1!==e.nodeType||e===t||e===r||!!(e.classList?.contains("crate-np")||e.classList?.contains("crate-np-info")||"function"==typeof e.matches&&e.matches('img, [data-testid*="cover-art"], [data-testid*="CoverSlot"], [data-testid="add-button"]'))}function Po(e,t,r){if(e&&"function"==typeof e.querySelector){if(t&&"function"==typeof e.contains&&e.contains(t))return 1;if(r&&"function"==typeof e.contains&&e.contains(r))return 1;if(e.querySelector('[data-testid="add-button"], [data-testid*="cover-art"], [data-testid*="CoverSlot"], .crate-np, .crate-np-info'))return 1;if("function"==typeof e.querySelectorAll)for(var a of e.querySelectorAll("button")){a=(a.textContent||"").trim();if(!Pr.test(a)&&!Lr.test(a))return 1}}}function Lo(e){e.classList?.add(Dr),e.setAttribute?.(Br,"true")}function Do(e){e.classList?.remove(Dr),e.removeAttribute?.(Br)}function Bo(e=x){if(e&&"function"==typeof e.querySelectorAll)for(var t of e.querySelectorAll(`[${Br}="true"]`))Do(t)}function No(e,s=w,c=C){if(e){let l=new Set;if(!function t(e){var r=e?.children?[...e.children]:[];for(let e=0;e<r.length;e+=1){var a=r[e];if(!Eo(a,s,c)){var n,i=(a.textContent||"").trim();if(Pr.test(i))if(Po(a,s,c))t(a);else if("BUTTON"!==a.tagName||Pr.test(i)||Lr.test(i)){l.add(a),Lo(a);for(var o of[r[e-1],r[e+1]])!o||Eo(o,s,c)||Po(o,s,c)||(n=(o.textContent||"").trim(),Lr.test(n)&&(l.add(o),Lo(o)))}}}}(e),"function"==typeof e.querySelectorAll)for(var t of e.querySelectorAll(`[${Br}="true"]`))l.has(t)||Do(t)}}function Fo(){Nr&&(Nr.disconnect(),Nr=null)}function To(){var e,t=[];for(e of jr)t.push(...document.querySelectorAll(e));return t.find(e=>0<e.getClientRects().length)??t[0]??null}function Io(){Fo(),S&&S!==x&&Bo(S),S=null,x&&(Bo(x),x.classList.remove("crate-np-wrap"),x=null),C&&(C.remove(),C=null),w&&(w.classList.remove("crate-np-info"),w.parentElement?.classList.remove("crate-np-wrap"),w=null),b=y=g=null}function jo(e,t){t.classList.toggle("crate-np--left",Boolean(k.nowPlayingLeft)),k.nowPlayingLeft?e.previousElementSibling!==t&&e.before(t):e.nextElementSibling!==t&&e.after(t)}function $o(t){if(k.nowPlaying){var r=(e=>{if(!e)return null;var t=e.querySelector(".main-trackInfo-container");if(t)return t;let r=e.querySelector($r);for(;r?.parentElement&&r.parentElement!==e;)r=r.parentElement;return r?.nextElementSibling??e.children[1]??null})(t);if(r){var a=r.parentElement||t;S&&S!==t&&Bo(S),x&&x!==a&&(Bo(x),x.classList.remove("crate-np-wrap")),x=a,S=t,(w=r).classList.add("crate-np-info"),a.classList.add("crate-np-wrap");let e=t.querySelector(".crate-np");e?(g=e.querySelector(".crate-np__key"),y=e.querySelector(".crate-np__meta"),(b=e.querySelector(".crate-nextup"))||(b=A("span","crate-nextup"),e.appendChild(b))):(e=A("div","crate-np"),g=A("span","crate-np__key"),y=A("span","crate-np__meta"),b=A("span","crate-nextup"),e.append(g,y,b)),jo(r,C=e);var n,t=t||a;return No(t,r,e),n=t,Fo(),n&&"function"==typeof MutationObserver&&(Nr=new MutationObserver(e=>{e.some(e=>!C||e.target!==C&&!C.contains(e.target))&&k.nowPlaying&&No(n,w,C)})).observe(n,{childList:!0,subtree:!0,characterData:!0}),1}}else Io()}function Ro(){b&&(b.textContent="",b.className="crate-nextup",delete b.dataset.sig,b.removeAttribute("title"),b.removeAttribute("aria-label"))}async function zo(e,t,r){var a,n,i;b&&e&&((k.key||k.camelot)&&(a=(n=(n=(n=Spicetify?.Queue?.nextTracks?.[0])?.contextTrack?.uri||n?.uri||null)&&n.startsWith("spotify:track:")?n:null)?n.split(":")[2]:null)?(a=await xn(a),t===Fr&&Spicetify?.Player?.data?.item?.uri===r&&b&&b.isConnected&&a&&((r=(t=E(a.key,a.mode))?Tn(e,a):null)&&"unknown"!==r.level?(e=Mr(r),i=["Next in queue: "+Un(t)],(a=Sa(a.tempo).bpm)&&i.push(a+" BPM"),i.push(e),r.summary&&i.push(r.summary),a=i.join(" · "),i=[n,t,r.level,e,a,k.chipStyle].join("|"),b.dataset.sig!==i&&(b.dataset.sig=i,b.className="crate-nextup crate-nextup--"+r.level,b.textContent="",(n=A("span","crate-nextup__icon crate-nextup__icon--next")).innerHTML=rt,(i=A("span","crate-nextup__icon crate-nextup__icon--fit")).innerHTML=Er[r.level]||nt,b.append(n,Wn(t,{small:!0}),i,A("span","crate-nextup__word",e)),b.title=a,b.setAttribute("aria-label",a))):Ro())):Ro())}function qo(){g&&(g.textContent="",delete g.dataset.sig),y&&(y.textContent=""),Ro()}async function Oo(){var e=++Fr;if(k.nowPlaying){if(g&&y&&w&&C?.isConnected){jo(w,C);var t=S||x;t&&No(t,w,C)}else{t=To();if(!t||!$o(t))return}var r,a,n,i,o,l,t=Spicetify?.Player?.data?.item?.uri;t&&t.includes("track")&&"local"!==t.split(":")[1]?(r=await xn(t.split(":")[2]),e===Fr&&Spicetify?.Player?.data?.item?.uri===t&&k.nowPlaying&&g&&y&&(r?(l=[i=t,(n=r).key,n.mode,n.tempo,k.key,k.camelot,k.chipStyle,Vn().matchNowPlaying].join("|"),g.dataset.sig===l&&g.firstChild||(g.dataset.sig=l,g.textContent="",(k.key||k.camelot)&&(l=E(n.key,n.mode),o=bi(n.key,n.mode,{showKey:k.key,showCamelot:k.camelot}))&&(o=On(k.camelot&&l?l:"",o,{interactive:Boolean(l),pressed:Boolean(Vn().matchNowPlaying),camelot:l||"",tempo:n.tempo,source:n.source||n.keySource||"audio-features",uri:i,nowPlaying:!0,ariaLabel:l?xa(n.key,n.mode)+` (${l}) — click to match Now Playing`:void 0}),i!==Tr&&(o.classList.add("crate-animate"),Tr=i),g.appendChild(o))),n=r,y.textContent="",l=[],k.bpm&&(a=wi(n.tempo))&&l.push(a),l.push(...ki(n,k)),a=l.join(" · "),y.textContent!==a&&(y.textContent=a),Zn(E(r.key,r.mode),r.tempo),await zo(r,e,t)):(qo(),Zn(null,null)))):(qo(),Zn(null,null))}else Io()}function Uo(){Fo(),Ir&&(Ir(),Ir=null)}function I(e,t=!1){"undefined"!=typeof Spicetify&&Spicetify?.showNotification&&Spicetify.showNotification(e,t,t?6e3:4e3)}function Wo(e){var t;return e?[e.codec?String(e.codec).toUpperCase():"",[(t=e.bit_depth??e.bits_per_sample)?t+"-bit":"","number"!=typeof(t=e.sample_rate_hz??e.sample_rate)||!Number.isFinite(t)||t<=0?"":(t=Math.round(t/1e3*10)/10,Number.isInteger(t)?t+" kHz":t.toFixed(1)+" kHz")].filter(Boolean).join("/")].filter(Boolean).join(" "):""}function Ho(e){return"number"!=typeof e||!Number.isFinite(e)||e<0?"":(e=Math.round(e),Math.floor(e/60)+":"+String(e%60).padStart(2,"0"))}function Ko(e,t=null){var r=String(e||"").split(":")[2]||"",a=r?_[r]:null,n=(n=e,r=r,(t=t)?"function"==typeof t.get?t.get(n)??t.get(r)??null:"object"==typeof t?t[n]??t[r]??null:null:null),t=n?.title&&n?.artist?null:(e=>{var t,r,a,n;if("undefined"!=typeof document&&"function"==typeof document.querySelector)for(t of document.querySelectorAll?.("[data-crate-uri]")??[])if(t?.dataset?.crateUri===e)return r=t.querySelector?.('a[href*="/track/"]')?.textContent?.trim()||"",a=Array.from(t.querySelectorAll?.('a[href*="/artist/"]')??[]).map(e=>e.textContent?.trim()).filter(Boolean),n=t.querySelector?.('a[href*="/album/"]')?.textContent?.trim()||"",{title:r,artist:a.join(", "),album:n};return null})(e),r={},e=n?.title||t?.title||"",i=n?.artist||t?.artist||"",t=n?.album||t?.album||"",o=n?.isrc??a?.isrc??null,l=Number.isFinite(n?.duration_ms)&&0<n.duration_ms?n.duration_ms:Number.isFinite(a?.duration_ms)&&0<a.duration_ms?a.duration_ms:null,s=Number.isFinite(a?.tempo)&&0<a.tempo?a.tempo:Number.isFinite(n?.tempo)&&0<n.tempo?n.tempo:null,c=(a?E(a.key,a.mode):null)||n?.camelot||null,d=a&&Number.isInteger(a.key)&&0<=a.key&&(0===a.mode||1===a.mode)?xa(a.key,a.mode):n?.name||n?.key||null,u=Number.isFinite(a?.energy)?a.energy:Number.isFinite(n?.energy)?n.energy:null,a=a?.release_date||n?.year||n?.release_date||"";return e&&(r.title=e),i&&(r.artist=i),t&&(r.album=t),o&&(r.isrc=o),null!=l&&(r.duration_ms=l),null!=s&&(r.bpm=s),d&&(r.key=d),c&&(r.camelot=c),null!=u&&(r.energy=u),a&&(r.year=String(a)),0<Object.keys(r).length?r:void 0}async function Vo(e,{folder:t,openInBrowser:r=k.openInBrowser,signal:a,loadFolderFn:n=lo,ensureWritableFn:i=co,hasFileInFolderFn:o=async function(e,t){if(!e||!t||"function"!=typeof e.getFileHandle)return!1;try{return await e.getFileHandle(t,{create:!1}),!0}catch{return!1}},writeIntoFolderFn:l=async function(t,e,r){t=await(await t.getFileHandle(e,{create:!0})).createWritable();try{await t.write(r),await t.close()}catch(e){throw await t.abort?.().catch(()=>{}),e}},fetchFileFn:s=async function(e,{signal:t}={}){var{signal:t,cleanup:r}=D(t,pr);try{var a,n=await fetch(N()+"/files/"+encodeURIComponent(e.id),{headers:F({json:!1}),signal:t});if(n.ok)return{blob:await n.blob(),name:ro(e)};throw a=await n.json().catch(()=>({})),new Error(a.error||Yi(n.status))}finally{r()}},saveBlobFn:c=function(e,t){let r=URL.createObjectURL(e);(e=A("a")).href=r,e.download=t,e.rel="noopener",document.body.appendChild(e),e.click(),e.remove(),setTimeout(()=>URL.revokeObjectURL(r),12e4)},openUrlFn:d=e=>"undefined"!=typeof window?window.open?.(e,"_blank","noopener"):null,notifyFn:u=I}={}){var p=ro(e),t=void 0!==t?t:await n();if(t&&await i(t)){if(await o(t,p))return u(`Skipped ${p} — already in ${t.name}.`),{method:"skipped",name:p,folder:t.name};try{var f=(await s(e,{signal:a})).blob;return await l(t,p,f),u(`Saved ${p} to ${t.name}.`),{method:"folder",name:p,folder:t.name}}catch(e){console.warn("Diaton: writing to the chosen folder failed, falling back",e)}}if(r){n=no(e);if(n)if(d(n))return u(`Opened in your browser — ${p} will land in its downloads folder.`),{method:"browser",name:p}}try{var{blob:m,name:h}=await s(e,{signal:a});return c(m,h),u(`Sent ${h} to the browser. If nothing appeared, Settings → Downloads has a link.`),{method:"blob",name:h}}catch(e){return u("Kept on the bridge only: "+e.message,!0),{method:"bridge-only",name:p,error:e}}}function Go(f,{expectedDurationMs:m=null}={}){return new Promise(t=>{let r=!1,a=e=>{r||(r=!0,"undefined"!=typeof document&&document.removeEventListener("keydown",n,!0),Spicetify?.PopupModal?.hide?.(),t(e))},n=e=>{"Escape"===e.key&&(e.preventDefault(),e.stopPropagation(),a(null))};var i=A("div","crate-picker"),e=Number.isFinite(m)&&0<m?` Spotify length: ${Ho(m/1e3)}.`:"";i.appendChild(A("p","crate-picker__hint","Several Tidal versions match. Pick the one to download:"+e));for(let e of f.candidates||[]){var o=A("div","crate-picker__item"),l=(o.setAttribute("role","button"),o.tabIndex=0,A("div","crate-picker__title")),s=A("span",null,e.version?e.title+" · "+e.version:e.title),c=[e.artist,e.album,e.year].filter(Boolean),s=(l.appendChild(s),0<c.length&&l.appendChild(A("span","crate-picker__meta"," — "+c.join(" · "))),o.appendChild(l),A("div","crate-drawer__actions")),c=e.duration_seconds??e.duration_s,l=Ho(c),d=(d=m,"number"!=typeof(c=c)||!Number.isFinite(c)||"number"!=typeof d||!Number.isFinite(d)||d<=0?null:{delta:c=Math.round(c-d/1e3),label:0===c?"±0s":(0<c?"+":"")+c+"s",rough:5<Math.abs(c)}),c=Wo(e),u=[],d=(l&&u.push(d?`${l} (${d.label}${d.rough?" ⚠":""})`:l),c&&u.push(c),e.explicit&&u.push("Explicit"),0<u.length&&s.appendChild(A("span","crate-picker__meta",u.join(" · "))),e.url||(null!=e.id?Ji(e.id):""));d&&((l=A("a","crate-btn crate-btn--ghost","Open on Tidal")).href=d,l.target="_blank",l.rel="noopener noreferrer",l.addEventListener("click",e=>{e.stopPropagation()}),s.appendChild(l)),o.appendChild(s);let t=()=>a(e.id);o.addEventListener("click",t),o.addEventListener("keydown",e=>{"Enter"!==e.key&&" "!==e.key||(e.preventDefault(),t())}),i.appendChild(o)}var e=A("div","crate-drawer__actions"),p=A("button","crate-btn crate-btn--ghost","Cancel");p.type="button",p.addEventListener("click",()=>a(null)),e.appendChild(p),i.appendChild(e),"undefined"!=typeof document&&document.addEventListener("keydown",n,!0),Spicetify.PopupModal.display({title:"Choose a version",content:i})})}async function Qo(e,{folder:t,metadata:r,signal:a,deliverOpts:n}={}){var i,o,e=await(async(e,{metadata:t,format:r,signal:a})=>{e={url:e},t&&"object"==typeof t&&(e.metadata=t),(t=r??k.downloadFormat)&&(e.format=t);var{signal:r,cleanup:t}=D(a,ur);try{var n,i=await fetch(N()+"/jobs",{method:"POST",headers:F(),body:JSON.stringify(e),signal:r}),o=await i.json().catch(()=>({}));if(i.ok)return o;throw(n=new Error(o.error||Yi(i.status))).status=i.status,n}finally{t()}})(e,{metadata:r,format:k.downloadFormat,signal:a}),r=(I(`Queued download (${String(e.id||"").slice(0,6)})…`),await to(e.id,{signal:a}));return"downloaded"===r.status||"exists"===r.status?(e=Wo(r.audio),i=ro(r),Array.isArray(r.warnings)&&0<r.warnings.length&&I("Warning: "+r.warnings[0],!0),r.saved_locally?(I("exists"===r.status?"Already in your folder: "+i:"Saved "+i+(e?` (${e})`:"")),{outcome:"exists"===r.status?"skipped":"saved",job:r,delivery:{method:"local",name:i}}):(I(`${"exists"===r.status?"Already on bridge":"Ready"}: `+((i=r.track)?(o=i.artist||(Array.isArray(i.artists)?i.artists.join(", "):""),i.title?o?i.title+" — "+o:i.title:o||"track"):"track")+(e?` (${e})`:"")),k.saveToDevice?{outcome:"skipped"===(i=await Vo(r,{folder:t,signal:a,...n})).method?"skipped":"saved",job:r,delivery:i}:{outcome:"saved",job:r,delivery:{method:"bridge-only",name:ro(r)}})):{outcome:r.status,job:r}}async function Yo(e,{folder:t,metadata:r,signal:a,chooseCandidateFn:n,deliverOpts:i}={}){e=await Qo((e=>{var t=String(e||"").split(":")[2];if(t)return"https://open.spotify.com/track/"+t;throw new Error("Invalid Spotify track URI: "+e)})(e),{folder:t,metadata:r,signal:a,deliverOpts:i});return"saved"===e.outcome||"skipped"===e.outcome?e.outcome:"needs_selection"===e.outcome?null==(n=await(n??Go)(e.job,{expectedDurationMs:r?.duration_ms??null}))?"cancelled":"saved"===(n=await Qo(Ji(n),{folder:t,metadata:r,signal:a,deliverOpts:i})).outcome||"skipped"===n.outcome?n.outcome:(I("Download failed: "+(n.job?.error||n.outcome),!0),"failed"):(I("Download failed: "+(e.job?.error||e.outcome),!0),"failed")}async function Zo(e,{onProgress:s,trackMetaMap:c,signal:d,loadFolderFn:t=lo,ensureWritableFn:r=co,chooseCandidateFn:u,deliverOpts:p,ensureReadyFn:a=async function({statusFn:e=io,openSettingsFn:t=So,notifyFn:r=I,now:a=Date.now}={}){return a()-zr<Rr||((e=await e()).ready?(zr=a(),!0):(a=e.steps.find(e=>!e.ok),r(e.reachable?"Downloads need one more step: "+(a?.label??"setup"):e.local?"Downloads need the Diaton helper. Setup is in Diaton settings.":"The bridge did not answer: "+(e.error||"check its URL and token"),!0),t({section:"downloads"}),!1))}}={}){var n={saved:0,skipped:0,failed:0,cancelled:0,total:0};if(!ga())return I("A remote bridge needs its token. Add it in Diaton settings.",!0),So({section:"downloads"}),n;if(Vi()&&!await a())return n;let f=(e=>{var t,r=new Set,a=[];for(t of e||[])"string"!=typeof t||!t.startsWith("spotify:track:")||r.has(t)||(r.add(t),a.push(t));return a})(e);if(0===f.length)return{saved:0,skipped:0,failed:0,cancelled:0,total:0};let m=null;k.saveToDevice&&!Vi()&&(a=await t())&&await r(a,{request:!0})&&(m=a);n=async()=>{let t=0,r=0,a=0,n=0;for(let e=0;e<f.length&&!d?.aborted;e+=1){var i=f[e],o=(s?.({index:e,done:e,total:f.length,uri:i,status:"running",saved:t,skipped:r,failed:a,cancelled:n}),Ko(i,c));try{var l=await Yo(i,{folder:m,metadata:o,signal:d,chooseCandidateFn:u,deliverOpts:p});"saved"===l?t+=1:"skipped"===l?r+=1:"cancelled"===l?n+=1:a+=1}catch(e){if("AbortError"===e?.name||d?.aborted)break;a+=1,I("Download failed: "+e.message,!0)}s?.({index:e,done:e+1,total:f.length,uri:i,status:"done",saved:t,skipped:r,failed:a,cancelled:n})}var e;return 1<f.length&&(e=[t+" saved"],0<r&&e.push(r+" skipped"),0<n&&e.push(n+" cancelled"),0<a&&e.push(a+" failed"),I(`Downloads: ${e.join(", ")} (${f.length} total)`)),{saved:t,skipped:r,failed:a,cancelled:n,total:f.length}},e=qr.then(n,n);return qr=e.catch(()=>{}),e}function Xo(e,t){if(e.textContent="",null!=t)if(Array.isArray(t))for(var r of t)null!=r&&e.appendChild(r);else"string"==typeof t?e.textContent=t:e.appendChild(t)}function Jo(e){try{e?.focus?.()}catch{}}function el(e){var t="undefined"!=typeof document?document.activeElement:null;return t&&t!==e&&e.contains?.(t)?t.dataset?.crateFocus||"":null}function tl(t,r,a){if(null!==a){let e=null;if(a)for(var n of r.querySelectorAll?.("[data-crate-focus]")??[])if(n.dataset?.crateFocus===a&&!n.disabled){e=n;break}Jo(e??t)}}function rl(){if(Or){var e=Or;Or=null,"undefined"!=typeof document&&document.removeEventListener("keydown",e.onKeyDown,!0),e.root.classList?.remove("crate-drawer--open"),e.root.remove?.(),e.controller.signal.aborted||e.controller.abort(new DOMException("Drawer closed","AbortError"));try{e.onClose?.()}catch(e){console.warn("Diaton: drawer onClose handler failed",e)}if(e.previousFocus&&e.previousFocus.isConnected)try{e.previousFocus.focus()}catch{}}}function al({title:e="",subtitle:t="",body:r=null,footer:a=null,onClose:n}={}){Or&&rl();var i="undefined"!=typeof document&&document.activeElement?document.activeElement:null,o=new AbortController;let l=A("aside","crate-drawer");l.setAttribute("role","dialog"),l.setAttribute("aria-modal","false"),l.tabIndex=-1;var s=A("div","crate-drawer__head"),c=A("div");let d=A("h2","crate-drawer__title",e),u=(d.id="crate-drawer-title",l.setAttribute("aria-labelledby",d.id),c.appendChild(d),A("div","crate-picker__hint",t));u.setAttribute("role","status"),u.setAttribute("aria-live","polite"),u.setAttribute("aria-atomic","true"),u.hidden=!t,c.appendChild(u);e=A("button","crate-drawer__close","×");e.type="button",e.setAttribute("aria-label","Close drawer"),e.addEventListener("click",()=>rl()),s.append(c,e);let p=A("div","crate-drawer__body"),f=(Xo(p,r),A("div","crate-drawer__foot"));Xo(f,a),f.hidden=null==a,l.append(s,p,f),document.body.appendChild(l),l.offsetWidth,l.classList.add("crate-drawer--open"),Jo(l);t=e=>{"Escape"===e.key&&(e.preventDefault(),e.stopPropagation(),e.stopImmediatePropagation?.(),rl())};return document.addEventListener("keydown",t,!0),Or={root:l,controller:o,onClose:n,onKeyDown:t,previousFocus:i},{root:l,bodyEl:p,footerEl:f,signal:o.signal,setTitle(e){d.textContent=e??""},setSubtitle(e){u.textContent=e??"",u.hidden=!e},setBody(e){var t=el(p);Xo(p,e),tl(l,p,t)},setFooter(e){var t=el(f);Xo(f,e),f.hidden=null==e,tl(l,f,t)},close:rl}}function nl(e){return String(e??"").replace(Wr," ").trim()}function il(e,t){var r;return t&&"function"==typeof t.get?(r=String(e?.uri||""),e=e?.id||r.split(":")[2]||"",nl(t.get(e)||t.get(r)||"")):""}function ol(e){var t=M(e?.camelot)??E(e?.key,e?.mode)??"";let r="";"string"==typeof e?.name&&e.name&&"XX"!==e.name?r=e.name:t&&(a=wa(t),r=a?xa(a.key,a.mode):"");var a="number"==typeof e?.tempo&&Number.isFinite(e.tempo)&&0<e.tempo?e.tempo:null,n="number"==typeof e?.energy&&Number.isFinite(e.energy)?Math.round(e.energy):null,i="number"==typeof e?.duration_ms&&Number.isFinite(e.duration_ms)&&0<e.duration_ms?Math.round(e.duration_ms/1e3):"number"==typeof e?.duration&&Number.isFinite(e.duration)&&0<e.duration?Math.round(e.duration):-1,o=nl(e?.title||e?.id||""),l=nl(e?.artist||""),e=nl(e?.uri||e?.location||e?.id||"");return{title:o,artist:l,writtenKey:r,camelot:t,bpm:a,energy:n,durationSec:i,uri:e}}function ll(e){let t=String(e??"");return"number"!=typeof e&&Hr.test(t)&&(t="'"+t),/[",\r\n]/.test(t)?`"${t.replace(/"/g,'""')}"`:t}function sl(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;")}function cl(e,{playlistName:t="Diaton Set",locations:i}={}){e=Array.isArray(e)?e:[],t=sl(nl(t)||"Diaton Set");let o=[],l=[];return e.forEach((e,t)=>{var t=t+1,r=ol(e),a=(a=r.writtenKey,n=r.camelot,a?a.replace(/♯/g,"#").replace(/♭/g,"b"):n||""),n=[`TrackID="${t}"`,`Name="${sl(r.title)}"`,`Artist="${sl(r.artist)}"`,`AverageBpm="${null!==r.bpm?r.bpm.toFixed(2):"0.00"}"`,`Tonality="${sl(a)}"`],r=(0<r.durationSec&&n.push(`TotalTime="${r.durationSec}"`),r.camelot&&n.push(`Comments="${sl(r.camelot)}"`),a=il(e,i),(a=String(a??"").replace(/\\/g,"/").replace(/^\/+/,""))?"file://localhost/"+a.split("/").map((e,t)=>0===t&&/^[A-Za-z]:$/.test(e)?e:encodeURIComponent(e)).join("/"):"");r&&n.push(`Location="${sl(r)}"`),o.push(`    <TRACK ${n.join(" ")}/>`),l.push(`        <TRACK Key="${t}"/>`)}),['<?xml version="1.0" encoding="UTF-8"?>','<DJ_PLAYLISTS Version="1.0.0">',`  <PRODUCT Name="Diaton" Version="${Ur}" Company="Diaton"/>`,`  <COLLECTION Entries="${e.length}">`,...o,"  </COLLECTION>","  <PLAYLISTS>",'    <NODE Type="0" Name="ROOT" Count="1">',`      <NODE Name="${t}" Type="1" KeyType="0" Entries="${e.length}">`,...l,"      </NODE>","    </NODE>","  </PLAYLISTS>","</DJ_PLAYLISTS>"].join("\n")}function dl(e){return"number"==typeof e&&Number.isFinite(e)&&0<e}function ul(e){return"number"==typeof e&&Number.isFinite(e)}function pl(e,t=e){var r,a,n,i,o,l,s;return e&&t&&dl(r=t.tempo??e.tempo)&&(a=M(t.camelot??e.camelot)??E(t.key??e.key,t.mode??e.mode))?(l=wa(a),n=ba(i=t.key??e.key,o=t.mode??e.mode)?i:l.key,i=ba(i,o)?o:l.mode,o=ul(t.energy)?t.energy:ul(e.energy)?e.energy:null,t="number"==typeof(l=t.time_signature??t.timeSignature??e.time_signature??e.timeSignature)&&Number.isFinite(l)&&0<l?Math.round(l):null,l="string"==typeof e.uri?e.uri:"",s=e.id??(l.startsWith("spotify:track:")?l.split(":")[2]??"":""),{uri:l,id:s,title:e.title||e.name||s,artist:e.artist||"",key:n,mode:i,name:xa(n,i),camelot:a,tempo:r,energy:o,time_signature:t}):null}function fl(e){return"warmup-peak"===e?"build":"peak-cooldown"===e?"cooldown":"steady"}function ml(e){var t,r=e.map(e=>e.energy).filter(ul),a=e.map(e=>e.tempo).filter(dl),n=r.length?Math.min(...r):0,i=(r.length?Math.max(...r):100)-n,o=a.length?Math.min(...a):60,l=(a.length?Math.max(...a):180)-o,s=new Map;for(t of e){var c=ul(t.energy),d=dl(t.tempo),c=c?0<i?(t.energy-n)/i:t.energy/100:null,d=d?0<l?(t.tempo-o)/l:.5:null;let e=.5;null!==c&&null!==d?e=.7*c+.3*d:null!==c?e=c:null!==d&&(e=d),s.set(t,Math.max(0,Math.min(1,e)))}return s}function hl(e,t,r,a,n){return"warmup-peak"!==a&&"peak-cooldown"!==a?0:(t=1<r?t/(r-1):0,r="warmup-peak"===a?t:1-t,a=n.get(e)??.5,Kr*(1-Math.abs(a-r)))}function vl(e,t,r){return Nn(e,t,{bias:r})}function gl(t,r,a,n,i,o){var l=t.length,r=Math.max(0,r),s=Math.min(l-1,a);let c=0;var a=Math.max(1,r),d=Math.min(l-1,s+1);for(let e=a;e<=d;e+=1)c+=n(t[e-1],t[e]);if(o)for(let e=r;e<=s;e+=1)c+=hl(t[e],e,l,i,o);return c}function yl(e,t,r){let a=t,n=r;for(;a<n;)[e[a],e[n]]=[e[n],e[a]],a+=1,--n}function bl(l,{arc:s="smooth",lockStart:e=!0}={}){let c=l.length;if(!(c<3)){let n=fl(s);var d="smooth"===s?null:ml(l),u=e?1:0,p=Gr;let i=new Map,o=(l.forEach((e,t)=>i.set(e,t)),new Map);var f=(e,t)=>{var r=i.get(e)*c+i.get(t);let a=o.get(r);return void 0===a&&(a=vl(e,t,n),o.set(r,a)),a};for(let e=0;e<Vr;e+=1){let r=!1;for(let e=u;e<c-1;e+=1){var t=gl(l,e,e+1,f,s,d),a=([l[e],l[e+1]]=[l[e+1],l[e]],gl(l,e,e+1,f,s,d));t+Qr<a?r=!0:[l[e],l[e+1]]=[l[e+1],l[e]]}for(let t=u;t<c-1;t+=1){var m=Math.min(c-1,t+p);for(let e=t+2;e<=m;e+=1){var h=gl(l,t,e,f,s,d),v=(yl(l,t,e),gl(l,t,e,f,s,d));h+Qr<v?r=!0:yl(l,t,e)}}for(let n=u;n<c;n+=1){var g=l[n];let e=-1,a=Qr;var y=(0<n&&n+1<c?f(l[n-1],l[n+1]):0)-(0<n?f(l[n-1],g):0)-(n+1<c?f(g,l[n+1]):0),b=Math.max(u,n-p),w=Math.min(c-1,n+p);for(let r=b;r<=w;r+=1)if(r!==n&&r!==n-1){var k=r<n?0<r?l[r-1]:null:l[r],_=r<n?l[r]:r+1<c?l[r+1]:null,k=(k?f(k,g):0)+(_?f(g,_):0)-(k&&_?f(k,_):0);let t=0;if(d)if(t=hl(g,r,c,s,d)-hl(g,n,c,s,d),r<n)for(let e=r;e<n;e+=1)t+=hl(l[e],e+1,c,s,d)-hl(l[e],e,c,s,d);else for(let e=n+1;e<=r;e+=1)t+=hl(l[e],e-1,c,s,d)-hl(l[e],e,c,s,d);_=y+k+t;_>a&&(a=_,e=r)}0<=e&&(l.splice(n,1),l.splice(e,0,g),r=!0)}if(!r)break}}return l}function wl(e,{startUri:t=null,arc:r="smooth"}={}){if(!Array.isArray(e)||0===e.length)return[];if(1===e.length)return e.slice();for(var a="warmup-peak"===r||"peak-cooldown"===r?r:"smooth",n=fl(a),i=e.slice(),o="smooth"===a?null:ml(i),l=i.length,r=((a,t,n,i)=>{if(t){var e=a.findIndex(e=>e.uri===t);if(0<=e)return e}if("warmup-peak"===n||"peak-cooldown"===n){let t=0,r="warmup-peak"===n?1/0:-1/0;for(let e=0;e<a.length;e+=1){var o=i.get(a[e])??.5;("warmup-peak"===n?o<r:o>r)&&(r=o,t=e)}return t}if(0===(e=a.map(e=>e.tempo).filter(dl).sort((e,t)=>e-t)).length)return 0;var r=e[Math.floor(e.length/2)];let l=-1,s=1/0;for(let e=0;e<a.length;e+=1){var c=a[e].tempo;dl(c)&&(c=Math.abs(c-r))<s&&(s=c,l=e)}return 0<=l?l:0})(i,t,a,o),s=[i.splice(r,1)[0]];0<i.length;){var c=s[s.length-1],d=s.length;let t=0,r=-1/0;for(let e=0;e<i.length;e+=1){var u=i[e],u=vl(c,u,n)+(o?hl(u,d,l,a,o):0);u>r&&(r=u,t=e)}s.push(i.splice(t,1)[0])}return bl(s,{arc:a,lockStart:Boolean(t&&s[0]?.uri===t)})}function j(e,t=!1){"undefined"!=typeof Spicetify&&Spicetify?.showNotification&&Spicetify.showNotification(e,t)}function kl(t){var e=A("button","crate-btn crate-btn--ghost crate-btn--icon");return e.type="button",e.dataset.crateFocus="preview:"+t,e.innerHTML=Xr,e.title="Preview",e.setAttribute("aria-label","Preview"),e.addEventListener("click",e=>{e.stopPropagation(),_l(t)}),e}function _l(e){try{if(Spicetify?.Player?.playUri)return Spicetify.Player.playUri(e),!0;if(Spicetify?.Platform?.PlayerAPI?.play)return Spicetify.Platform.PlayerAPI.play({uri:e}),!0}catch(e){j("Could not preview: "+e.message,!0)}return!1}async function xl(e){e=(Array.isArray(e)?e:[e]).filter(Boolean);if(0===e.length)return!1;e=e.map(e=>({uri:e}));try{return"function"==typeof Spicetify?.Platform?.PlayerAPI?.addToQueue?(await Spicetify.Platform.PlayerAPI.addToQueue(e),!0):"function"==typeof Spicetify?.addToQueue?(await Spicetify.addToQueue(e),!0):(j("Queue API is not available in this Spotify client",!0),!1)}catch(e){return j("Could not queue tracks: "+e.message,!0),!1}}async function Sl(e,t){var r=(Array.isArray(t)?t:[]).filter(Boolean);if(0===r.length)return null;t=Spicetify?.Platform;try{if("function"==typeof t?.RootlistAPI?.createPlaylist&&"function"==typeof t?.PlaylistAPI?.add){var a=await t.RootlistAPI.createPlaylist(e,{before:"start"}),n="string"==typeof a?a:a?.uri;if(n)return await t.PlaylistAPI.add(n,r,{after:"end"}),j(`Saved new playlist "${e}" (${r.length} tracks)`),n;throw new Error("Spotify did not return a playlist URI")}if("function"!=typeof Spicetify?.CosmosAsync?.post)return j("Playlist creation is not available in this Spotify client",!0),null;var i=await Spicetify.CosmosAsync.post("https://api.spotify.com/v1/me/playlists",{name:e,public:!1}),o=i?.id,l=i?.uri||(o?"spotify:playlist:"+o:null);if(!o)throw new Error("Spotify did not return a playlist ID");for(let e=0;e<r.length;e+=100)await Spicetify.CosmosAsync.post(`https://api.spotify.com/v1/playlists/${o}/tracks`,{uris:r.slice(e,e+100)});return j(`Saved new playlist "${e}" (${r.length} tracks)`),l}catch(e){return j("Could not save playlist: "+e.message,!0),null}}function Cl(e,t,r){e=new Blob([e],{type:r});let a=URL.createObjectURL(e);r=A("a");r.href=a,r.download=t,r.rel="noopener",document.body.appendChild(r),r.click(),r.remove(),setTimeout(()=>URL.revokeObjectURL(a),6e4)}function Al(e){var t,r=new Map;for(t of e||[])t?.uri&&r.set(t.uri,t);return r}function Ml(e){var t=(e?.id?_[e.id]:null)??e?.info??null,r=pl(e,t??e);return r?{...r,album:e.album||"",duration_ms:e.duration_ms??t?.duration_ms??null,isrc:e.isrc??t?.isrc??null,year:t?.release_date||e.year||""}:null}function El(e){return e.map((e,t)=>{return t=t,r=Sa((e=e).tempo),""+(t+1)+`. ${e.artist?e.artist+" — ":""}${e.title} · ${e.camelot||"?"} · ${r.bpm} BPM`;var r}).join("\n")}function Pl(e,{startUri:r=null,arc:t="smooth"}={}){let a=Array.isArray(e)?e.slice():[],n=Zr.some(e=>e.id===t)?t:"smooth",i=!1,o=new Set,l=()=>{var e=i?a.filter(e=>!o.has(e.uri)):a,t=r&&e.some(e=>e.uri===r)?r:null,e=wl(e,{startUri:t,arc:n});return{ordered:e,analysis:(t=>{if(!Array.isArray(t)||t.length<2)return{totalScore:0,averageScore:0,seams:[],roughIndices:[],outlierIndices:[]};var r=[],a=[];let n=0;for(let e=1;e<t.length;e+=1){var i=Tn(t[e-1],t[e]);n+=i.score,r.push({index:e,fromIndex:e-1,toIndex:e,from:t[e-1],to:t[e],...i}),"clash"===i.level&&a.push(e)}var o=[];for(let e=0;e<t.length;e+=1){var l=[0<e?r[e-1]:null,e<t.length-1?r[e]:null].filter(Boolean);0<l.length&&l.every(e=>"clash"===e.level)&&o.push(e)}return{totalScore:n,averageScore:n/r.length,seams:r,roughIndices:a,outlierIndices:o}})(e),arc:n,excludeOutliers:i,excludedCount:i?o.size:0}},s=l();return{getState(){return s},setArc(t){return Zr.some(e=>e.id===t)&&(n=t,s=l()),s},toggleExcludeOutliers(){if(i)return i=!1,o=new Set,s=l();var e,t=new Set;for(e of 0<s.analysis.outlierIndices.length?s.analysis.outlierIndices:s.analysis.roughIndices){if(a.length-t.size<=2)break;var r=s.ordered[e];r?.uri&&t.add(r.uri)}return 0<t.size&&(i=!0,o=t,s=l()),s}}}function Ll(e){if("undefined"==typeof document||"function"!=typeof document.querySelectorAll)return null;for(var t of document.querySelectorAll("[data-crate-uri]"))if(t?.dataset?.crateUri===e)return{title:t.querySelector?.('a[href*="/track/"]')?.textContent?.trim()||"",artist:Array.from(t.querySelectorAll?.('a[href*="/artist/"]')??[]).map(e=>e.textContent?.trim()).filter(Boolean).join(", "),album:t.querySelector?.('a[href*="/album/"]')?.textContent?.trim()||""};var r,a=globalThis.Spicetify?.Player?.data?.item;return a?.uri===e&&a?.name?(r=(a.artists||[]).map(e=>e?.name).filter(Boolean).join(", "),{title:a.name,artist:r,album:a.album?.name||""}):null}function Dl(e,t){return`${String(e||"Diaton Set").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60)||"diaton-set"}.`+t}function Bl(p,f){var e=A("div","crate-drawer__actions"),t=(s,c,d,u)=>{s.addEventListener("click",async()=>{if(!s.disabled){s.disabled=!0;try{var e=p(),t=await(async({signal:t}={})=>{var r,a=new Map;if(Vi()){let e=[];try{e=await ao({signal:t,limit:1e3})}catch{return a}for(var n of e)n?.saved_locally&&n.file&&gr.has(n.status)&&(r=/\/track\/([A-Za-z0-9]+)/.exec(String(n.url||""))?.[1])&&!a.has(r)&&a.set(r,String(n.file))}return a})(),r=(Cl(d(e,t),Dl(f,c),u),a=c,l=t,n=(e??[]).filter(e=>il(e,l)).length,0===(i=e.length)?"":n===i?`Exported ${i} track${1===i?"":"s"}, all linked to your downloaded files.`:(o="xml"===a?"the rest carry name, key and BPM only":"the rest are Spotify links, which most players cannot open",0===n?`None of these ${i} tracks are downloaded. ${"xml"===a?"Rekordbox":"A player"} can only load files on this computer, so ${o.replace("the rest","they")}.`:`Linked ${n} of ${i} tracks to your downloaded files; ${o}.`));r&&j(r)}finally{s.disabled=!1}var a,n,i,o,l}})},r=A("button","crate-btn crate-btn--ghost","M3U8"),a=(r.type="button",r.dataset.crateFocus="export:m3u8",t(r,"m3u8",(e,t)=>{var r,[e,{title:t,locations:a}]=[e,{title:f,locations:t}],n=["#EXTM3U"];(t=nl(t))&&n.push("#PLAYLIST:"+t);for(r of e??[]){var i=ol(r),o=[],o=(i.camelot&&o.push(i.camelot),null!==i.bpm&&o.push(Math.round(i.bpm)+" BPM"),0<o.length&&n.push("# "+o.join(" · ")),i.artist?i.artist+" - "+i.title:i.title);n.push(`#EXTINF:${i.durationSec},`+o),n.push(il(r,a)||i.uri)}return n.join("\n")},"audio/x-mpegurl;charset=utf-8"),A("button","crate-btn crate-btn--ghost","Rekordbox XML")),t=(a.type="button",a.dataset.crateFocus="export:xml",t(a,"xml",(e,t)=>cl(e,{playlistName:f,locations:t}),"application/xml;charset=utf-8"),A("button","crate-btn crate-btn--ghost","CSV"));t.type="button",t.dataset.crateFocus="export:csv",t.addEventListener("click",()=>{Cl((e=>{let r=["Position,Title,Artist,Key,Camelot,BPM,Energy,URI"];return(e??[]).forEach((e,t)=>{e=ol(e),t=[t+1,e.title,e.artist,e.writtenKey,e.camelot,null!==e.bpm?Math.round(e.bpm):"",null!==e.energy?e.energy:"",e.uri];r.push(t.map(ll).join(","))}),`﻿`+r.join("\n")})(p()),Dl(f,"csv"),"text/csv;charset=utf-8")});let n=A("button","crate-btn crate-btn--ghost","Copy text");return n.type="button",n.dataset.crateFocus="export:text",n.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(El(p())),n.textContent="Copied",setTimeout(()=>{n.textContent="Copy text"},1500)}catch{n.textContent="Copy failed"}}),e.append(r,a,t,n),e}async function Nl(e){var e=Array.isArray(e)?e:e?[e]:[],t=1===e.length?e[0]:null;let S=al({title:"Order as a set",subtitle:1<e.length?e.length+" selected tracks":"Reading the list…",body:A("p","crate-drawer__empty","Reading track list…")}),r;try{r=await(async(e,{signal:t,onProgress:r})=>{if(1<(e=Array.from(new Set((Array.isArray(e)?e:[]).filter(e=>"string"==typeof e&&e.startsWith("spotify:track:"))))).length){var a=e.map(e=>e.split(":")[2]).filter(Boolean).filter(e=>!_[e]);if(0<a.length&&(r?.({done:0,total:a.length}),await _n(a,{signal:t}),r?.({done:a.length,total:a.length})),t?.aborted)throw t.reason??new DOMException("Aborted","AbortError");return e.map(e=>{var t=Ll(e),r=e.split(":")[2];return{uri:e,id:r,title:t?.title||"Unknown track",artist:t?.artist||"",album:t?.album||"",duration_ms:_[r]?.duration_ms??null}})}return zn({signal:t,onProgress:r})})(e,{signal:S.signal,onProgress:({done:e,total:t})=>{S.signal.aborted||0<t&&(S.setSubtitle(`Loading track details… ${e} / `+t),S.setBody(A("p","crate-drawer__empty","Loading track details…")))}})}catch(e){return"AbortError"===e?.name||S.signal.aborted?void 0:(S.close(),void j("Could not read the list: "+e.message,!0))}if(!S.signal.aborted){e=r.map(Ml).filter(Boolean);let x=((e,t)=>{let r=new Set((t||[]).map(e=>e.uri));return(e||[]).filter(e=>e?.uri&&!r.has(e.uri))})(r,e);if(e.length<2)S.setSubtitle("Not enough analysed tracks"),S.setBody(A("p","crate-drawer__empty","Not enough tracks with key and BPM data to order a set."));else{let y=Pl(e,{startUri:t}),b="",w=!1,k=null,_=()=>{k=null;let{ordered:e,analysis:a,arc:t,excludeOutliers:r,excludedCount:n}=y.getState();var i=a.roughIndices.length,i=(S.setSubtitle([e.length+" tracks",0<x.length?x.length+" left out":"",0===i?"every transition mixes":i+" clash"+(1===i?"":"es")].filter(Boolean).join(" · ")),A("div")),o=(0<x.length&&i.appendChild((e=>{var t,r=e.length,a=A("details","crate-drawer__leftout"),n=((r=A("summary","crate-drawer__leftout-summary",r+` track${1===r?" is":"s are"} left out: Spotify has no key or BPM for `+(1===r?"it":"them"))).dataset.crateFocus="leftout",a.appendChild(r),A("ul","crate-drawer__leftout-list"));for(t of e)n.appendChild(A("li","",t.artist?t.artist+" — "+t.title:t.title||t.uri));return a.appendChild(n),a})(x)),A("div","crate-drawer__section")),l=A("div","crate-drawer__pills");for(let e of Zr){var s=A("button","crate-drawer__pill"+(e.id===t?" crate-drawer__pill--active":""),e.label);s.type="button",s.dataset.crateFocus="arc:"+e.id,s.setAttribute("aria-pressed",String(e.id===t)),s.addEventListener("click",()=>{y.setArc(e.id),_()}),l.appendChild(s)}o.appendChild(l),(0<a.outlierIndices.length||0<a.roughIndices.length||0<n)&&(v=A("div","crate-drawer__actions"),h=a.outlierIndices.length||a.roughIndices.length,(h=A("button","crate-btn crate-btn--ghost",r?`Restore ${n} excluded`:`Exclude ${h} outlier`+(1===h?"":"s"))).type="button",h.dataset.crateFocus="outliers",h.addEventListener("click",()=>{y.toggleExcludeOutliers(),_()}),v.appendChild(h),o.appendChild(v)),i.appendChild(o);var c=A("div","crate-drawer__list"),d=e.slice(0,Yr);for(let r=0;r<d.length;r+=1){0<r&&(u=a.seams[r-1])&&(u=A("div","crate-drawer__seam"+("clash"===u.level?" crate-drawer__seam--rough":""),"clash"===u.level?In(u)+" · "+u.summary:u.summary),c.appendChild(u));let e=d[r];var u=A("div","crate-drawer__row"),p=(u.setAttribute("role","button"),u.tabIndex=0,u.dataset.crateFocus="row:"+e.uri,u.title="Click to preview track",A("span","crate-picker__index",String(r+1))),f=A("span","crate-picker__title"),m=(f.append(Wn(e.camelot),A("span",null,e.artist?e.title+" — "+e.artist:e.title)),A("span","crate-picker__meta",wi(e.tempo)));u.append(p,f,m);let t=()=>_l(e.uri);u.addEventListener("click",t),u.addEventListener("keydown",e=>{"Enter"!==e.key&&" "!==e.key||(e.preventDefault(),t())}),c.appendChild(u)}e.length>Yr&&c.appendChild(A("p","crate-picker__hint",`Showing the first ${Yr}. Queue, Save, and Export include all ${e.length} tracks.`)),i.appendChild(c),S.setBody(i);var h=A("div"),v=A("div","crate-drawer__actions"),o=A("button","crate-btn crate-btn--primary","Queue in Spotify");o.type="button",o.dataset.crateFocus="queue",o.addEventListener("click",async()=>{await xl(e.map(e=>e.uri))&&j(`Queued ${e.length} tracks in Spotify`)});let g=A("button","crate-btn","Save as new playlist");g.type="button",g.dataset.crateFocus="save",g.addEventListener("click",async()=>{g.disabled=!0,await Sl(`Diaton Set (${Zr.find(e=>e.id===t)?.label||"Smooth"})`,e.map(e=>e.uri)),g.disabled=!1}),v.append(o,g),ga()&&((i=A("button","crate-btn",w?"Downloading "+b:"Download set")).type="button",i.dataset.crateFocus="download",i.disabled=w,(k=i).addEventListener("click",async()=>{w=!0,b="0 / "+e.length,_(),await Zo(e.map(e=>e.uri),{trackMetaMap:Al(e),onProgress:({done:e,total:t})=>{b=e+" / "+t,k&&(k.textContent="Downloading "+b)}}),w=!1,b="",S.signal.aborted||_()}),v.appendChild(i)),h.append(v,Bl(()=>y.getState().ordered,`Diaton Set (${Zr.find(e=>e.id===t)?.label||"Smooth"})`)),S.setFooter(h)};_()}}}function Fl(e,t,{maxSuggestions:r=Jr}={}){let a=Array.isArray(t)?t.slice():[],i=e?[e]:[],o="steady",l=()=>new Set(i.map(e=>e.uri));return{getPicked(){return i.slice()},currentAnchor(){return i[i.length-1]??null},getBias(){return o},setBias(t){return o=ea.some(e=>e.id===t)?t:o},canUndo(){return 1<i.length},pick(e){return!(!e?.uri||l().has(e.uri)||(i.push(e),0))},undo(){return i.length<=1?null:i.pop()},suggestions(){let n=i[i.length-1];if(!n)return[];let t=l();return a.filter(e=>e?.uri&&!t.has(e.uri)).map(e=>{return{...e,score:Nn(n,e,{bias:o}),move:Fn(n.camelot,e.camelot),level:Tn(n,e).level,pitch:(t=n.tempo,null==(a=En(t,e=e.tempo))?"":(r=0<(a=Math.round(10*a)/10||0)?"+":a<0?"−":"",t=Tn({tempo:t},{tempo:e}),r+Math.abs(a)+"%"+_a(t.tempoFactor)))};var t,r,a}).sort((e,t)=>t.score-e.score).slice(0,r)}}}function Tl(e,t,r){var a=A("span","crate-track"),e=(a.appendChild(A("span","crate-track__title",e)),A("span","crate-track__sub"));return r&&e.appendChild(r),t&&e.appendChild(A("span","crate-track__artist",t)),a.appendChild(e),a}async function Il(e){if(!e)return;let m=al({title:"Build a set",subtitle:"Reading the list…",body:A("p","crate-drawer__empty","Reading track list…")}),t;try{t=await zn({signal:m.signal,onProgress:({done:e,total:t})=>{m.signal.aborted||0<t&&(m.setSubtitle(`Loading track details… ${e} / `+t),m.setBody(A("p","crate-drawer__empty","Loading track details…")))}})}catch(e){return"AbortError"===e?.name||m.signal.aborted?void 0:(m.close(),i="Could not read the list: "+e.message,a=!0,void("undefined"!=typeof Spicetify&&Spicetify?.showNotification&&Spicetify.showNotification(i,a)))}if(m.signal.aborted)return;var r,a,n,i=t.map(Ml).filter(Boolean);r=e;let o=i.find(e=>e.uri===r)??null;if(!o&&((a=String(e).split(":")[2])?_[a]:null)&&(n=Ll(e),o=Ml({uri:e,id:a,title:n?.title||"This track",artist:n?.artist||""})),!o)return m.setSubtitle("No key data yet"),void m.setBody(A("p","crate-drawer__empty","No key or BPM data for that track yet."));let h=Fl(o,i),v=!1,g="",y=null,l=new Map,b=(ra=async e=>{var t;h.pick(e)&&(w(),t=xl([e.uri]),l.set(e.uri,t),await t)},async()=>{var e=h.undo();if(e){w();var t=l.get(e.uri);if(l.delete(e.uri),t&&await t){t=[e.uri];if(0!==(t=(Array.isArray(t)?t:[t]).filter(Boolean)).length)try{return void await("function"==typeof Spicetify?.removeFromQueue?(await Spicetify.removeFromQueue(t.map(e=>({uri:e}))),!0):(j("This Spotify client cannot remove tracks from the queue; it is still queued",!0),!1))}catch(e){return void await(j("Could not remove from the queue: "+e.message,!0),!1)}}}}),w=()=>{y=null;var e=h.currentAnchor();let n=h.getPicked();var t=h.suggestions(),r=h.getBias(),a=bi(e.key,e.mode,{showKey:k.key,showCamelot:k.camelot||!k.key}),i=wi(e.tempo),e=(m.setSubtitle("From "+e.title+(a?" · "+a:"")+(i?" · "+i:"")),A("div")),a=A("div","crate-drawer__section"),i=A("div","crate-drawer__bar"),o=(i.appendChild(A("span","crate-drawer__label",`Your set · ${n.length} track`+(1===n.length?"":"s"))),A("button","crate-btn crate-btn--ghost crate-btn--small","Undo"));o.type="button",o.dataset.crateFocus="undo",o.disabled=!h.canUndo(),o.addEventListener("click",b),i.appendChild(o),a.appendChild(i);let l=A("div","crate-drawer__trail");n.forEach((e,t)=>{var r=A("div","crate-drawer__row"+(t===n.length-1?" crate-drawer__row--active":"")),a=A("span","crate-picker__title");a.append(A("span","crate-picker__index",String(t+1)),Wn(e.camelot),Tl(e.title,e.artist)),r.append(a,kl(e.uri)),l.appendChild(r)}),a.appendChild(l),e.appendChild(a);var o=A("div","crate-drawer__section"),s=(o.appendChild(A("span","crate-drawer__label","Energy")),A("div","crate-drawer__pills"));s.setAttribute("role","group"),s.setAttribute("aria-label","Energy direction");for(let e of ea){var c=A("button","crate-drawer__pill"+(e.id===r?" crate-drawer__pill--active":""),e.label);c.type="button",c.dataset.crateFocus="bias:"+e.id,c.setAttribute("aria-pressed",String(e.id===r)),c.addEventListener("click",()=>{h.setBias(e.id),w()}),s.appendChild(c)}o.appendChild(s),e.appendChild(o);i=A("div","crate-drawer__section");if(i.appendChild(A("span","crate-drawer__label","Suggestions")),0===t.length)i.appendChild(A("p","crate-drawer__empty","No remaining unpicked tracks with key data in this list."));else{var d,u=A("div","crate-drawer__list");for(d of t)u.appendChild((e=>{var t=A("div","crate-drawer__row crate-suggest"),r=A("span","crate-suggest__fit crate-suggest__fit--"+e.level),a=(r.innerHTML=ta[e.level]||nt,String(e.pitch||"")),n=/\((half|double)-time\)$/.exec(a),i=A("span","crate-suggest__move");return i.append(r,A("span","",n?""+e.move+` · ${n[1]}-time`:e.move)),(r=A("div","crate-picker__title")).append(Wn(e.camelot),Tl(e.title,e.artist,i)),(i=A("div","crate-suggest__stats")).append(A("span","crate-suggest__bpm",wi(e.tempo)),A("span","crate-suggest__pitch",n?a.slice(0,n.index).trim():a)),(n=A("button","crate-btn crate-btn--ghost crate-btn--icon crate-suggest__add")).type="button",n.dataset.crateFocus="add:"+e.uri,n.innerHTML=dt,n.title="Add to set",n.setAttribute("aria-label",`Add ${e.title} to the set`),n.addEventListener("click",()=>ra?.(e)),(a=A("div","crate-drawer__actions")).append(kl(e.uri),n),t.append(r,i,a),t})(d));i.appendChild(u)}e.appendChild(i),m.setBody(e);let p=`Diaton Set (${n[0]?.title||"Mix"})`;a=A("div"),o=A("div","crate-drawer__actions");let f=A("button","crate-btn crate-btn--primary","Save as new playlist");f.type="button",f.dataset.crateFocus="save",f.addEventListener("click",async()=>{f.disabled=!0,await Sl(p,n.map(e=>e.uri)),f.disabled=!1}),o.appendChild(f),ga()&&((t=A("button","crate-btn",v?"Downloading "+g:"Download set")).type="button",t.dataset.crateFocus="download",t.disabled=v,(y=t).addEventListener("click",async()=>{v=!0,g="0 / "+n.length,w(),await Zo(n.map(e=>e.uri),{trackMetaMap:Al(n),onProgress:({done:e,total:t})=>{g=e+" / "+t,y&&(y.textContent="Downloading "+g)}}),v=!1,g="",m.signal.aborted||w()}),o.appendChild(t));i=Bl(()=>n,p);a.append(o,i),m.setFooter(a)};w()}function jl(t,e){try{return e()}catch(e){console.error(`Diaton: ${t} failed to start:`,e)}}async function $l(){for(;e=globalThis.Spicetify,!Boolean(e?.showNotification&&e?.Platform?.History?.listen&&e?.Menu?.Item&&e?.ContextMenu?.Item);)await new Promise(e=>setTimeout(e,500));var e;try{{if("function"==typeof window.__crateDispose)try{window.__crateDispose()}catch{}let t=[],r=e=>{"function"==typeof e&&t.push(e)},e=(ma(),ua(),r(jl("key filter",()=>li())),r(jl("key popover",()=>gi())),Spicetify.Platform.History.listen(()=>{Co(),qn(),Xn({keepMatchNowPlaying:!0}),h.clearSpecCache()})),i=(r(e),rn(),await(async()=>{try{var e=await Spicetify.Platform.ProductStateAPI.getValues();we=e.country??"US",ke=e.catalogue??"premium"}catch{}})(),jl("settings menu",()=>{let e=new Spicetify.Menu.Item("Diaton settings",!1,So,na);e.register(),r(()=>e.deregister?.())}),r(jl("download menu",()=>{{let e=new Spicetify.ContextMenu.Item("Download lossless",e=>{Zo(e)},e=>Array.isArray(e)&&0<e.length&&e.every(e=>e.startsWith("spotify:track:")),Spicetify.SVGIcons?.download);return e.register(),()=>{e.deregister?.()}}})),r(jl("set builder menu",()=>{{let e=new Spicetify.ContextMenu.Item("Build a set from this track",e=>{e?.length&&Il(e[0])},e=>Array.isArray(e)&&0<e.length&&e.every(e=>e.startsWith("spotify:track:")),Spicetify.SVGIcons?.list);return e.register(),"undefined"!=typeof document&&(aa&&document.removeEventListener("crate-open-setbuilder",aa),aa=e=>{e=e?.detail?.uri;"string"==typeof e&&e.startsWith("spotify:track:")&&Il(e)},document.addEventListener("crate-open-setbuilder",aa)),()=>{e.deregister?.(),"undefined"!=typeof document&&aa&&(document.removeEventListener("crate-open-setbuilder",aa),aa=null)}}})),r(jl("setlist menu",()=>{{let e=new Spicetify.ContextMenu.Item("Order this list as a set",e=>Nl(e),e=>Array.isArray(e)&&0<e.length&&e.every(e=>e.startsWith("spotify:track:")),Spicetify.SVGIcons?.queue);return e.register(),()=>{e.deregister?.()}}})),(e=>{Gt=e})(Mo),(e=>{Cr=e})(Wi),r(jl("Now Playing listener",()=>{{Uo();let e=()=>{Oo()},t=()=>{Oo()},r=(Spicetify?.Player?.addEventListener?.("songchange",e),Spicetify?.Platform?.PlayerAPI?._events||Spicetify?.Platform?.PlayerAPI?.getEvents?.()||null),a=!1;if(r&&"function"==typeof r.addListener)try{r.addListener("queue_update",t),a=!0}catch{a=!1}return Ir=()=>{try{Spicetify?.Player?.removeEventListener?.("songchange",e)}catch{}if(a&&"function"==typeof r?.removeListener)try{r.removeListener("queue_update",t)}catch{}},Uo}})),new IntersectionObserver(e=>{for(var t of e){var r;t.isIntersecting&&(r=null!==(t=t.target).closest('[data-testid="recommended-track"]'),Wi(t,r),i.unobserve(t))}},{rootMargin:"200px"})),o=(r(()=>i.disconnect()),new Set);function u(a){let n=new WeakMap;return(t,e)=>{let r=n.get(t);if(r){if(!e)return}else{r=ia(()=>a(t,i),50);let e=new MutationObserver(r);e.observe(t,{childList:!0,subtree:!0}),o.add({root:t,stop:()=>{e.disconnect(),n.delete(t)}}),n.set(t,r)}r()}}let a=u(Hi),n=u(Ki);function p(t=!1){for(var e of o)e.root.isConnected||(e.stop(),o.delete(e));(()=>{let e=[...document.querySelectorAll(er)].filter(e=>!h.isInsideSearchBarDropdown(e));return e.filter(t=>!e.some(e=>e!==t&&e.contains(t)))})().forEach(e=>a(e,t)),document.querySelectorAll('[data-testid="recommended-track"]').forEach(e=>n(e,t));var r=To();k.nowPlaying?!r||r.querySelector(".crate-np")&&!t||$o(r)&&Oo():Io()}let l=ia(()=>p(),10),s=()=>{p(!0),Oo()},c=(document.addEventListener("crate-config-changed",s),r(()=>document.removeEventListener("crate-config-changed",s)),ia(()=>p(!0),150)),d=(window.addEventListener("resize",c),r(()=>window.removeEventListener("resize",c)),p(),new MutationObserver(e=>{e.some(({addedNodes:e,removedNodes:t})=>[...e,...t].some(e=>e.nodeType===Node.ELEMENT_NODE))&&l()}));d.observe(document.body,{childList:!0,subtree:!0}),r(()=>d.disconnect()),window.__crateDispose=()=>{for(Co(),yi(),Io(),Qt=!1,Zt.clear(),o.forEach(e=>e.stop()),o.clear(),h.cleanup();0<t.length;){var e=t.pop();try{e()}catch{}}};return void await void 0}}catch(e){console.error("Diaton: failed to start:",e);try{Spicetify?.showNotification?.("Diaton failed to start. See the console for details.",!0)}catch{}}}s={playlist:!0,separateColumn:!0,columnWidth:170,nowPlaying:!0,nowPlayingLeft:!(q="crate-config"),recommendations:!0,key:!0,camelot:!0,bpm:!0,popularity:!(z="crate-styles"),year:!(R="#ffffff"),energy:!($="#0a0a0a"),danceability:!(r={"1A":"#7beed1","2A":"#97f1a2","3A":"#b2f288","4A":"#e4e4aa","5A":"#fac6b0","6A":"#f9b2be","7A":"#f8b2cf","8A":"#efb4ee","9A":"#e4b6fa","10A":"#c6d1fb","11A":"#a4e6f8","12A":"#5eeeed","1B":"#1aeac5","2B":"#3dec83","3B":"#87f04e","4B":"#dfca75","5B":"#f6a081","6B":"#f68997","7B":"#f582b3","8B":"#ea82d8","9B":"#cd90f4","10B":"#9fb7f4","11B":"#54d8f2","12B":"#1ce7e5"}),acousticness:!(t="crate-tokens"),instrumentalness:!1,liveness:!1,loudness:!1,speechiness:!1,valence:!1,timeSignature:!1,keyPopover:!0,chipStyle:"filled",hideWithMixing:!0,endpoint:"",token:"",downloadFormat:"flac",saveToDevice:!0,openInBrowser:!0},O=80,U=400,W=new Set(["filled","tinted","dot"]),H=new Set(["flac","aiff"]),k={...s},K=1,"undefined"!=typeof document&&"function"==typeof document.addEventListener&&document.addEventListener("crate-config-changed",()=>{K+=1}),V=["endpoint","token","downloadFormat","saveToDevice","openInBrowser"],G="XX",Y=["C","D","E","F","G","A","B"],Z={C:a=0,D:2,E:4,F:5,G:7,A:9,B:11},X=[0,2,3,5,7,8,10],J=[0,2,4,5,7,9,11],ee={"1A":["A",-(Q=1)],"2A":["E",-1],"3A":["B",-1],"4A":["F",0],"5A":["C",0],"6A":["G",0],"7A":["D",0],"8A":["A",0],"9A":["E",0],"10A":["B",0],"11A":["F",1],"12A":["C",1],"1B":["B",0],"2B":["F",1],"3B":["D",-1],"4B":["A",-1],"5B":["E",-1],"6B":["B",-1],"7B":["F",0],"8B":["C",0],"9B":["G",0],"10B":["D",0],"11B":["A",0],"12B":["E",0]},te={C:0,"B#":0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,Fb:4,F:5,"E#":5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11,Cb:11},re=new TextEncoder,ae=new TextDecoder,ne=0,ie=1,p=2,oe=5,le=4,se=864e5,ce="dj-info-idb",c="tracks",i="meta",de="migrated-dj-info-idb",ue=class{static fromQueries(e,t={}){return{v:le,source:"audio-features",fetchedAt:Date.now(),key:Number.isInteger(e.key)?e.key:-1,mode:0===e.mode||1===e.mode?e.mode:-1,tempo:"number"==typeof(r=e.tempo)&&Number.isFinite(r)&&0<r?Math.round(r):null,energy:Wa(e.energy),danceability:Wa(e.danceability),acousticness:Wa(e.acousticness),instrumentalness:Wa(e.instrumentalness),liveness:Wa(e.liveness),loudness:null!=(r=e.loudness)&&""!==r&&(r=Number(r),Number.isFinite(r))?Math.round(10*r)/10:null,speechiness:Wa(e.speechiness),valence:Wa(e.valence),time_signature:Number.isInteger(e.time_signature)&&0<e.time_signature?e.time_signature:null,popularity:Number.isFinite(t?.popularity)?t.popularity:void 0,release_date:Ha(t?.release_date),isrc:t?.isrc??null,duration_ms:Number.isFinite(t?.duration_ms)&&0<t.duration_ms?t.duration_ms:null};var r}},pe=5e3,d=new Map,fe=new Map,me=new Set,_=new Proxy(Object.create(null),{get(e,t){if("string"==typeof t)return Qa(d,t)},set(e,t,r){return"string"==typeof t&&(null==r?d.delete(t):(fe.delete(t),Ga(d,t,r))),!0},deleteProperty(e,t){return"string"==typeof t&&d.delete(t),!0},has(e,t){return"string"==typeof t&&d.has(t)},ownKeys(){return Array.from(d.keys())},getOwnPropertyDescriptor(e,t){if("string"==typeof t&&d.has(t))return{enumerable:!0,configurable:!0,writable:!0,value:d.get(t)}}}),v={db:null,initPromise:null,reset:()=>{try{v.db?.close?.()}catch{}v.db=null,v.initPromise=null},init:()=>v.db?Promise.resolve():(v.initPromise||(v.initPromise=Ja("crate-tracks",1,e=>{e.objectStoreNames.contains(c)||e.createObjectStore(c,{keyPath:"id"}),e.objectStoreNames.contains(i)||e.createObjectStore(i,{keyPath:"key"})}).then(e=>{(v.db=e).onversionchange=()=>{try{e.close()}catch{}v.db=null,v.initPromise=null},e.onclose=()=>{v.db=null,v.initPromise=null}}).catch(e=>{throw v.db=null,v.initPromise=null,console.warn("Diaton: IndexedDB init failed, falling back to memory cache",e),e})),v.initPromise),clear:async()=>{let n=await en();if(n)try{await new Promise((e,t)=>{var r=n.transaction([c],"readwrite"),a=r.objectStore(c).clear();a.onsuccess=()=>e(),a.onerror=e=>t(e?.target?.error||e),r.onabort=e=>t(e?.target?.error||new Error("IDB clear aborted"))})}catch(e){console.warn("Diaton: IndexedDB clear failed",e),v.reset()}},get:async a=>{let n=await en();if(!n)return null;try{return await new Promise(e=>{var t=n.transaction([c],"readonly");let r=t.objectStore(c).get(a);r.onsuccess=()=>e(r.result?.val||null),r.onerror=()=>e(null),t.onabort=()=>e(null)})}catch(e){return console.warn("Diaton: IndexedDB get failed",e),v.reset(),null}},getMany:async l=>{if(!l?.length)return[];let s=await en();if(!s)return[];try{return await new Promise(e=>{var t=s.transaction([c],"readonly");let r=t.objectStore(c),a=[],n=0,i=!1,o=()=>{i||(i=!0,e(a))};t.onabort=o,t.onerror=o,l.forEach(e=>{let t=r.get(e);t.onsuccess=()=>{t.result?.val&&a.push({id:e,val:t.result.val}),(n+=1)===l.length&&o()},t.onerror=()=>{(n+=1)===l.length&&o()}})})}catch(e){return console.warn("Diaton: IndexedDB getMany failed",e),v.reset(),[]}},setMany:async a=>{if(!a?.length)return!0;let n=await en();if(!n)return!1;try{return await new Promise(e=>{var t=n.transaction([c],"readwrite");let r=t.objectStore(c);a.forEach(e=>r.put({id:e.id,val:e.val})),t.oncomplete=()=>e(!0),t.onerror=()=>e(!1),t.onabort=()=>e(!1)})}catch(e){return console.warn("Diaton: IndexedDB setMany failed",e),v.reset(),!1}},deleteMany:async a=>{if(!a?.length)return!0;let n=await en();if(!n)return!1;try{return await new Promise(e=>{var t=n.transaction([c],"readwrite");let r=t.objectStore(c);a.forEach(e=>r.delete(e)),t.oncomplete=()=>e(!0),t.onerror=()=>e(!1),t.onabort=()=>e(!1)})}catch(e){return console.warn("Diaton: IndexedDB deleteMany failed",e),v.reset(),!1}},getMeta:async r=>{let a=await en();if(!a||!a.objectStoreNames.contains(i))return null;try{return await new Promise(e=>{let t=a.transaction([i],"readonly").objectStore(i).get(r);t.onsuccess=()=>e(t.result??null),t.onerror=()=>e(null)})}catch{return null}},setMeta:async(r,a)=>{let n=await en();if(!n||!n.objectStoreNames.contains(i))return!1;try{return await new Promise(e=>{var t=n.transaction([i],"readwrite");t.objectStore(i).put({key:r,...a}),t.oncomplete=()=>e(!0),t.onerror=()=>e(!1),t.onabort=()=>e(!1)})}catch{return!1}}},ve="https://spclient.wg.spotify.com/extended-metadata/v0/extended-metadata",ge=15e3,ye=6e4,be=0,we="US",ke="premium",_e=(he={TRACK_V4:10,AUDIO_ATTRIBUTES_V2:222}).AUDIO_ATTRIBUTES_V2,Se=xe=100,Ce=15e3,Ae=3e5,Ee=Me=6e4,Pe=6e5,Le=new Set([401,403,404,429]),De=0,Be=new Map,Ne=!1,Fe=(t,r)=>{var a=[];for(let e=0;e<t.length;e+=r)a.push(t.slice(e,e+r));return a},Te=["tempo","key","mode","danceability","energy","acousticness","instrumentalness","liveness","loudness","speechiness","valence","time_signature"],Ie=[1,2,.5],je=.96,$e=.12,Re={key:.6,tempo:.25,energy:.15},ze={great:"good mix",ok:"workable",clash:"clash"},qe={meter:"meter clash",key:"key clash",tempo:"tempo clash"},Ue=200,We=Oe=100,He=5,Ke=null,"function"==typeof(e=qn)&&me.add(e),Qe=Ge=6,u=!(Ve="crate-dimmed"),et=Je=Xe=Ze=Ye=l=o=null,tt="[data-crate-uri]:not(.crate-chip)",rt=(e=(e,t=16)=>`<svg viewBox="0 0 16 16" width="${t}" height="${t}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${e}</svg>`)('<path d="M3.5 3.5v9l6.5-4.5z" fill="currentColor" stroke="none"/><path d="M12.5 3.5v9"/>',14),at=e('<circle cx="8" cy="8" r="6.25"/><path d="M5.25 8.25l1.9 1.9 3.6-3.9"/>',14),nt=e('<circle cx="8" cy="8" r="6.25"/><path d="M5.25 8h5.5"/>',14),it=e('<path d="M8 2.25l6 10.5H2z"/><path d="M8 6.5v2.75"/><circle cx="8" cy="11.1" r="0.6" fill="currentColor" stroke="none"/>',14),ot=e('<rect x="5.25" y="5.25" width="8" height="8" rx="1.5"/><path d="M10.75 5.25V3.75a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h1.5"/>'),lt=e('<circle cx="8" cy="8" r="6.25"/><path d="M8 7.25v3.75"/><circle cx="8" cy="5" r="0.6" fill="currentColor" stroke="none"/>',12),st=e('<path d="M2.75 3.5h10.5L9.25 8.5v4l-2.5 1.25V8.5z"/>'),ct=e('<path d="M2.75 4h7.5M2.75 8h7.5M2.75 12h4.5"/><path d="M12 9.75v4.5M9.75 12h4.5"/>'),dt=e('<circle cx="8" cy="8" r="6.25"/><path d="M8 5.25v5.5M5.25 8h5.5"/>'),ut="crate-popover",gt=vt=mt=m=f=null,yt=!(ft='button:not([disabled]), [tabindex]:not([tabindex="-1"])'),bt=[ht=0,2,4,5,7,9,11],wt=[[1,1],[3,2],[6,4],[8,5],[10,6]],kt=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"],_t="spotify:track:",xt=/\/track\/([A-Za-z0-9]{22})/,St=6,Ct=15,At="diaton-grid-layout-styles",Mt="data-diaton-layout",Et=120,Pt=pt=160,Lt=['[role="listbox"]','[role="dialog"]','[role="menu"]','[role="combobox"]','[data-encore-id="popover"]','[class*="search-searchResult"]',"header"].join(", "),Dt=['[data-testid="playlist-tracklist"]','[data-testid="track-list"]',".main-trackList-indexable",'[role="grid"]','[role="table"]'].join(", "),Bt=[".main-trackList-trackListHeaderRow",'[data-testid="playlist-tracklist"] [role="row"]','[data-testid="track-list"] [role="row"]','[role="grid"] [role="row"]','[role="table"] [role="row"]'].join(", "),Nt=['[data-testid="tracklist-row"]',".main-trackList-trackListRow",".main-trackList-trackListRowGrid",'[data-testid="playlist-tracklist"] [role="row"]','[data-testid="track-list"] [role="row"]','[role="grid"] [role="row"]'].join(", "),Ft=new WeakMap,Tt=new Map,It=new WeakSet,$t=jt=!1,zt=Rt=0,h={isInsideSearchBarDropdown:Ci,getRowInsertionPoint:Ai,getAllHeaderRows:Mi,getAllTrackRows:Ei,fitGridsNow:Ni,scheduleFit:Ti,bindObservers:Fi,clearSpecCache:()=>Tt.clear(),cleanup:function(){Ot?.disconnect(),Ut?.disconnect(),Rt&&"function"==typeof cancelAnimationFrame&&cancelAnimationFrame(Rt),zt&&"function"==typeof cancelAnimationFrame&&cancelAnimationFrame(zt),zt=Rt=0,qt=null}},Wt=550,Ht=96,Kt="display:inline-flex;align-items:center;justify-content:center;min-width:110px;margin-right:14px;flex-shrink:0;z-index:10;",Gt=Ut=Ot=qt=null,Qt=!(Vt="display:inline-flex;align-items:center;justify-content:center;min-width:110px;margin-right:14px;flex-shrink:0;"),Yt=new Set,Zt=new Set,Xt=()=>!("undefined"==typeof window||!Number.isFinite(window.innerWidth))&&window.innerWidth<Wt,Jt=new Set(["bpm","key","tempo","tonalidad","tonart","tonalité","tom","キー","тональность","키"]),er=["main .main-trackList-indexable",'main [data-testid="playlist-tracklist"]','main [data-testid="track-list"]','main [role="grid"]'].join(", "),tr="http://127.0.0.1:8787",rr="https://github.com/akarm13/spicetify-extensions/blob/main/crate/docs/HELPER.md",ar='uv tool install --python 3.13 "git+https://github.com/akarm13/spicetify-extensions#subdirectory=crate/bridge"',nr="diaton-helper setup",ir="https://docs.astral.sh/uv/getting-started/installation/",or="https://ffmpeg.org/download.html",lr=2e3,sr=9e5,dr=12e5,ur=15e3,pr=cr=6e5,fr=8e3,mr=3,hr=new Set(["localhost","127.0.0.1","::1","[::1]"]),vr=/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i,gr=new Set(["downloaded","exists"]),yr="crate-downloads",br="handles",wr="folder",_r=kr=100,xr=new Map,Mr=In,Er={great:at,ok:nt,clash:it},Pr=/(?<!\d)\d{2,3}(?:\.\d+)?\s*bpm(?![a-z])/i,Lr=/^(?:1[0-2]|[1-9])[AB]$/,Dr="crate-np-native-hidden",Br="data-crate-hidden-native",Fr=0,Tr="",Ir=Nr=C=S=x=w=b=y=g=Ar=Cr=Sr=null,jr=['[data-testid="now-playing-widget-v2"]','[data-testid="now-playing-widget"]',".main-nowPlayingWidget-nowPlaying"],$r=['[data-testid="cover-art-container"]','[data-testid="cover-art-button"]','[data-testid="CoverSlotCollapsed__container"]'].join(", "),Rr=6e4,zr=0,qr=Promise.resolve(),Ur="1.0.3",Wr=/[\u0000-\u001f\u007f]+/g,Hr=/^[=+\-@]/,Kr=.25,Gr=20,Qr=1e-12,Yr=250,Zr=[{id:"smooth",label:"Smooth"},{id:"warmup-peak",label:"Warm-up → Peak"},{id:"peak-cooldown",label:"Peak → Cooldown"}],Xr='<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M4 2.6v10.8a.6.6 0 0 0 .9.5l8.6-5.4a.6.6 0 0 0 0-1L4.9 2.1a.6.6 0 0 0-.9.5Z"/></svg>',Jr=Vr=12,ea=[{id:"steady",label:"Steady"},{id:"build",label:"Build"},{id:"cooldown",label:"Cool down"}],ta={great:at,ok:nt,clash:it},aa=ra=Or=null,na='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="currentcolor"><path d="M19.43,20.11 A11,11 0 0 1 15.85,22.3 L14.19,17.85 A6.25,6.25 0 0 0 16.22,16.61 Z M14.94,22.6 A11,11 0 0 1 10.75,22.93 L11.29,18.21 A6.25,6.25 0 0 0 13.67,18.02 Z M9.81,22.78 A11,11 0 0 1 5.93,21.17 L8.55,17.21 A6.25,6.25 0 0 0 10.75,18.12 Z M5.15,20.61 A11,11 0 0 1 2.43,17.42 L6.56,15.08 A6.25,6.25 0 0 0 8.11,16.89 Z M1.99,16.56 A11,11 0 0 1 1.01,12.48 L5.76,12.27 A6.25,6.25 0 0 0 6.31,14.59 Z M1.01,11.52 A11,11 0 0 1 1.99,7.44 L6.31,9.41 A6.25,6.25 0 0 0 5.76,11.73 Z M2.43,6.58 A11,11 0 0 1 5.15,3.39 L8.11,7.11 A6.25,6.25 0 0 0 6.56,8.92 Z M5.93,2.83 A11,11 0 0 1 9.81,1.22 L10.75,5.88 A6.25,6.25 0 0 0 8.55,6.79 Z M10.75,1.07 A11,11 0 0 1 14.94,1.4 L13.67,5.98 A6.25,6.25 0 0 0 11.29,5.79 Z M15.85,1.7 A11,11 0 0 1 19.43,3.89 L16.22,7.39 A6.25,6.25 0 0 0 14.19,6.15 Z"/></svg>',(async()=>{await $l()})()})();