import assert from 'node:assert/strict';
import test from 'node:test';

function createFakeElement(tagName) {
  const attrs = new Map();
  const styles = new Map();
  const classes = new Set();
  const node = {
    tagName: tagName.toUpperCase(),
    children: [],
    dataset: {},
    tabIndex: -1,
    _text: '',
    // Like the real DOM: an element's own text, then its children's.
    get textContent() {
      return this._text + this.children.map((c) => c.textContent).join('');
    },
    set textContent(v) {
      this._text = String(v ?? '');
      this.children = [];
    },
    get childElementCount() {
      return this.children.length;
    },
    get className() {
      return Array.from(classes).join(' ');
    },
    set className(v) {
      classes.clear();
      String(v || '')
        .split(/\s+/)
        .filter(Boolean)
        .forEach((c) => classes.add(c));
    },
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, force) => {
        if (force) classes.add(c);
        else classes.delete(c);
      },
      contains: (c) => classes.has(c),
    },
    style: {
      setProperty: (k, v) => styles.set(k, String(v)),
      getPropertyValue: (k) => styles.get(k) ?? '',
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null,
    removeAttribute: (k) => attrs.delete(k),
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
    append(...items) {
      items.forEach((item) => this.appendChild(item));
    },
    querySelector(selector) {
      const cls = selector.startsWith('.') ? selector.slice(1) : null;
      const walk = (n) => {
        for (const child of n.children) {
          if (cls && child.classList.contains(cls)) return child;
          const nested = walk(child);
          if (nested) return nested;
        }
        return null;
      };
      return walk(this);
    },
  };
  return node;
}

globalThis.Spicetify = {
  LocalStorage: {
    get: () => null,
    set: () => {},
    remove: () => {},
  },
};

const config = await import('../src/config.ts');
const { trackDb } = await import('../src/data/trackCache.ts');
const { addInfoToTrack, buildRenderSig, renderCell, resetColumnState } =
  await import('../src/tracklist/column.ts');

config.loadConfig();

test('buildRenderSig NEVER leaks CONFIG.token or CONFIG.endpoint and tracks key/tempo/config changes', () => {
  config.CONFIG.endpoint = 'https://secret-bridge.tailnet.ts.net:8446';
  config.CONFIG.token = 'super-secret-bearer-token-9999';
  config.saveConfig();

  const infoA = { key: 9, mode: 0, tempo: 124, popularity: 50, release_date: '2024', v: 3 };
  const sig1 = buildRenderSig('track123', infoA);

  assert.equal(sig1.includes('super-secret-bearer-token-9999'), false);
  assert.equal(sig1.includes('secret-bridge.tailnet.ts.net'), false);

  // Updating key or tempo must invalidate signature even when popularity & release_date stay identical.
  const sigKeyChanged = buildRenderSig('track123', { ...infoA, key: 4 });
  assert.notEqual(sigKeyChanged, sig1);

  const sigTempoChanged = buildRenderSig('track123', { ...infoA, tempo: 128 });
  assert.notEqual(sigTempoChanged, sig1);

  const sigVersionChanged = buildRenderSig('track123', { ...infoA, v: 2 });
  assert.notEqual(sigVersionChanged, sig1);

  // Updating config bumps getConfigVersion() and invalidates signature without embedding CONFIG.
  config.CONFIG.bpm = false;
  config.saveConfig();
  const sigConfigChanged = buildRenderSig('track123', infoA);
  assert.notEqual(sigConfigChanged, sig1);
  assert.equal(sigConfigChanged.includes('super-secret-bearer-token-9999'), false);

  config.resetConfig({ keepBridge: false });
  resetColumnState();
});

test('renderCell omits missing BPM and undefined audio features instead of printing 0 bpm / E undefined / dB NaN', (t) => {
  globalThis.document = {
    createElement: (tag) => createFakeElement(tag),
    querySelectorAll: () => [],
  };

  t.after(() => {
    config.resetConfig({ keepBridge: false });
    delete globalThis.document;
  });

  // Enable every field on a partial AUDIO_ATTRIBUTES_V2 record with tempo: 0 / missing Echo Nest stats.
  Object.assign(config.CONFIG, {
    key: true,
    camelot: true,
    bpm: true,
    energy: true,
    danceability: true,
    acousticness: true,
    instrumentalness: true,
    liveness: true,
    loudness: true,
    speechiness: true,
    valence: true,
    timeSignature: true,
    popularity: true,
    year: true,
  });

  const cellZeroTempo = renderCell(
    { key: 4, mode: 1, tempo: 0, source: 'audio-attributes-v2' },
    true,
    { trackUri: 'spotify:track:abc123' },
  );
  const textZero = cellZeroTempo.textContent;
  assert.ok(textZero.includes('E (12B)'));
  assert.equal(textZero.includes('0 bpm'), false);
  assert.equal(textZero.includes('NaN'), false);
  assert.equal(textZero.includes('undefined'), false);
  assert.equal(cellZeroTempo.querySelector('.crate-bpm'), null);
  assert.equal(cellZeroTempo.querySelector('.crate-meta'), null);

  // Verify accessible interactive chip attributes on a complete record.
  const cellFull = renderCell(
    {
      key: 9,
      mode: 0,
      tempo: 126.4,
      energy: 78,
      loudness: -7.2,
      release_date: '2025',
      source: 'audio-features',
    },
    true,
    { trackUri: 'spotify:track:xyz789' },
  );

  const chip = cellFull.querySelector('.crate-chip');
  assert.ok(chip);
  assert.equal(chip.getAttribute('role'), 'button');
  assert.equal(chip.tabIndex, 0);
  assert.equal(chip.getAttribute('aria-pressed'), 'false');
  assert.equal(chip.dataset.camelot, '8A');
  // The chip carries the stored tempo for the filter and the popover; the row prints it whole.
  assert.equal(chip.dataset.crateTempo, '126.4');
  assert.equal(chip.dataset.crateUri, 'spotify:track:xyz789');
  assert.equal(chip.dataset.crateSource, 'audio-features');

  const bpm = cellFull.querySelector('.crate-bpm');
  assert.equal(bpm.textContent, '126 BPM');

  const meta = cellFull.querySelector('.crate-meta');
  assert.ok(meta);
  assert.equal(meta.textContent, 'E 78·dB -7.2·2025');
});

test('addInfoToTrack stamps data-crate-ver without leaking credentials and updates on key/tempo change', (t) => {
  globalThis.document = {
    createElement: (tag) => createFakeElement(tag),
    querySelectorAll: () => [],
  };

  t.after(() => {
    delete trackDb.track999;
    config.resetConfig({ keepBridge: false });
    resetColumnState();
    delete globalThis.document;
  });

  config.CONFIG.playlist = true;
  config.CONFIG.endpoint = 'https://private.tailnet.ts.net:8446';
  config.CONFIG.token = 'top-secret-token-xyz';
  config.saveConfig();

  trackDb.track999 = {
    v: 3,
    source: 'audio-features',
    key: 4,
    mode: 1,
    tempo: 124,
    popularity: 60,
    release_date: '2024',
  };

  const track = createFakeElement('div');
  track.setAttribute('data-uri', 'spotify:track:track999');
  track.closest = () => null;
  track.querySelectorAll = () => [];

  addInfoToTrack(track, false);
  assert.equal(track.dataset.crateUri, 'spotify:track:track999');
  assert.ok(track.dataset.crateVer);
  assert.equal(track.dataset.crateVer.includes('top-secret-token-xyz'), false);
  assert.equal(track.dataset.crateVer.includes('private.tailnet.ts.net'), false);

  const firstVer = track.dataset.crateVer;
  trackDb.track999 = { ...trackDb.track999, key: 9, mode: 0, tempo: 128 };
  addInfoToTrack(track, false);
  assert.notEqual(track.dataset.crateVer, firstVer);
  assert.equal(track.dataset.crateVer.includes('top-secret-token-xyz'), false);
});

test('a cell fades in the first time its track appears, not every time the row is recycled', (t) => {
  globalThis.document = {
    createElement: (tag) => createFakeElement(tag),
    querySelectorAll: () => [],
  };
  t.after(() => {
    delete globalThis.document;
  });
  const info = { v: 4, source: 'audio-attributes-v2', key: 9, mode: 0, tempo: 124 };
  const uri = 'spotify:track:fadeonce0000000000001';
  const first = renderCell(info, true, { trackUri: uri });
  const again = renderCell(info, true, { trackUri: uri });
  assert.ok(first.className.includes('crate-animate'));
  assert.ok(!again.className.includes('crate-animate'), 'a recycled row must not flash');
});

test('a row recycled into an episode or local file drops its track tag and its dimming', async (t) => {
  const { clearFilter, setFilter } = await import('../src/tracklist/filter.ts');
  globalThis.document = {
    createElement: (tag) => createFakeElement(tag),
    querySelectorAll: () => [],
  };
  t.after(() => {
    clearFilter();
    delete trackDb.recycled1;
    config.resetConfig({ keepBridge: false });
    resetColumnState();
    delete globalThis.document;
  });

  config.CONFIG.playlist = true;
  trackDb.recycled1 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 124 }; // 8A

  const row = createFakeElement('div');
  row.setAttribute('data-uri', 'spotify:track:recycled1');
  row.closest = () => null;
  row.querySelectorAll = () => [];

  setFilter('2A'); // 8A does not mix with 2A, so the row dims.
  addInfoToTrack(row, false);
  assert.equal(row.dataset.crateUri, 'spotify:track:recycled1');
  assert.equal(row.classList.contains('crate-dimmed'), true);

  for (const uri of ['spotify:episode:ep1', 'spotify:local:artist:album:title:200']) {
    row.dataset.crateUri = 'spotify:track:recycled1';
    row.dataset.crateVer = 'stale';
    row.dataset.crateQueued = 'recycled1';
    row.classList.add('crate-dimmed');
    row.setAttribute('data-uri', uri);

    addInfoToTrack(row, false);
    assert.ok(row.dataset.crateSkip, 'the row is marked as not a track');
    assert.equal('crateUri' in row.dataset, false, `${uri} must not stay tagged as a track`);
    assert.equal('crateVer' in row.dataset, false);
    assert.equal('crateQueued' in row.dataset, false);
    assert.equal(row.classList.contains('crate-dimmed'), false);
    assert.equal(row.querySelector('.crate-info'), null);
  }
});

test('a real disagreement about the key marks the badge with a ?, in words as well, in every badge style', (t) => {
  globalThis.document = {
    createElement: (tag) => createFakeElement(tag),
    querySelectorAll: () => [],
  };
  t.after(() => {
    config.resetConfig({ keepBridge: false });
    delete globalThis.document;
  });

  // A major (11B) at a decimal tempo; `alt` is what the other analysis said.
  const base = { v: 5, source: 'audio-attributes-v2', keySource: 'attributes', key: 9, mode: 1 };
  const row = (alt = {}) => renderCell({ ...base, tempo: 127.6, ...alt }, true);
  const chipOf = (cell) => cell.querySelector('.crate-chip');
  const markOf = (cell) => cell.querySelector('.crate-chip__mark');

  const DISAGREES = { altKey: 1, altMode: 1 }; // D♭ major, 3B
  const quiet = {
    same: { altKey: 9, altMode: 1 },
    relative: { altKey: 6, altMode: 0 },
    fifth: { altKey: 4, altMode: 1 },
    single: {},
    invalid: { altKey: -1, altMode: -1 },
  };

  for (const style of ['filled', 'tinted', 'dot']) {
    config.CONFIG.chipStyle = style;

    const uncertain = row(DISAGREES);
    const chip = chipOf(uncertain);
    assert.ok(chip.className.includes(`crate-chip--${style}`));
    assert.equal(chip.textContent, 'A (11B)?', style);
    assert.equal(markOf(uncertain).textContent, '?');
    assert.equal(markOf(uncertain).getAttribute('aria-hidden'), 'true');
    assert.equal(chip.getAttribute('aria-label'), 'A (11B), key uncertain');
    // The mark is one character in the badge; the tempo beside it is still a whole number.
    assert.equal(uncertain.querySelector('.crate-bpm').textContent, '128 BPM');

    for (const [name, alt] of Object.entries(quiet)) {
      const cell = row(alt);
      assert.equal(markOf(cell), null, `${style}: ${name} is not marked`);
      assert.equal(chipOf(cell).textContent, 'A (11B)');
      assert.equal(chipOf(cell).getAttribute('aria-label'), 'A (11B)');
    }
  }

  // The mark follows whichever notation the badge shows.
  config.CONFIG.chipStyle = 'filled';
  config.CONFIG.key = false;
  assert.equal(chipOf(row(DISAGREES)).textContent, '11B?');
  config.CONFIG.key = true;
  config.CONFIG.camelot = false;
  assert.equal(chipOf(row(DISAGREES)).textContent, 'A?');
  config.CONFIG.camelot = true;

  // Switched off, the badge is exactly the ordinary one.
  config.CONFIG.keyConfidence = false;
  const off = row(DISAGREES);
  assert.equal(markOf(off), null);
  assert.equal(chipOf(off).textContent, 'A (11B)');
  assert.equal(chipOf(off).getAttribute('aria-label'), 'A (11B)');

  // A track with no key has nothing to be uncertain about.
  config.CONFIG.keyConfidence = true;
  const keyless = renderCell({ key: -1, mode: -1, tempo: 120, ...DISAGREES }, true);
  assert.equal(markOf(keyless), null);
  assert.equal(chipOf(keyless).textContent, 'XX');
});

test('the render signature changes with the second reading and with the setting, so the mark is redrawn', (t) => {
  globalThis.document = {
    createElement: (tag) => createFakeElement(tag),
    querySelectorAll: () => [],
  };
  t.after(() => {
    delete trackDb.sigalt1;
    config.resetConfig({ keepBridge: false });
    resetColumnState();
    delete globalThis.document;
  });

  const info = { v: 5, source: 'audio-attributes-v2', key: 9, mode: 1, tempo: 128 };
  const single = buildRenderSig('sig1', info);
  const agrees = buildRenderSig('sig1', { ...info, altKey: 9, altMode: 1 });
  const disagrees = buildRenderSig('sig1', { ...info, altKey: 1, altMode: 1 });
  const otherMode = buildRenderSig('sig1', { ...info, altKey: 1, altMode: 0 });
  assert.equal(new Set([single, agrees, disagrees, otherMode]).size, 4);
  // The second tempo reading is the popover's business and draws nothing in the row.
  assert.equal(buildRenderSig('sig1', { ...info, altTempo: 124.2 }), single);

  // Turning the setting off bumps the config version, like any other setting.
  const disagreeing = { ...info, altKey: 1, altMode: 1 };
  config.CONFIG.keyConfidence = false;
  config.saveConfig();
  assert.notEqual(buildRenderSig('sig1', disagreeing), disagrees);
  config.CONFIG.keyConfidence = true;
  config.saveConfig();

  // End to end: a row drawn from one reading is redrawn when the second arrives and disagrees.
  config.CONFIG.playlist = true;
  trackDb.sigalt1 = { ...info };
  const track = createFakeElement('div');
  track.setAttribute('data-uri', 'spotify:track:sigalt1');
  track.closest = () => null;
  track.querySelectorAll = () => [];

  addInfoToTrack(track, false);
  const before = track.dataset.crateVer;
  trackDb.sigalt1 = { ...info, altKey: 1, altMode: 1 };
  addInfoToTrack(track, false);
  assert.notEqual(track.dataset.crateVer, before);
});

test('keyConfidence is a setting like its neighbours: on by default, a boolean, reset with the rest', () => {
  assert.equal(config.DEFAULTS.keyConfidence, true);
  config.loadConfig();
  assert.equal(config.CONFIG.keyConfidence, true);
  config.CONFIG.keyConfidence = false;
  config.resetConfig({ keepBridge: false });
  assert.equal(config.CONFIG.keyConfidence, true);
});

test('GridCoordinator.syncRowGrid stamps newly mounted rows synchronously from cached group template', async (t) => {
  const { GridCoordinator } = await import('../src/tracklist/grid.ts');
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevGetComputedStyle = globalThis.getComputedStyle;

  function makeStyle(initial: Record<string, string> = {}) {
    const map = new Map(Object.entries(initial));
    return {
      width: initial.width || '',
      minWidth: initial.minWidth || '',
      cssText: '',
      getPropertyValue: (k: string) => map.get(k) || '',
      setProperty: (k: string, v: string) => map.set(k, v),
      removeProperty: (k: string) => map.delete(k),
    };
  }

  function makeEl(
    tag: string,
    { classes = [] as string[], attrs = {} as Record<string, string>, style = {} } = {},
  ) {
    const cls = new Set(classes);
    const attrMap = new Map(Object.entries(attrs));
    const elNode: any = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      parentElement: null,
      children: [] as any[],
      dataset: (attrs['data-testid'] ? { testid: attrs['data-testid'] } : {}) as Record<
        string,
        string
      >,
      style: makeStyle(style),
      clientWidth: 900,
      textContent: '',
      classList: {
        add: (...c: string[]) => c.forEach((x) => cls.add(x)),
        remove: (...c: string[]) => c.forEach((x) => cls.delete(x)),
        contains: (c: string) => cls.has(c),
      },
      get className() {
        return [...cls].join(' ');
      },
      get childElementCount() {
        return elNode.children.length;
      },
      get lastElementChild() {
        return elNode.children[elNode.children.length - 1] ?? null;
      },
      setAttribute(k: string, v: string) {
        attrMap.set(k, String(v));
        if (k === 'data-testid') elNode.dataset.testid = String(v);
      },
      getAttribute: (k: string) => attrMap.get(k) ?? null,
      hasAttribute: (k: string) => attrMap.has(k),
      removeAttribute: (k: string) => attrMap.delete(k),
      getBoundingClientRect: () => ({ width: 80, height: 56 }),
      appendChild(child: any) {
        child.parentElement = elNode;
        elNode.children.push(child);
        return child;
      },
      matches(sel: string) {
        return sel.split(',').some((raw) => {
          const s = raw.trim();
          if (s === 'main') return elNode.tagName === 'MAIN';
          if (s === '[data-testid="playlist-tracklist"]')
            return attrMap.get('data-testid') === 'playlist-tracklist';
          if (s === '[data-testid="tracklist-row"]')
            return attrMap.get('data-testid') === 'tracklist-row';
          if (s === '.crateCell') return cls.has('crateCell');
          if (s === '.crateHeaderCol') return cls.has('crateHeaderCol');
          if (s === '.crateSeparateCol') return cls.has('crateSeparateCol');
          if (s === '[role="gridcell"]:not(.crateSeparateCol)') {
            return attrMap.get('role') === 'gridcell' && !cls.has('crateSeparateCol');
          }
          if (s === '[data-diaton-layout]') return attrMap.has('data-diaton-layout');
          return false;
        });
      },
      closest(sel: string) {
        let cur: any = elNode;
        while (cur) {
          if (cur.matches(sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelectorAll(sel: string) {
        const out: any[] = [];
        for (const c of elNode.children) {
          if (c.matches(sel)) out.push(c);
          out.push(...c.querySelectorAll(sel));
        }
        return out;
      },
      querySelector(sel: string) {
        return elNode.querySelectorAll(sel)[0] ?? null;
      },
    };
    return elNode;
  }

  const main = makeEl('main');
  const tracklist = makeEl('div', {
    attrs: { 'data-testid': 'playlist-tracklist' },
    style: { '--grid-template-columns': '[index] 16px [first] 4fr [last] 120px' },
  });
  main.appendChild(tracklist);

  const makeRow = () => {
    const row = makeEl('div', {
      attrs: { 'data-testid': 'tracklist-row' },
      style: { 'grid-template-columns': '[index] 16px [first] 4fr [last] 120px' },
    });
    row.appendChild(makeEl('div', { attrs: { role: 'gridcell' } }));
    row.appendChild(makeEl('div', { attrs: { role: 'gridcell' } }));
    row.appendChild(
      makeEl('div', { classes: ['crateCell', 'crateSeparateCol'], style: { width: '96px' } }),
    );
    row.appendChild(makeEl('div', { attrs: { role: 'gridcell' } }));
    return row;
  };

  const row1 = makeRow();
  tracklist.appendChild(row1);

  globalThis.window = {} as any;
  globalThis.document = {
    head: makeEl('head'),
    body: main,
    styleSheets: [],
    getElementById: () => ({ textContent: '' }),
    createElement: (tag: string) => makeEl(tag),
    querySelector: (sel: string) => (sel === 'main' ? main : null),
  } as any;
  globalThis.getComputedStyle = () =>
    ({
      display: 'grid',
      gridTemplateColumns: '16px 600px 96px 120px',
      getPropertyValue: () => '',
    }) as any;

  t.after(() => {
    GridCoordinator.cleanup();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.getComputedStyle = prevGetComputedStyle;
  });

  GridCoordinator.fitGridsNow();
  const template1 = row1.style.getPropertyValue('grid-template-columns');
  assert.ok(template1.includes('96px'), 'first row should receive 96px Diaton column');

  // Newly virtualized row mounts and syncRowGrid stamps it synchronously with zero relayout of row1.
  const row2 = makeRow();
  tracklist.appendChild(row2);
  GridCoordinator.syncRowGrid(row2, false);
  assert.equal(row2.style.getPropertyValue('grid-template-columns'), template1);
  assert.equal(row2.getAttribute('data-diaton-layout'), row1.getAttribute('data-diaton-layout'));
});

test('addInfoToTrack mounts .crateCell before .main-trackList-rowSectionEnd without wiping style.cssText on repeat renders', async (t) => {
  const prevDoc = globalThis.document;
  t.after(() => {
    delete trackDb.mixrow1;
    config.resetConfig({ keepBridge: false });
    resetColumnState();
    globalThis.document = prevDoc;
  });

  function makeDomNode(tag: string, cls = '') {
    const classes = new Set(cls ? cls.split(/\s+/).filter(Boolean) : []);
    const attrs = new Map<string, string>();
    const styles = new Map<string, string>();
    let cssTextWrites = 0;
    let cssTextVal = '';
    const node: any = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      parentElement: null,
      children: [] as any[],
      dataset: {} as Record<string, string>,
      classList: {
        add: (...c: string[]) => c.forEach((x) => classes.add(x)),
        remove: (...c: string[]) => c.forEach((x) => classes.delete(x)),
        contains: (c: string) => classes.has(c),
        toggle: (c: string, force?: boolean) => (force ? classes.add(c) : classes.delete(c)),
      },
      get className() {
        return [...classes].join(' ');
      },
      set className(v: string) {
        classes.clear();
        String(v || '')
          .split(/\s+/)
          .filter(Boolean)
          .forEach((c) => classes.add(c));
      },
      style: {
        width: '',
        minWidth: '',
        get cssText() {
          return cssTextVal;
        },
        set cssText(v: string) {
          cssTextWrites += 1;
          cssTextVal = v;
        },
        setProperty: (k: string, v: string) => styles.set(k, v),
        getPropertyValue: (k: string) => styles.get(k) ?? '',
        removeProperty: (k: string) => styles.delete(k),
      },
      getCssTextWrites: () => cssTextWrites,
      get childElementCount() {
        return node.children.length;
      },
      get lastElementChild() {
        return node.children[node.children.length - 1] ?? null;
      },
      get nextElementSibling() {
        const siblings = node.parentElement?.children ?? [];
        return siblings[siblings.indexOf(node) + 1] ?? null;
      },
      get firstElementChild() {
        return node.children[0] ?? null;
      },
      setAttribute: (k: string, v: string) => attrs.set(k, String(v)),
      getAttribute: (k: string) => attrs.get(k) ?? null,
      removeAttribute: (k: string) => attrs.delete(k),
      appendChild(child: any) {
        child.parentElement = node;
        node.children.push(child);
        return child;
      },
      insertBefore(newNode: any, refNode: any) {
        if (newNode.parentElement) {
          newNode.parentElement.children = newNode.parentElement.children.filter(
            (c: any) => c !== newNode,
          );
        }
        newNode.parentElement = node;
        const idx = node.children.indexOf(refNode);
        if (idx === -1) node.children.push(newNode);
        else node.children.splice(idx, 0, newNode);
        return newNode;
      },
      matches(sel: string) {
        return sel.split(',').some((raw) => {
          const s = raw.trim();
          if (s === 'main') return node.tagName === 'MAIN';
          if (s === '.main-trackList-rowSectionEnd')
            return classes.has('main-trackList-rowSectionEnd');
          if (s === '.crateCell') return classes.has('crateCell');
          return false;
        });
      },
      closest(sel: string) {
        let cur: any = node;
        while (cur) {
          if (cur.matches(sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelectorAll(sel: string) {
        const out: any[] = [];
        for (const c of node.children) {
          if (c.matches(sel)) out.push(c);
          out.push(...c.querySelectorAll(sel));
        }
        return out;
      },
      querySelector(sel: string) {
        return node.querySelectorAll(sel)[0] ?? null;
      },
    };
    return node;
  }

  const main = makeDomNode('main');
  const rowGrid = makeDomNode('div', 'main-trackList-trackListRowGrid');
  rowGrid.setAttribute('data-uri', 'spotify:track:mixrow1');
  const firstCell = makeDomNode('div');
  const endCell = makeDomNode('div', 'main-trackList-rowSectionEnd');
  const trailingMixBar = makeDomNode('div', 'main-trackList-rowFullWidthCell');
  rowGrid.appendChild(firstCell);
  rowGrid.appendChild(endCell);
  rowGrid.appendChild(trailingMixBar);
  main.appendChild(rowGrid);

  globalThis.document = {
    createElement: (tag: string) => makeDomNode(tag),
    querySelector: (sel: string) => (sel === 'main' ? main : null),
    querySelectorAll: () => [],
  } as any;

  config.CONFIG.playlist = true;
  config.CONFIG.separateColumn = true;
  config.CONFIG.columnWidth = 170;
  trackDb.mixrow1 = { v: 6, source: 'audio-attributes-v2', key: 2, mode: 0, tempo: 128 };

  addInfoToTrack(rowGrid, false, { syncGrid: false });
  const cell = rowGrid.querySelector('.crateCell');
  assert.ok(cell);
  assert.equal(
    cell.nextElementSibling,
    endCell,
    'must insert directly before rowSectionEnd, not after it',
  );
  const writesAfterMount = cell.getCssTextWrites();

  // Repeat call on the already-mounted row must not wipe style.cssText.
  addInfoToTrack(rowGrid, false, { syncGrid: false });
  assert.equal(cell.getCssTextWrites(), writesAfterMount);
});

test('GridCoordinator caches header and row templates independently so differing grids stay aligned', async (t) => {
  const { GridCoordinator } = await import('../src/tracklist/grid.ts');
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevGetComputedStyle = globalThis.getComputedStyle;

  function makeStyle(initial: Record<string, string> = {}) {
    const map = new Map(Object.entries(initial));
    return {
      width: initial.width || '',
      minWidth: initial.minWidth || '',
      cssText: '',
      getPropertyValue: (k: string) => map.get(k) || '',
      setProperty: (k: string, v: string) => map.set(k, v),
      removeProperty: (k: string) => map.delete(k),
    };
  }

  function makeEl(
    tag: string,
    { classes = [] as string[], attrs = {} as Record<string, string>, style = {} } = {},
  ) {
    const cls = new Set(classes);
    const attrMap = new Map(Object.entries(attrs));
    const elNode: any = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      parentElement: null,
      children: [] as any[],
      dataset: (attrs['data-testid'] ? { testid: attrs['data-testid'] } : {}) as Record<
        string,
        string
      >,
      style: makeStyle(style),
      clientWidth: 960,
      textContent: '',
      classList: {
        add: (...c: string[]) => c.forEach((x) => cls.add(x)),
        remove: (...c: string[]) => c.forEach((x) => cls.delete(x)),
        contains: (c: string) => cls.has(c),
      },
      get className() {
        return [...cls].join(' ');
      },
      get childElementCount() {
        return elNode.children.length;
      },
      get lastElementChild() {
        return elNode.children[elNode.children.length - 1] ?? null;
      },
      setAttribute(k: string, v: string) {
        attrMap.set(k, String(v));
        if (k === 'data-testid') elNode.dataset.testid = String(v);
      },
      getAttribute: (k: string) => attrMap.get(k) ?? null,
      hasAttribute: (k: string) => attrMap.has(k),
      removeAttribute: (k: string) => attrMap.delete(k),
      getBoundingClientRect: () => ({ width: 96, height: 56 }),
      appendChild(child: any) {
        child.parentElement = elNode;
        elNode.children.push(child);
        return child;
      },
      matches(sel: string) {
        return sel.split(',').some((raw) => {
          const s = raw.trim();
          if (s === 'main') return elNode.tagName === 'MAIN';
          if (s === '[data-testid="playlist-tracklist"]')
            return attrMap.get('data-testid') === 'playlist-tracklist';
          if (s === '.main-trackList-trackListHeaderRow')
            return cls.has('main-trackList-trackListHeaderRow');
          if (s === '[data-testid="tracklist-row"]')
            return attrMap.get('data-testid') === 'tracklist-row';
          if (s === '.crateCell') return cls.has('crateCell');
          if (s === '.crateHeaderCol') return cls.has('crateHeaderCol');
          if (s === '.crateSeparateCol') return cls.has('crateSeparateCol');
          if (s === '[role="columnheader"]') return attrMap.get('role') === 'columnheader';
          if (s === '[role="columnheader"]:not(.crateSeparateCol)')
            return attrMap.get('role') === 'columnheader' && !cls.has('crateSeparateCol');
          if (s === '[role="gridcell"]:not(.crateSeparateCol)')
            return attrMap.get('role') === 'gridcell' && !cls.has('crateSeparateCol');
          if (s === '[data-diaton-layout]') return attrMap.has('data-diaton-layout');
          return false;
        });
      },
      closest(sel: string) {
        let cur: any = elNode;
        while (cur) {
          if (cur.matches(sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelectorAll(sel: string) {
        const out: any[] = [];
        for (const c of elNode.children) {
          if (c.matches(sel)) out.push(c);
          out.push(...c.querySelectorAll(sel));
        }
        return out;
      },
      querySelector(sel: string) {
        return elNode.querySelectorAll(sel)[0] ?? null;
      },
    };
    return elNode;
  }

  const main = makeEl('main');
  const tracklist = makeEl('div', { attrs: { 'data-testid': 'playlist-tracklist' } });
  main.appendChild(tracklist);

  const header = makeEl('div', {
    classes: ['main-trackList-trackListHeaderRow'],
    style: { 'grid-template-columns': '[index] 16px [first] 6fr [last] 110px' },
  });
  header.appendChild(makeEl('div', { attrs: { role: 'columnheader' } }));
  header.appendChild(
    makeEl('div', {
      classes: ['crateHeaderCol', 'crateSeparateCol'],
      attrs: { role: 'columnheader' },
      style: { width: '160px' },
    }),
  );
  header.appendChild(makeEl('div', { attrs: { role: 'columnheader' } }));

  const makeRow = () => {
    const row = makeEl('div', {
      attrs: { 'data-testid': 'tracklist-row' },
      style: { 'grid-template-columns': '[index] 16px [first] 4fr [var1] 2fr [last] 120px' },
    });
    row.appendChild(makeEl('div', { attrs: { role: 'gridcell' } }));
    row.appendChild(
      makeEl('div', { classes: ['crateCell', 'crateSeparateCol'], style: { width: '160px' } }),
    );
    row.appendChild(makeEl('div', { attrs: { role: 'gridcell' } }));
    return row;
  };

  const row1 = makeRow();
  tracklist.appendChild(header);
  tracklist.appendChild(row1);

  globalThis.window = {} as any;
  globalThis.document = {
    head: makeEl('head'),
    body: main,
    styleSheets: [],
    getElementById: () => ({ textContent: '' }),
    createElement: (tag: string) => makeEl(tag),
    querySelector: (sel: string) => (sel === 'main' ? main : null),
  } as any;
  globalThis.getComputedStyle = () =>
    ({
      display: 'grid',
      gridTemplateColumns: '16px 400px 160px 120px',
      getPropertyValue: () => '',
    }) as any;

  t.after(() => {
    GridCoordinator.cleanup();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.getComputedStyle = prevGetComputedStyle;
  });

  GridCoordinator.fitGridsNow();
  const headerTpl = header.style.getPropertyValue('grid-template-columns');
  const rowTpl = row1.style.getPropertyValue('grid-template-columns');
  assert.notEqual(headerTpl, rowTpl, 'header and row templates should remain distinct');

  const row2 = makeRow();
  tracklist.appendChild(row2);
  GridCoordinator.syncRowGrid(row2, false);
  assert.equal(
    row2.style.getPropertyValue('grid-template-columns'),
    rowTpl,
    'newly mounted row must receive the row template, not the header template',
  );
});
