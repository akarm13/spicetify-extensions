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
    get textContent() {
      if (this.children.length === 0) return this._text;
      return this.children.map((c) => c.textContent).join('');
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
  assert.equal(chip.dataset.crateTempo, '126');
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
