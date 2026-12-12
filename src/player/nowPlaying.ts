import { CONFIG } from '../config.ts';
import { getTrackInfo } from '../spotify/metadata.ts';
import { isLocalUri, isTrackUri, parseTrackId } from '../spotify/uri.ts';
import { camelotFromKey, keyName, tempoReadings } from '../music/theory.ts';
import { formatBpm, formatKeyLabel, formatMetaStats } from '../music/format.ts';
import { assessTransition, transitionWord } from '../music/mixing.ts';
import { el } from '../utils/dom.ts';
import {
  UNCERTAIN_KEY_LABEL,
  compactKeyLabel,
  createChip,
  keyChip,
  keyIsUncertain,
} from '../ui/chip.ts';
import { ICON_FIT_CLASH, ICON_FIT_GOOD, ICON_FIT_OK, ICON_UP_NEXT } from '../ui/icons.ts';
import { getFilterState, syncNowPlayingFilter } from '../tracklist/filter.ts';

/**
 * The player bar's track block, recomposed.
 *
 * Key, tempo, and an accessible Next Up compatibility pill live in one capsule beside the track
 * text. Cleanly unmounts when disabled and repositions live when `nowPlayingLeft` changes.
 */

/** Next Up says how the next track fits in words; the set planner's seams use the same ones. */
export const nextUpWord = transitionWord;

const FIT_ICON = {
  great: ICON_FIT_GOOD,
  ok: ICON_FIT_OK,
  clash: ICON_FIT_CLASH,
};

// Real DOM `textContent` concatenates adjacent spans with no space (e.g. `<span>135 BPM</span><span>7A</span>`
// becomes `"135 BPM7A"` or `"7A135 BPM"`), so avoid `\b` around the digits and `BPM`.
const NATIVE_BPM_RE = /(?<!\d)\d{2,3}(?:\.\d+)?\s*bpm(?![a-z])/i;
const NATIVE_CAMELOT_ONLY_RE = /^(?:1[0-2]|[1-9])[AB]$/;
const NATIVE_HIDDEN_CLASS = 'crate-np-native-hidden';
const NATIVE_HIDDEN_ATTR = 'data-crate-hidden-native';

let keyHost = null;
let metaHost = null;
let nextUpHost = null;
let infoHost = null;
let wrapHost = null;
let widgetHost = null;
let capsuleHost = null;
let wrapObserver = null;
let renderSeq = 0;
// The last track whose key badge faded in: redraws for the same track stay still.
let animatedUri = '';
let listenerCleanup = null;

function isProtectedNode(node, info, capsule) {
  if (!node || node.nodeType !== 1) return true;
  if (node === info || node === capsule) return true;
  if (node.classList?.contains('crate-np') || node.classList?.contains('crate-np-info')) {
    return true;
  }
  if (
    typeof node.matches === 'function' &&
    node.matches(
      'img, [data-testid*="cover-art"], [data-testid*="CoverSlot"], [data-testid="add-button"]',
    )
  ) {
    return true;
  }
  return false;
}

function hasProtectedDescendant(node, info, capsule) {
  if (!node || typeof node.querySelector !== 'function') return false;
  if (info && typeof node.contains === 'function' && node.contains(info)) return true;
  if (capsule && typeof node.contains === 'function' && node.contains(capsule)) return true;
  if (
    node.querySelector(
      '[data-testid="add-button"], [data-testid*="cover-art"], [data-testid*="CoverSlot"], .crate-np, .crate-np-info',
    )
  ) {
    return true;
  }
  if (typeof node.querySelectorAll === 'function') {
    for (const btn of node.querySelectorAll('button')) {
      const btnText = (btn.textContent || '').trim();
      if (!NATIVE_BPM_RE.test(btnText) && !NATIVE_CAMELOT_ONLY_RE.test(btnText)) return true;
    }
  }
  return false;
}

function markNativeHidden(node) {
  node.classList?.add(NATIVE_HIDDEN_CLASS);
  node.setAttribute?.(NATIVE_HIDDEN_ATTR, 'true');
}

function unmarkNativeHidden(node) {
  node.classList?.remove(NATIVE_HIDDEN_CLASS);
  node.removeAttribute?.(NATIVE_HIDDEN_ATTR);
}

/** Restores any Spotify native Mix BPM/Key nodes previously hidden by Diaton. */
export function restoreNativeMixBadge(container: any = wrapHost) {
  if (!container || typeof container.querySelectorAll !== 'function') return;
  for (const node of container.querySelectorAll(`[${NATIVE_HIDDEN_ATTR}="true"]`)) {
    unmarkNativeHidden(node);
  }
}

/**
 * Hides Spotify's native Mix BPM/Key readout inside the Now Playing bar when Diaton is active so
 * BPM and Camelot keys are not duplicated side-by-side. Never touches track info, cover art, or
 * action buttons such as Save/Like.
 */
export function hideNativeMixBadge(container, info: any = infoHost, capsule: any = capsuleHost) {
  if (!container) return;

  const matched = new Set();

  function scan(root) {
    const children = root?.children ? [...root.children] : [];
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];
      if (isProtectedNode(child, info, capsule)) continue;

      const text = (child.textContent || '').trim();
      if (!NATIVE_BPM_RE.test(text)) continue;

      if (hasProtectedDescendant(child, info, capsule)) {
        scan(child);
        continue;
      }

      // If this container itself is a non-BPM button (e.g. a weird action), skip it.
      if (
        child.tagName === 'BUTTON' &&
        !NATIVE_BPM_RE.test(text) &&
        !NATIVE_CAMELOT_ONLY_RE.test(text)
      ) {
        continue;
      }

      matched.add(child);
      markNativeHidden(child);

      // If Spotify renders the Camelot badge in an adjacent sibling next to the BPM node, hide it too.
      for (const adj of [children[i - 1], children[i + 1]]) {
        if (
          !adj ||
          isProtectedNode(adj, info, capsule) ||
          hasProtectedDescendant(adj, info, capsule)
        ) {
          continue;
        }
        const adjText = (adj.textContent || '').trim();
        if (NATIVE_CAMELOT_ONLY_RE.test(adjText)) {
          matched.add(adj);
          markNativeHidden(adj);
        }
      }
    }
  }

  scan(container);

  // Restore any previously hidden node that Spotify reused for non-Mix content.
  if (typeof container.querySelectorAll === 'function') {
    for (const node of container.querySelectorAll(`[${NATIVE_HIDDEN_ATTR}="true"]`)) {
      if (!matched.has(node)) unmarkNativeHidden(node);
    }
  }
}

function disconnectWrapObserver() {
  if (wrapObserver) {
    wrapObserver.disconnect();
    wrapObserver = null;
  }
}

function observeWrap(wrap) {
  disconnectWrapObserver();
  if (!wrap || typeof MutationObserver !== 'function') return;
  let scheduled = false;
  wrapObserver = new MutationObserver((records) => {
    if (scheduled || !CONFIG.nowPlaying) return;
    const outsideCapsule = records.some(
      (rec) => !capsuleHost || (rec.target !== capsuleHost && !capsuleHost.contains(rec.target)),
    );
    if (outsideCapsule) {
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        if (CONFIG.nowPlaying && wrap.isConnected) {
          hideNativeMixBadge(wrap, infoHost, capsuleHost);
        }
      });
    }
  });
  wrapObserver.observe(wrap, { childList: true, subtree: true, characterData: true });
}

const WIDGET_SELECTORS = [
  '[data-testid="now-playing-widget-v2"]',
  '[data-testid="now-playing-widget"]',
  '.main-nowPlayingWidget-nowPlaying',
];

const COVER_SELECTOR = [
  '[data-testid="cover-art-container"]',
  '[data-testid="cover-art-button"]',
  '[data-testid="CoverSlotCollapsed__container"]',
].join(', ');

export function findNowPlayingWidget() {
  const candidates: Element[] = [];
  for (const selector of WIDGET_SELECTORS) {
    candidates.push(...document.querySelectorAll(selector));
  }
  return candidates.find((elNode) => elNode.getClientRects().length > 0) ?? candidates[0] ?? null;
}

export function findTrackInfo(widget: Element | null) {
  if (!widget) return null;
  const direct = widget.querySelector('.main-trackInfo-container');
  if (direct) return direct;

  let cursor = widget.querySelector(COVER_SELECTOR);
  while (cursor?.parentElement && cursor.parentElement !== widget) {
    cursor = cursor.parentElement;
  }
  return cursor?.nextElementSibling ?? widget.children[1] ?? null;
}

/** Removes all Diaton DOM wrappers and classes from the Spotify player bar. */
export function unmountNowPlaying() {
  disconnectWrapObserver();
  if (widgetHost && widgetHost !== wrapHost) {
    restoreNativeMixBadge(widgetHost);
  }
  widgetHost = null;
  if (wrapHost) {
    restoreNativeMixBadge(wrapHost);
    wrapHost.classList.remove('crate-np-wrap');
    wrapHost = null;
  }
  if (capsuleHost) {
    capsuleHost.remove();
    capsuleHost = null;
  }
  if (infoHost) {
    infoHost.classList.remove('crate-np-info');
    infoHost.parentElement?.classList.remove('crate-np-wrap');
    infoHost = null;
  }
  keyHost = null;
  metaHost = null;
  nextUpHost = null;
}

function positionCapsule(info, capsule) {
  capsule.classList.toggle('crate-np--left', Boolean(CONFIG.nowPlayingLeft));
  if (CONFIG.nowPlayingLeft) {
    if (info.previousElementSibling !== capsule) info.before(capsule);
  } else if (info.nextElementSibling !== capsule) {
    info.after(capsule);
  }
}

/**
 * Puts Diaton's capsule into the track block and returns whether the structure is ready.
 * Idempotent across re-renders and live-updates placement when `CONFIG.nowPlayingLeft` changes.
 */
export function mountNowPlaying(widget) {
  if (!CONFIG.nowPlaying) {
    unmountNowPlaying();
    return false;
  }

  const info = findTrackInfo(widget);
  if (!info) return false;

  const wrap = info.parentElement || widget;
  if (widgetHost && widgetHost !== widget) {
    restoreNativeMixBadge(widgetHost);
  }
  if (wrapHost && wrapHost !== wrap) {
    restoreNativeMixBadge(wrapHost);
    wrapHost.classList.remove('crate-np-wrap');
  }

  infoHost = info;
  wrapHost = wrap;
  widgetHost = widget;
  info.classList.add('crate-np-info');
  wrap.classList.add('crate-np-wrap');

  let capsule = widget.querySelector('.crate-np');
  if (!capsule) {
    capsule = el('div', 'crate-np');
    keyHost = el('span', 'crate-np__key');
    metaHost = el('span', 'crate-np__meta');
    nextUpHost = el('span', 'crate-nextup');
    capsule.append(keyHost, metaHost, nextUpHost);
  } else {
    keyHost = capsule.querySelector('.crate-np__key');
    metaHost = capsule.querySelector('.crate-np__meta');
    nextUpHost = capsule.querySelector('.crate-nextup');
    if (!nextUpHost) {
      nextUpHost = el('span', 'crate-nextup');
      capsule.appendChild(nextUpHost);
    }
  }

  capsuleHost = capsule;
  positionCapsule(info, capsule);
  const scanRoot = widget || wrap;
  hideNativeMixBadge(scanRoot, info, capsule);
  observeWrap(scanRoot);
  return true;
}

/**
 * Spotify fires queue updates and remounts the player bar far more often than the song changes,
 * and each redraw used to rebuild the badge (replaying its fade-in) and blank Next Up while it
 * waited for data: the key visibly flashed. Now each part redraws only when what it shows changes,
 * and the fade-in plays once per track.
 */
function renderKey(info, trackUri) {
  const sig = [
    trackUri,
    info.key,
    info.mode,
    info.tempo,
    // What the "?" mark depends on: the second reading of the key, and the setting.
    info.altKey,
    info.altMode,
    CONFIG.keyConfidence,
    CONFIG.key,
    CONFIG.camelot,
    CONFIG.chipStyle,
    getFilterState().matchNowPlaying,
  ].join('|');
  if (keyHost.dataset.sig === sig && keyHost.firstChild) return;
  keyHost.dataset.sig = sig;
  keyHost.textContent = '';
  if (!CONFIG.key && !CONFIG.camelot) return;

  const camelot = camelotFromKey(info.key, info.mode);
  const label = formatKeyLabel(info.key, info.mode, {
    showKey: CONFIG.key,
    showCamelot: CONFIG.camelot,
  });
  if (!label) return;

  const uncertain = Boolean(camelot) && keyIsUncertain(info);
  const spoken = camelot
    ? `${keyName(info.key, info.mode)} (${camelot})${uncertain ? `, ${UNCERTAIN_KEY_LABEL}` : ''}`
    : '';
  const chip = createChip(CONFIG.camelot && camelot ? camelot : '', label, {
    interactive: Boolean(camelot),
    pressed: Boolean(getFilterState().matchNowPlaying),
    camelot: camelot || '',
    tempo: info.tempo,
    source: info.source || info.keySource || 'audio-features',
    uri: trackUri,
    nowPlaying: true,
    uncertain,
    ariaLabel: camelot ? `${spoken} — click to match Now Playing` : undefined,
  });
  if (trackUri !== animatedUri) {
    chip.classList.add('crate-animate');
    animatedUri = trackUri;
  }
  keyHost.appendChild(chip);
}

function renderMeta(info) {
  const parts = [];
  if (CONFIG.bpm) {
    const bpmText = formatBpm(info.tempo);
    if (bpmText) parts.push(bpmText);
  }
  parts.push(...formatMetaStats(info, CONFIG));
  const text = parts.join(' · ');
  if (metaHost.textContent !== text) metaHost.textContent = text;
}

function clearNextUp() {
  if (!nextUpHost) return;
  nextUpHost.textContent = '';
  nextUpHost.className = 'crate-nextup';
  delete nextUpHost.dataset.sig;
  nextUpHost.removeAttribute('title');
  nextUpHost.removeAttribute('aria-label');
}

export function getNextQueueTrackUri() {
  const nextTracks = Spicetify?.Queue?.nextTracks;
  if (!Array.isArray(nextTracks)) return null;
  for (const next of nextTracks) {
    const uri = next?.contextTrack?.uri || next?.uri || null;
    if (!uri) continue;
    const hidden =
      next?.contextTrack?.metadata?.hidden === 'true' || next?.metadata?.hidden === 'true';
    if (hidden || uri === 'spotify:delimiter' || uri.startsWith('spotify:meta:')) continue;
    return isTrackUri(uri) ? uri : null;
  }
  return null;
}

async function renderNextUp(currentInfo, seq, expectedTrackUri) {
  if (!nextUpHost || !currentInfo) return;
  // Like the key chip beside it, Next Up is a key readout: hidden when both are switched off.
  if (!CONFIG.key && !CONFIG.camelot) {
    clearNextUp();
    return;
  }

  const nextUri = getNextQueueTrackUri();
  const nextId = parseTrackId(nextUri);
  if (!nextId) {
    clearNextUp();
    return;
  }

  const nextInfo = await getTrackInfo(nextId);
  if (seq !== renderSeq) return;
  if (Spicetify?.Player?.data?.item?.uri !== expectedTrackUri) return;
  if (!nextUpHost || !nextUpHost.isConnected) return;
  if (!nextInfo) {
    clearNextUp();
    return;
  }

  const nextCamelot = camelotFromKey(nextInfo.key, nextInfo.mode);
  const assessment = nextCamelot ? assessTransition(currentInfo, nextInfo) : null;
  if (!assessment || assessment.level === 'unknown') {
    clearNextUp();
    return;
  }

  const word = nextUpWord(assessment);
  const nextKey = compactKeyLabel(nextCamelot);
  const nextBpm = tempoReadings(nextInfo.tempo).bpm;
  const labelParts = [`Next in queue: ${nextKey}`];
  if (nextBpm) labelParts.push(`${nextBpm} BPM`);
  labelParts.push(word);
  if (assessment.summary) labelParts.push(assessment.summary);
  const fullLabel = labelParts.join(' · ');

  // Same next track, same verdict, same settings: leave it exactly as it is.
  const sig = [nextUri, nextCamelot, assessment.level, word, fullLabel, CONFIG.chipStyle].join('|');
  if (nextUpHost.dataset.sig === sig) return;
  nextUpHost.dataset.sig = sig;

  // Calm by design: the icon carries the colour (green, grey, amber), the words stay muted, so a
  // clash reads as a heads-up about the next track rather than an error in this one.
  nextUpHost.className = `crate-nextup crate-nextup--${assessment.level}`;
  nextUpHost.textContent = '';
  const upNext = el('span', 'crate-nextup__icon crate-nextup__icon--next');
  upNext.innerHTML = ICON_UP_NEXT;
  const fit = el('span', 'crate-nextup__icon crate-nextup__icon--fit');
  fit.innerHTML = FIT_ICON[assessment.level] || ICON_FIT_OK;
  nextUpHost.append(
    upNext,
    keyChip(nextCamelot, { small: true }),
    fit,
    el('span', 'crate-nextup__word', word),
  );
  nextUpHost.title = fullLabel;
  nextUpHost.setAttribute('aria-label', fullLabel);
}

function clear() {
  if (keyHost) {
    keyHost.textContent = '';
    delete keyHost.dataset.sig;
  }
  if (metaHost) metaHost.textContent = '';
  clearNextUp();
}

export async function updateNowPlayingWidget() {
  const seq = ++renderSeq;

  if (!CONFIG.nowPlaying) {
    unmountNowPlaying();
    return;
  }

  if (!keyHost || !metaHost || !infoHost || !capsuleHost?.isConnected) {
    const widget = findNowPlayingWidget();
    if (!widget || !mountNowPlaying(widget)) return;
  } else {
    positionCapsule(infoHost, capsuleHost);
    const scanRoot = widgetHost || wrapHost;
    if (scanRoot) hideNativeMixBadge(scanRoot, infoHost, capsuleHost);
  }

  const trackUri = Spicetify?.Player?.data?.item?.uri;
  const id = !isLocalUri(trackUri) ? parseTrackId(trackUri) : null;
  if (!trackUri || !id) {
    clear();
    syncNowPlayingFilter(null, null);
    return;
  }

  const info = await getTrackInfo(id);

  // Stale-URI guard: ignore out-of-order resolves after rapid track skips.
  if (seq !== renderSeq || Spicetify?.Player?.data?.item?.uri !== trackUri) return;
  if (!CONFIG.nowPlaying || !keyHost || !metaHost) return;

  if (info) {
    renderKey(info, trackUri);
    renderMeta(info);
    syncNowPlayingFilter(camelotFromKey(info.key, info.mode), info.tempo);
    await renderNextUp(info, seq, trackUri);
  } else {
    clear();
    syncNowPlayingFilter(null, null);
  }
}

export function disposeNowPlayingListener() {
  disconnectWrapObserver();
  if (listenerCleanup) {
    listenerCleanup();
    listenerCleanup = null;
  }
}

export function initNowPlayingListener() {
  disposeNowPlayingListener();

  const onSongChange = () => {
    updateNowPlayingWidget();
  };
  const onQueueUpdate = () => {
    updateNowPlayingWidget();
  };

  Spicetify?.Player?.addEventListener?.('songchange', onSongChange);

  const playerEvents =
    Spicetify?.Platform?.PlayerAPI?._events ||
    Spicetify?.Platform?.PlayerAPI?.getEvents?.() ||
    null;

  let queueEventBound = false;
  if (playerEvents && typeof playerEvents.addListener === 'function') {
    try {
      playerEvents.addListener('queue_update', onQueueUpdate);
      queueEventBound = true;
    } catch {
      queueEventBound = false;
    }
  }

  listenerCleanup = () => {
    try {
      Spicetify?.Player?.removeEventListener?.('songchange', onSongChange);
    } catch {}
    if (queueEventBound && typeof playerEvents?.removeListener === 'function') {
      try {
        playerEvents.removeListener('queue_update', onQueueUpdate);
      } catch {}
    }
  };

  return disposeNowPlayingListener;
}
