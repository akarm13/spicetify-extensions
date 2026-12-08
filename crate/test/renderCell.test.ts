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
