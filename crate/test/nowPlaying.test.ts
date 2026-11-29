import test from 'node:test';
import assert from 'node:assert/strict';

import { hideNativeMixBadge, nextUpWord, restoreNativeMixBadge } from '../src/player/nowPlaying.ts';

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
