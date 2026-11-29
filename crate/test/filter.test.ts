import assert from 'node:assert/strict';
import test from 'node:test';

import { trackDb } from '../src/data/trackCache.ts';
import {
  clearFilter,
  getActiveFilter,
  getFilterState,
  matchesFilter,
  refreshFilter,
  ROW_SELECTOR,
  setFilter,
  syncNowPlayingFilter,
  toggleMatchNowPlaying,
} from '../src/tracklist/filter.ts';

function makeRow(uri) {
  const classes = new Set();
  return {
    dataset: { crateUri: uri },
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c, force) => {
        if (force) classes.add(c);
        else classes.delete(c);
      },
      contains: (c) => classes.has(c),
    },
  };
}

function makeHeader() {
  const attrs = new Map();
  let text = 'Diaton';
  const replacements = [];
  const label = {
    get textContent() {
      return text;
    },
    set textContent(value) {
      replacements.push(value);
      text = value;
    },
  };
  const header = {
    title: '',
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null,
    removeAttribute: (k) => {
      if (k === 'title') header.title = '';
      attrs.delete(k);
    },
  };
  return { header, label, replacements };
}

test('refreshing the filter only replaces header text when the displayed key changes', (t) => {
  const { label, replacements } = makeHeader();
  globalThis.document = {
    querySelectorAll: (selector) => (selector === '.crateHeaderCol .crateheader' ? [label] : []),
  };
  t.after(() => {
    clearFilter();
    delete globalThis.document;
  });

  refreshFilter();
  setFilter('8A');
  refreshFilter();
  clearFilter();
  refreshFilter();

  assert.deepEqual(replacements, ['Diaton · 8A', 'Diaton']);
});

test('combined key + ±6% BPM filter supports half/double-time and updates header match count', (t) => {
  // 8A = A minor (key 9, mode 0); 9A = E minor (key 4, mode 0); 2A = E♭ minor (key 3, mode 0)
  trackDb.t1 = { key: 9, mode: 0, tempo: 128 }; // 8A, exact BPM
  trackDb.t2 = { key: 4, mode: 0, tempo: 65 }; // 9A (+1), double-time 130 (+1.56%) -> match
  trackDb.t3 = { key: 4, mode: 0, tempo: 142 }; // 9A (+1), +10.9% -> BPM clash
  trackDb.t4 = { key: 3, mode: 0, tempo: 128 }; // 2A (tritone) -> key clash

  const rows = [
    makeRow('spotify:track:t1'),
    makeRow('spotify:track:t2'),
    makeRow('spotify:track:t3'),
    makeRow('spotify:track:t4'),
  ];
  const { header, label } = makeHeader();

  globalThis.document = {
    querySelectorAll: (selector) => {
      if (selector === '.crateHeaderCol .crateheader') return [label];
      if (selector === '.crateHeaderCol') return [header];
      if (selector === ROW_SELECTOR) return rows;
      if (selector === '.crate-dimmed')
        return rows.filter((r) => r.classList.contains('crate-dimmed'));
      return [];
    },
  };

  t.after(() => {
    clearFilter();
    delete trackDb.t1;
    delete trackDb.t2;
    delete trackDb.t3;
    delete trackDb.t4;
    delete globalThis.document;
  });

  setFilter('8A', { tempo: 128 });

  assert.equal(matchesFilter(trackDb.t1), true);
  assert.equal(matchesFilter(trackDb.t2), true);
  assert.equal(matchesFilter(trackDb.t3), false);
  assert.equal(matchesFilter(trackDb.t4), false);

  assert.equal(rows[0].classList.contains('crate-dimmed'), false);
  assert.equal(rows[1].classList.contains('crate-dimmed'), false);
  assert.equal(rows[2].classList.contains('crate-dimmed'), true);
  assert.equal(rows[3].classList.contains('crate-dimmed'), true);

  assert.equal(label.textContent, 'Diaton · 8A · ±6% · 2');
  assert.equal(header.getAttribute('data-filter-active'), 'true');

  clearFilter();
  assert.equal(label.textContent, 'Diaton');
  assert.equal(header.getAttribute('data-filter-active'), null);
  assert.equal(
    rows.some((r) => r.classList.contains('crate-dimmed')),
    false,
  );
});

test('the match count and dimming skip key chips that share the row attribute', (t) => {
  trackDb.c1 = { key: 9, mode: 0, tempo: 124 }; // 8A
  trackDb.c2 = { key: 3, mode: 0, tempo: 124 }; // 2A, clashes with 8A

  const rows = [makeRow('spotify:track:c1'), makeRow('spotify:track:c2')];
  // Each row's key chip carries the same uri, exactly as renderCell builds it.
  const chips = rows.map((row) => {
    const chip = makeRow(row.dataset.crateUri);
    chip.classList.add('crate-chip');
    return chip;
  });
  const tagged = [...rows, ...chips];
  const { header, label } = makeHeader();

  // A tiny selector engine: enough to tell the row selector from a bare attribute selector.
  globalThis.document = {
    querySelectorAll: (selector) => {
      if (selector === '.crateHeaderCol .crateheader') return [label];
      if (selector === '.crateHeaderCol') return [header];
      if (selector === '[data-crate-uri]') return tagged;
      if (selector === '[data-crate-uri]:not(.crate-chip)')
        return tagged.filter((n) => !n.classList.contains('crate-chip'));
      if (selector === '.crate-dimmed')
        return tagged.filter((n) => n.classList.contains('crate-dimmed'));
      return [];
    },
  };

  t.after(() => {
    clearFilter();
    delete trackDb.c1;
    delete trackDb.c2;
    delete globalThis.document;
  });

  setFilter('8A');

  assert.equal(label.textContent, 'Diaton · 8A · 1');
  assert.equal(rows[1].classList.contains('crate-dimmed'), true);
  assert.equal(
    chips.some((chip) => chip.classList.contains('crate-dimmed')),
    false,
  );
});

test('Match Now Playing toggles, follows songchange via syncNowPlayingFilter, and survives nav keep flag', (t) => {
  const { label } = makeHeader();
  const npChip = {
    dataset: { crateNowPlaying: 'true', camelot: '8A' },
    attrs: new Map(),
    setAttribute(k, v) {
      this.attrs.set(k, v);
    },
  };

  globalThis.document = {
    querySelectorAll: (selector) => {
      if (selector === '.crateHeaderCol .crateheader') return [label];
      if (selector === '.crate-chip[data-camelot]') return [npChip];
      return [];
    },
  };

  t.after(() => {
    clearFilter();
    delete globalThis.document;
  });

  toggleMatchNowPlaying('8A', 124);
  assert.equal(getActiveFilter(), '8A');
  assert.deepEqual(getFilterState(), {
    code: '8A',
    tempo: 124,
    pitchWindow: 6,
    matchNowPlaying: true,
  });
  assert.equal(npChip.attrs.get('aria-pressed'), 'true');

  // Navigation clears manual filters but keeps active Match Now Playing when requested.
  clearFilter({ keepMatchNowPlaying: true });
  assert.equal(getFilterState().matchNowPlaying, true);
  assert.equal(getActiveFilter(), '8A');

  // Song change updates active key + tempo automatically.
  syncNowPlayingFilter('11B', 130);
  assert.equal(getActiveFilter(), '11B');
  assert.equal(getFilterState().tempo, 130);
  assert.equal(label.textContent, 'Diaton · 11B · ±6%');

  // Toggling Match Now Playing off clears everything.
  toggleMatchNowPlaying('11B', 130);
  assert.equal(getActiveFilter(), null);
  assert.equal(getFilterState().matchNowPlaying, false);
  assert.equal(npChip.attrs.get('aria-pressed'), 'false');
});
