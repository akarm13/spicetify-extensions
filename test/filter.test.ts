import assert from 'node:assert/strict';
import test from 'node:test';

import { trackDb } from '../src/data/trackCache.ts';
import { clearContextCache } from '../src/spotify/contextTracks.ts';
import {
  applyFilterToRow,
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

/** Lets the background list read and the batched header update run. */
const settle = async () => {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

/** A playlist page whose full contents the client can enumerate, as `loadContextTracks` reads it. */
function installPlaylist(t, pathname, ids, getContents = null) {
  const items = ids.map((id) => ({
    uri: `spotify:track:${id}`,
    name: id,
    artists: [{ name: 'Artist' }],
  }));
  globalThis.Spicetify = {
    Platform: {
      History: { location: { pathname } },
      PlaylistAPI: {
        getContents: getContents ?? (async () => ({ items, totalLength: items.length })),
      },
    },
  };
  clearContextCache();
  t.after(() => {
    clearContextCache();
    delete globalThis.Spicetify;
  });
  return items;
}

test('combined key + ±6% BPM filter supports half/double-time and counts the whole list', async (t) => {
  // 8A = A minor (key 9, mode 0); 9A = E minor (key 4, mode 0); 2A = E♭ minor (key 3, mode 0)
  trackDb.t1 = { key: 9, mode: 0, tempo: 128 }; // 8A, exact BPM
  trackDb.t2 = { key: 4, mode: 0, tempo: 65 }; // 9A (+1), double-time 130 (+1.56%) -> match
  trackDb.t3 = { key: 4, mode: 0, tempo: 142 }; // 9A (+1), +10.9% -> BPM clash
  trackDb.t4 = { key: 3, mode: 0, tempo: 128 }; // 2A (tritone) -> key clash
  // Further down the playlist, not rendered: the list is virtualized.
  trackDb.t5 = { key: 9, mode: 0, tempo: 126 }; // 8A -> match
  trackDb.t6 = { key: 0, mode: 1, tempo: 127 }; // 8B (relative) -> match
  trackDb.t7 = { key: 3, mode: 0, tempo: 127 }; // 2A -> key clash
  installPlaylist(t, '/playlist/filter-count', ['t1', 't2', 't3', 't4', 't5', 't6', 't7']);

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
    delete trackDb.t5;
    delete trackDb.t6;
    delete trackDb.t7;
    delete globalThis.document;
  });

  setFilter('8A', { tempo: 128 });

  // Until the whole list has been read there is no number: two of the four rendered rows match,
  // and "2" would read like a playlist total.
  assert.equal(label.textContent, 'Diaton · 8A · ±6%');

  assert.equal(matchesFilter(trackDb.t1), true);
  assert.equal(matchesFilter(trackDb.t2), true);
  assert.equal(matchesFilter(trackDb.t3), false);
  assert.equal(matchesFilter(trackDb.t4), false);

  assert.equal(rows[0].classList.contains('crate-dimmed'), false);
  assert.equal(rows[1].classList.contains('crate-dimmed'), false);
  assert.equal(rows[2].classList.contains('crate-dimmed'), true);
  assert.equal(rows[3].classList.contains('crate-dimmed'), true);

  await settle();
  assert.equal(label.textContent, 'Diaton · 8A · ±6% · 4', 'matches over all seven tracks');
  assert.equal(header.getAttribute('data-filter-active'), 'true');

  clearFilter();
  assert.equal(label.textContent, 'Diaton');
  assert.equal(header.getAttribute('data-filter-active'), null);
  assert.equal(
    rows.some((r) => r.classList.contains('crate-dimmed')),
    false,
  );
});

test('dimming skips key chips that share the row attribute, and rendered rows are never counted', async (t) => {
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
  await settle();

  // No client list here, so the full list cannot be read: the label stands without a number.
  assert.equal(label.textContent, 'Diaton · 8A');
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

test('a page the client cannot enumerate shows no count, since that list is only the rendered rows', async (t) => {
  trackDb.d1 = { key: 9, mode: 0, tempo: 124 }; // 8A
  const { label } = makeHeader();
  const row = { ...makeRow('spotify:track:d1'), querySelector: () => null };
  globalThis.Spicetify = { Platform: { History: { location: { pathname: '/artist/someone' } } } };
  globalThis.document = {
    querySelectorAll: (selector) => {
      if (selector === '.crateHeaderCol .crateheader') return [label];
      if (selector === '[data-crate-uri]' || selector === ROW_SELECTOR) return [row];
      return [];
    },
  };
  clearContextCache();
  t.after(() => {
    clearFilter();
    clearContextCache();
    delete trackDb.d1;
    delete globalThis.Spicetify;
    delete globalThis.document;
  });

  setFilter('8A');
  await settle();
  assert.equal(label.textContent, 'Diaton · 8A');
});

test('clearing the filter aborts the background count, and a late list never writes a number', async (t) => {
  trackDb.a1 = { key: 9, mode: 0, tempo: 124 };
  const { label } = makeHeader();
  let release;
  let reads = 0;
  const items = installPlaylist(t, '/playlist/filter-abort', ['a1'], () => {
    reads += 1;
    return new Promise((resolve) => {
      release = () => resolve({ items, totalLength: items.length });
    });
  });
  globalThis.document = {
    querySelectorAll: (selector) => (selector === '.crateHeaderCol .crateheader' ? [label] : []),
  };
  t.after(() => {
    clearFilter();
    delete trackDb.a1;
    delete globalThis.document;
  });

  setFilter('8A');
  await settle();
  assert.equal(reads, 1, 'switching a filter on reads the full list');
  assert.equal(label.textContent, 'Diaton · 8A');

  clearFilter();
  release();
  await settle();
  assert.equal(label.textContent, 'Diaton');

  // The same filter again reads the list afresh and shows its count.
  setFilter('8A');
  await settle();
  release();
  await settle();
  assert.equal(label.textContent, 'Diaton · 8A · 1');
});

test('a row render touches only its row; the header refresh is batched', async (t) => {
  trackDb.r1 = { key: 9, mode: 0, tempo: 124 }; // 8A
  trackDb.r2 = { key: 3, mode: 0, tempo: 124 }; // 2A
  const { label } = makeHeader();
  let queries = 0;
  globalThis.document = {
    querySelectorAll: (selector) => {
      queries += 1;
      return selector === '.crateHeaderCol .crateheader' ? [label] : [];
    },
  };
  t.after(() => {
    clearFilter();
    delete trackDb.r1;
    delete trackDb.r2;
    delete globalThis.document;
  });

  setFilter('8A');
  await settle();
  queries = 0;

  const rows = [];
  for (let i = 0; i < 40; i += 1) {
    const row = makeRow(`spotify:track:${i % 2 ? 'r2' : 'r1'}`);
    rows.push(row);
    applyFilterToRow(row);
  }
  assert.equal(queries, 0, 'rendering rows must not query the document');
  assert.equal(rows[0].classList.contains('crate-dimmed'), false);
  assert.equal(rows[1].classList.contains('crate-dimmed'), true);

  await settle();
  assert.ok(queries > 0 && queries <= 3, `one batched refresh for 40 rows, saw ${queries} queries`);
  assert.equal(label.textContent, 'Diaton · 8A');
});

test('applyFilterToRow skips document queries when no filter is active and respects CONFIG.pitchWindow', async (t) => {
  const { CONFIG, resetConfig } = await import('../src/config.ts');
  let queries = 0;
  globalThis.document = {
    querySelectorAll: () => {
      queries += 1;
      return [];
    },
  };
  t.after(() => {
    clearFilter();
    resetConfig({ keepBridge: false });
    delete globalThis.document;
  });

  clearFilter();
  queries = 0;
  for (let i = 0; i < 20; i += 1) {
    applyFilterToRow(makeRow(`spotify:track:idle${i}`));
  }
  await settle();
  assert.equal(queries, 0, 'idle row renders must never schedule full-document filter queries');

  // Configurable pitch window: ±3% and key-only (0).
  CONFIG.pitchWindow = 3;
  setFilter('8A', { tempo: 128 });
  assert.equal(getFilterState().pitchWindow, 3);
  assert.equal(getFilterState().tempo, 128);

  CONFIG.pitchWindow = 0;
  setFilter('8A', { tempo: 128 });
  assert.equal(getFilterState().tempo, null, 'pitchWindow 0 filters by key only');
});
