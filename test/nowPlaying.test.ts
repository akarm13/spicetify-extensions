import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getNextQueueTrackUri,
  hideNativeMixBadge,
  nextUpWord,
  restoreNativeMixBadge,
  unmountNowPlaying,
  updateNowPlayingWidget,
} from '../src/player/nowPlaying.ts';
import { assessTransition } from '../src/music/mixing.ts';
import { CONFIG, resetConfig } from '../src/config.ts';
import { CACHE_SCHEMA_VERSION, trackDb } from '../src/data/trackCache.ts';

function makeNode(tag, { className = '', attrs = {}, text = '', children = [] } = {}) {
  const classes = new Set(className ? className.split(/\s+/).filter(Boolean) : []);
  const attrMap = new Map(Object.entries(attrs));

  const node = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    parentElement: null,
    children: [],
    _text: text,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
    },
    setAttribute(k, v) {
      attrMap.set(k, String(v));
    },
    getAttribute(k) {
      return attrMap.has(k) ? attrMap.get(k) : null;
    },
    removeAttribute(k) {
      attrMap.delete(k);
    },
    matches(selector) {
      return selector.split(',').some((raw) => {
        const sel = raw.trim();
        if (sel === 'img') return node.tagName === 'IMG';
        if (sel === 'button') return node.tagName === 'BUTTON';
        if (sel === '.crate-np') return classes.has('crate-np');
        if (sel === '.crate-np-info') return classes.has('crate-np-info');
        const eq = sel.match(/^\[([^=\]]+)="([^"]+)"\]$/);
        if (eq) return attrMap.get(eq[1]) === eq[2];
        const sub = sel.match(/^\[([^*\]]+)\*="([^"]+)"\]$/);
        if (sub) return (attrMap.get(sub[1]) || '').includes(sub[2]);
        return false;
      });
    },
    contains(target) {
      if (target === node) return true;
      return node.children.some((c) => c.contains(target));
    },
    querySelectorAll(selector) {
      const out = [];
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        out.push(...child.querySelectorAll(selector));
      }
      return out;
    },
    querySelector(selector) {
      return node.querySelectorAll(selector)[0] || null;
    },
    get textContent() {
      if (node.children.length === 0) return node._text;
      // Match real browser DOM Node.prototype.textContent (concatenates with NO separator).
      return node._text + node.children.map((c) => c.textContent).join('');
    },
    set textContent(v) {
      node._text = String(v);
      node.children = [];
    },
  };

  for (const child of children) {
    child.parentElement = node;
    node.children.push(child);
  }
  return node;
}

test('hideNativeMixBadge hides Spotify Mix BPM/Key readout while preserving track info, capsule, and Like button', () => {
  const cover = makeNode('div', { attrs: { 'data-testid': 'cover-art-container' } });
  // Track title literally contains "134 BPM" to verify infoHost is never hidden.
  const info = makeNode('div', { className: 'crate-np-info', text: 'girl$ 134 BPM Dom Dolla' });
  const capsule = makeNode('div', { className: 'crate-np', text: 'C (8B) 134 bpm → ✓ 8B' });
  const nativeMix = makeNode('div', {
    children: [makeNode('span', { text: '134 BPM' }), makeNode('span', { text: '6A' })],
  });
  const likeBtn = makeNode('button', {
    attrs: { 'data-testid': 'add-button', 'aria-label': 'Remove from Liked Songs' },
  });
  const wrap = makeNode('div', {
    className: 'crate-np-wrap',
    children: [cover, info, capsule, nativeMix, likeBtn],
  });

  hideNativeMixBadge(wrap, info, capsule);

  assert.equal(nativeMix.classList.contains('crate-np-native-hidden'), true);
  assert.equal(nativeMix.getAttribute('data-crate-hidden-native'), 'true');
  assert.equal(cover.classList.contains('crate-np-native-hidden'), false);
  assert.equal(info.classList.contains('crate-np-native-hidden'), false);
  assert.equal(capsule.classList.contains('crate-np-native-hidden'), false);
  assert.equal(likeBtn.classList.contains('crate-np-native-hidden'), false);

  restoreNativeMixBadge(wrap);
  assert.equal(nativeMix.classList.contains('crate-np-native-hidden'), false);
  assert.equal(nativeMix.getAttribute('data-crate-hidden-native'), null);
});

test('hideNativeMixBadge drills into shared wrapper without hiding the Like button and handles split BPM + Camelot siblings', () => {
  const info = makeNode('div', { className: 'crate-np-info', text: 'girl$ Dom Dolla' });
  const capsule = makeNode('div', { className: 'crate-np', text: 'C (8B) 134 bpm' });
  const bpmOnly = makeNode('div', { text: '134 BPM' });
  const keyOnly = makeNode('div', { text: '6A' });
  const likeBtn = makeNode('button', {
    attrs: { 'data-testid': 'add-button', 'aria-label': 'Save to Liked Songs' },
  });
  const rightGroup = makeNode('div', { children: [bpmOnly, keyOnly, likeBtn] });
  const wrap = makeNode('div', {
    className: 'crate-np-wrap',
    children: [info, capsule, rightGroup],
  });

  hideNativeMixBadge(wrap, info, capsule);

  assert.equal(rightGroup.classList.contains('crate-np-native-hidden'), false);
  assert.equal(bpmOnly.classList.contains('crate-np-native-hidden'), true);
  assert.equal(keyOnly.classList.contains('crate-np-native-hidden'), true);
  assert.equal(likeBtn.classList.contains('crate-np-native-hidden'), false);

  // If Spotify reuses the node for unrelated text later, rescanning restores it.
  bpmOnly.textContent = 'Lyrics';
  hideNativeMixBadge(wrap, info, capsule);
  assert.equal(bpmOnly.classList.contains('crate-np-native-hidden'), false);
  assert.equal(keyOnly.classList.contains('crate-np-native-hidden'), false);
});

test('hideNativeMixBadge matches real DOM concatenated textContent ("135 BPM7A" and "7A135 BPM")', () => {
  const info = makeNode('div', { className: 'crate-np-info', text: 'ACID Hardwell' });
  const capsule = makeNode('div', { className: 'crate-np', text: 'C (8B) 135 bpm' });
  const stacked = makeNode('div', {
    children: [makeNode('span', { text: '135 BPM' }), makeNode('span', { text: '7A' })],
  });
  const reversed = makeNode('div', {
    children: [makeNode('span', { text: '7A' }), makeNode('span', { text: '135 BPM' })],
  });
  const likeBtn = makeNode('button', { attrs: { 'aria-label': 'Remove from Your Library' } });
  const widget = makeNode('div', { children: [info, capsule, stacked, reversed, likeBtn] });

  assert.equal(stacked.textContent, '135 BPM7A');
  assert.equal(reversed.textContent, '7A135 BPM');

  hideNativeMixBadge(widget, info, capsule);

  assert.equal(stacked.classList.contains('crate-np-native-hidden'), true);
  assert.equal(reversed.classList.contains('crate-np-native-hidden'), true);
  assert.equal(likeBtn.classList.contains('crate-np-native-hidden'), false);
});

test('Next Up says in words how the next track fits, naming what clashes', () => {
  assert.equal(nextUpWord({ level: 'great' }), 'good mix');
  assert.equal(nextUpWord({ level: 'ok' }), 'workable');
  assert.equal(nextUpWord({ level: 'clash', reason: 'key' }), 'key clash');
  assert.equal(nextUpWord({ level: 'clash', reason: 'tempo' }), 'tempo clash');
  assert.equal(nextUpWord({ level: 'clash', reason: 'meter' }), 'meter clash');
  assert.equal(nextUpWord({ level: 'clash' }), 'clash');
  assert.equal(nextUpWord(null), '');
});

/**
 * A small DOM for the player-bar card: a tree with classes, text, sibling insertion and the few
 * selectors the card asks for (`.class`, `[attr="v"]`, `[attr*="v"]`, a tag, comma lists).
 */
function cardNode(tag, className = '') {
  const classes = new Set(className.split(/\s+/).filter(Boolean));
  const attrs = new Map();
  const node = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    parentElement: null,
    children: [],
    dataset: {},
    tabIndex: -1,
    _text: '',
    style: { setProperty() {} },
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      contains: (c) => classes.has(c),
      toggle: (c, force) => (force ? classes.add(c) : classes.delete(c)),
    },
    get className() {
      return [...classes].join(' ');
    },
    set className(value) {
      classes.clear();
      String(value || '')
        .split(/\s+/)
        .filter(Boolean)
        .forEach((c) => classes.add(c));
    },
    get textContent() {
      return node._text + node.children.map((c) => c.textContent).join('');
    },
    set textContent(value) {
      node._text = String(value ?? '');
      node.children = [];
    },
    set innerHTML(_value) {},
    get firstChild() {
      return node.children[0] ?? null;
    },
    get isConnected() {
      return true;
    },
    get previousElementSibling() {
      const siblings = node.parentElement?.children ?? [];
      return siblings[siblings.indexOf(node) - 1] ?? null;
    },
    get nextElementSibling() {
      const siblings = node.parentElement?.children ?? [];
      return siblings[siblings.indexOf(node) + 1] ?? null;
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null,
    removeAttribute: (k) => attrs.delete(k),
    getClientRects: () => [{}],
    remove() {
      const parent = node.parentElement;
      if (parent) parent.children = parent.children.filter((c) => c !== node);
      node.parentElement = null;
    },
    appendChild(child) {
      child.remove?.();
      child.parentElement = node;
      node.children.push(child);
      return child;
    },
    append(...items) {
      items.forEach((item) => node.appendChild(item));
    },
    before(sibling) {
      sibling.remove();
      sibling.parentElement = node.parentElement;
      const siblings = node.parentElement.children;
      siblings.splice(siblings.indexOf(node), 0, sibling);
    },
    after(sibling) {
      sibling.remove();
      sibling.parentElement = node.parentElement;
      const siblings = node.parentElement.children;
      siblings.splice(siblings.indexOf(node) + 1, 0, sibling);
    },
    contains(target) {
      return target === node || node.children.some((c) => c.contains(target));
    },
    matches(selector) {
      return selector.split(',').some((raw) => {
        const sel = raw.trim();
        if (sel.startsWith('.')) return classes.has(sel.slice(1));
        const eq = sel.match(/^\[([^=*\]]+)="([^"]+)"\]$/);
        if (eq) return attrs.get(eq[1]) === eq[2];
        const sub = sel.match(/^\[([^*\]]+)\*="([^"]+)"\]$/);
        if (sub) return (attrs.get(sub[1]) || '').includes(sub[2]);
        return sel.toUpperCase() === node.tagName;
      });
    },
    querySelectorAll(selector) {
      const out = [];
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        out.push(...child.querySelectorAll(selector));
      }
      return out;
    },
    querySelector: (selector) => node.querySelectorAll(selector)[0] || null,
  };
  return node;
}

test('the player-bar card marks an uncertain key like the rows do, and keeps a whole BPM', async (t) => {
  const prevDocument = globalThis.document;
  const prevSpicetify = globalThis.Spicetify;
  const uri = 'spotify:track:npcard1';

  // The player bar: a widget holding the cover and the track text, which the card sits beside.
  const body = cardNode('body');
  const widget = cardNode('div');
  widget.setAttribute('data-testid', 'now-playing-widget');
  const info = cardNode('div', 'main-trackInfo-container');
  body.appendChild(widget);
  widget.appendChild(info);

  globalThis.document = {
    createElement: (tag) => cardNode(tag),
    querySelectorAll: (selector) => body.querySelectorAll(selector),
  };
  globalThis.Spicetify = {
    LocalStorage: { get: () => null, set() {}, remove() {} },
    Player: { data: { item: { uri } } },
  };
  t.after(() => {
    unmountNowPlaying();
    delete trackDb.npcard1;
    resetConfig({ keepBridge: false });
    globalThis.document = prevDocument;
    globalThis.Spicetify = prevSpicetify;
  });

  // A major (11B) at 127.6; the other analysis says D♭ major (3B), a real disagreement.
  const record = {
    v: CACHE_SCHEMA_VERSION,
    source: 'audio-attributes-v2',
    fetchedAt: Date.now(),
    key: 9,
    mode: 1,
    tempo: 127.6,
    keySource: 'attributes',
    tempoSource: 'attributes',
    altKey: 1,
    altMode: 1,
  };
  const draw = async (changes = {}) => {
    trackDb.npcard1 = { ...record, ...changes };
    await updateNowPlayingWidget();
    return widget.querySelector('.crate-np__key').querySelector('.crate-chip');
  };

  for (const style of ['filled', 'tinted', 'dot']) {
    CONFIG.chipStyle = style;
    const chip = await draw();
    assert.ok(chip.className.includes(`crate-chip--${style}`));
    assert.equal(chip.textContent, 'A (11B)?', style);
    assert.equal(chip.querySelector('.crate-chip__mark').getAttribute('aria-hidden'), 'true');
    assert.equal(
      chip.getAttribute('aria-label'),
      'A (11B), key uncertain — click to match Now Playing',
    );
  }
  // The card prints the tempo whole; the chip carries the stored one for the filter and popover.
  assert.equal(widget.querySelector('.crate-np__meta').textContent, '128 BPM');
  assert.equal(widget.querySelector('.crate-chip').dataset.crateTempo, '127.6');

  // The second reading arriving, changing or agreeing redraws the badge without a track change.
  const fifth = await draw({ altKey: 4, altMode: 1 });
  assert.equal(fifth.textContent, 'A (11B)');
  assert.equal(fifth.getAttribute('aria-label'), 'A (11B) — click to match Now Playing');
  assert.equal((await draw({ altKey: undefined, altMode: undefined })).textContent, 'A (11B)');
  assert.equal((await draw()).textContent, 'A (11B)?');

  // And so does the setting, which the card does not need a config event to notice.
  CONFIG.keyConfidence = false;
  const off = await draw();
  assert.equal(off.textContent, 'A (11B)');
  assert.equal(off.querySelector('.crate-chip__mark'), null);
  CONFIG.keyConfidence = true;
  assert.equal((await draw()).textContent, 'A (11B)?');
});

test('getNextQueueTrackUri skips delimiters, meta entries, and hidden tracks, and stops on episodes', (t) => {
  const prevSpicetify = globalThis.Spicetify;
  t.after(() => {
    globalThis.Spicetify = prevSpicetify;
  });

  globalThis.Spicetify = {
    Queue: {
      nextTracks: [
        { contextTrack: { uri: 'spotify:delimiter' } },
        { contextTrack: { uri: 'spotify:meta:delimiter' } },
        { contextTrack: { uri: 'spotify:track:hidden1', metadata: { hidden: 'true' } } },
        { contextTrack: { uri: 'spotify:track:realnext1' } },
      ],
    },
  };
  assert.equal(getNextQueueTrackUri(), 'spotify:track:realnext1');

  // If the first real upcoming item is an episode, return null instead of skipping past it.
  globalThis.Spicetify = {
    Queue: {
      nextTracks: [
        { contextTrack: { uri: 'spotify:delimiter' } },
        { contextTrack: { uri: 'spotify:episode:ep1' } },
        { contextTrack: { uri: 'spotify:track:afterep1' } },
      ],
    },
  };
  assert.equal(getNextQueueTrackUri(), null);
});

test('Next Up clears stale badge when next track has no key data, and 7A -> 7B is good mix', async (t) => {
  const prevDocument = globalThis.document;
  const prevSpicetify = globalThis.Spicetify;
  const prevFetch = globalThis.fetch;

  // Regression: Ice Veins (7A, D minor) -> 7B (F major) is relative major = good mix, not key clash.
  const assessment = assessTransition(
    { key: 2, mode: 0, tempo: 128 },
    { key: 5, mode: 1, tempo: 128 },
  );
  assert.equal(assessment.level, 'great');
  assert.equal(nextUpWord(assessment), 'good mix');

  const cover = cardNode('div');
  cover.setAttribute('data-testid', 'cover-art-container');
  const info = cardNode('div', 'main-trackInfo-container');
  const widget = cardNode('div');
  widget.setAttribute('data-testid', 'now-playing-widget');
  widget.append(cover, info);

  globalThis.document = {
    createElement: (tag) => cardNode(tag),
    querySelectorAll: (sel) => (sel.includes('now-playing-widget') ? [widget] : []),
  };
  globalThis.fetch = async () => {
    throw new Error('offline');
  };
  globalThis.Spicetify = {
    Player: { data: { item: { uri: 'spotify:track:npcur1' } } },
    Queue: { nextTracks: [{ contextTrack: { uri: 'spotify:track:npnext1' } }] },
    Platform: {},
  };

  trackDb.npcur1 = {
    v: CACHE_SCHEMA_VERSION,
    source: 'audio-attributes-v2',
    fetchedAt: Date.now(),
    key: 2,
    mode: 0,
    tempo: 128,
  };
  trackDb.npnext1 = {
    v: CACHE_SCHEMA_VERSION,
    source: 'audio-attributes-v2',
    fetchedAt: Date.now(),
    key: 5,
    mode: 1,
    tempo: 128,
  };

  t.after(() => {
    unmountNowPlaying();
    delete trackDb.npcur1;
    delete trackDb.npnext1;
    resetConfig({ keepBridge: false });
    globalThis.document = prevDocument;
    globalThis.Spicetify = prevSpicetify;
    globalThis.fetch = prevFetch;
  });

  await updateNowPlayingWidget();
  const nextUp = widget.querySelector('.crate-nextup');
  assert.ok(nextUp.textContent.includes('7B'));
  assert.ok(nextUp.textContent.includes('good mix'));

  // Queue changes to a track with no metadata: Next Up must clear instead of keeping 7B stuck.
  globalThis.Spicetify.Queue.nextTracks = [{ contextTrack: { uri: 'spotify:track:unknownnext' } }];
  await updateNowPlayingWidget();
  assert.equal(nextUp.textContent, '');
});
