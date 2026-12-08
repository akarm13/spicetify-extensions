import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * Just enough DOM to open the key popover on a chip and read what it says: a tree with text, and
 * document listeners. The keyboard handling has its own test; this one is about the words.
 */
class FakeNode {}
class FakeElement extends FakeNode {
  constructor(tagName) {
    super();
    this.tagName = String(tagName).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.dataset = {};
    this.attrs = new Map();
    this.classes = new Set();
    this.hidden = false;
    this.tabIndex = -1;
    this._text = '';
    this.style = { setProperty() {} };
    this.classList = {
      add: (...c) => c.forEach((x) => this.classes.add(x)),
      remove: (...c) => c.forEach((x) => this.classes.delete(x)),
      contains: (c) => this.classes.has(c),
    };
  }
  set className(value) {
    this.classes = new Set(
      String(value || '')
        .split(/\s+/)
        .filter(Boolean),
    );
  }
  get className() {
    return [...this.classes].join(' ');
  }
  set textContent(value) {
    this._text = String(value ?? '');
    this.children = [];
  }
  get textContent() {
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set innerHTML(_value) {}
  get isConnected() {
    return documentStub.body.contains(this);
  }
  setAttribute(k, v) {
    this.attrs.set(k, String(v));
  }
  getAttribute(k) {
    return this.attrs.get(k) ?? null;
  }
  removeAttribute(k) {
    this.attrs.delete(k);
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes) {
    nodes.forEach((node) => this.appendChild(node));
  }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode = null;
  }
  addEventListener() {}
  contains(other) {
    for (let node = other; node; node = node.parentNode) if (node === this) return true;
    return false;
  }
  closest() {
    for (let node = this; node; node = node.parentNode) if (node.dataset?.camelot) return node;
    return null;
  }
  querySelectorAll() {
    return [];
  }
  /** Every descendant carrying `cls`, in document order. */
  byClass(cls) {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.classes.has(cls)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
  getBoundingClientRect() {
    return { top: 100, bottom: 120, left: 100, right: 140, width: 40, height: 20 };
  }
}

const documentStub = {
  body: new FakeElement('body'),
  activeElement: null,
  listeners: [],
  createElement: (tag) => new FakeElement(tag),
  createElementNS: (_ns, tag) => new FakeElement(tag),
  addEventListener(type, fn) {
    this.listeners.push({ type, fn });
  },
  fire(type, init) {
    for (const listener of this.listeners) {
      if (listener.type === type) listener.fn({ type, preventDefault() {}, ...init });
    }
  },
};

globalThis.Node = FakeNode;
globalThis.Element = FakeElement;
globalThis.document = documentStub;
globalThis.window = { innerWidth: 1200, innerHeight: 800, addEventListener() {} };
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
globalThis.indexedDB = undefined; // Memory-only: the write-back is still served from memory.
globalThis.Spicetify = {
  LocalStorage: { get: () => null, set() {}, remove() {} },
  Platform: {
    AuthorizationAPI: { getState: () => ({ token: { accessToken: 'test-token' } }) },
    version: '1.2.50',
    PlatformData: { app_platform: 'WebPlayer' },
  },
};

const { CONFIG } = await import('../src/config.ts');
const { CACHE_SCHEMA_VERSION, trackDb } = await import('../src/data/trackCache.ts');
const { resetMetadataState } = await import('../src/spotify/metadata.ts');
const {
  toUint8Array,
  writeDoubleField,
  writeInt32Field,
  writeMessageField,
  writeStringField,
  writeUint32Field,
} = await import('../src/spotify/wire.ts');
const { createChip } = await import('../src/ui/chip.ts');
const { disposeKeyPopover, initKeyPopover } = await import('../src/ui/popover.ts');

/** An AUDIO_ATTRIBUTES_V2 reply carrying one track's tempo and key. */
function mixingDataReply(id, { bpm, keyName, mode }) {
  const out = [];
  writeMessageField(
    2,
    (arr) => {
      writeUint32Field(2, 222, arr);
      writeMessageField(
        3,
        (entry) => {
          writeStringField(2, `spotify:track:${id}`, entry);
          writeMessageField(
            3,
            (anyMsg) => {
              writeStringField(
                1,
                'type.googleapis.com/spotify.audioattributes.v2.AudioAttributes',
                anyMsg,
              );
              writeMessageField(
                2,
                (attrs) => {
                  writeDoubleField(1, bpm, attrs);
                  writeMessageField(
                    2,
                    (k) => {
                      writeStringField(1, keyName, k);
                      writeInt32Field(2, mode, k);
                    },
                    attrs,
                  );
                },
                anyMsg,
              );
            },
            entry,
          );
        },
        arr,
      );
    },
    out,
  );
  return toUint8Array(out);
}

const popover = () => documentStub.body.children.find((n) => n.id === 'crate-popover');
const noteOf = () => popover().byClass('crate-popover__note')[0];
const noteLines = () =>
  noteOf()
    .byClass('crate-popover__note-lines')[0]
    ?.children.map((line) => line.textContent);
const subtitle = () => popover().byClass('crate-popover__sub')[0]?.textContent;

/** A row's chip for `record`, hovered. */
function hover(id, record) {
  if (record) trackDb[id] = record;
  const chip = createChip('11B', 'A (11B)', {
    interactive: true,
    camelot: '11B',
    tempo: record?.tempo ?? 128,
    source: record?.source || 'audio-features',
    uri: id ? `spotify:track:${id}` : '',
  });
  documentStub.body.appendChild(chip);
  documentStub.fire('mouseover', { target: chip });
  return chip;
}

function setup(t) {
  CONFIG.keyPopover = true;
  CONFIG.key = true;
  CONFIG.camelot = true;
  resetMetadataState();
  let requests = 0;
  const state = {
    get requests() {
      return requests;
    },
    reply: null,
  };
  globalThis.fetch = async () => {
    requests += 1;
    if (!state.reply) return { ok: false, status: 503, headers: new Headers() };
    const buf = state.reply;
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    };
  };
  initKeyPopover();
  t.after(() => {
    disposeKeyPopover();
    documentStub.body.children = [];
    for (const id of Object.keys(trackDb)) delete trackDb[id];
    delete globalThis.fetch;
  });
  return state;
}

// A major (11B). Both sources answered, so nothing is owed.
const RECORD = {
  v: CACHE_SCHEMA_VERSION,
  source: 'audio-attributes-v2',
  fetchedAt: Date.now(),
  key: 9,
  mode: 1,
  tempo: 128,
  keySource: 'attributes',
  tempoSource: 'attributes',
};

test('the note names what the other analysis says, and a stored second reading costs no request', (t) => {
  const net = setup(t);

  hover('same1', { ...RECORD, altKey: 9, altMode: 1, altTempo: 128 });
  assert.deepEqual(noteLines(), ["Spotify's two analyses agree on this key · still an estimate"]);
  assert.equal(noteOf().classes.has('crate-popover__note--uncertain'), false);

  hover('rel1', { ...RECORD, altKey: 6, altMode: 0 });
  assert.deepEqual(noteLines(), [
    "Spotify's other analysis says F♯m (11A): the relative minor, same notes",
  ]);

  hover('fifth1', { ...RECORD, altKey: 4, altMode: 1 });
  assert.deepEqual(noteLines(), [
    "Spotify's other analysis says E (12B), a fifth away: a common mix-up, trust your ears",
  ]);
  assert.equal(noteOf().classes.has('crate-popover__note--uncertain'), false);

  hover('other1', { ...RECORD, altKey: 1, altMode: 1, altTempo: 124.2 });
  assert.deepEqual(noteLines(), [
    "Spotify's other analysis says D♭ (3B): treat this key as uncertain",
    'The other analysis reads the tempo as 124.2 BPM',
  ]);
  assert.equal(noteOf().classes.has('crate-popover__note--uncertain'), true);

  // The other key is written the way the rows write keys.
  CONFIG.key = false;
  hover('other2', { ...RECORD, altKey: 1, altMode: 1 });
  assert.deepEqual(noteLines(), ["Spotify's other analysis says 3B: treat this key as uncertain"]);
  CONFIG.key = true;

  // One reading, and both sources had their say: that is the answer, so nothing is asked.
  hover('single1', { ...RECORD });
  assert.deepEqual(noteLines(), [
    "Only Spotify's mixing data has a key for this track · still an estimate",
  ]);
  hover('single2', { ...RECORD, source: 'audio-features', keySource: 'features' });
  assert.deepEqual(noteLines(), [
    "Only Spotify's older analysis has a key for this track · still an estimate",
  ]);

  assert.equal(net.requests, 0);
});

test('a chip with no record behind it keeps the general line about its source', (t) => {
  const net = setup(t);

  hover('', null);
  assert.equal(noteOf().textContent, "Spotify's older estimate · about 1 in 6 keys is wrong");
  hover('nocache1', null);
  assert.equal(noteOf().textContent, "Spotify's older estimate · about 1 in 6 keys is wrong");
  assert.equal(net.requests, 0);
});

test('the popover shows one decimal for a decimal tempo and whole numbers as before', (t) => {
  setup(t);

  hover('bpm1', { ...RECORD, tempo: 127.6 });
  assert.equal(subtitle(), '127.6 BPM · 63.8 half-time');
  hover('bpm2', { ...RECORD, tempo: 128 });
  assert.equal(subtitle(), '128 BPM · 64 half-time');
  hover('bpm3', { ...RECORD, tempo: 143 });
  assert.equal(subtitle(), '143 BPM · 72 half-time');
  hover('bpm4', { ...RECORD, tempo: 87.4 });
  assert.equal(subtitle(), '87.4 BPM · 174.8 double-time');
  hover('bpm5', { ...RECORD, tempo: 100.5 });
  assert.equal(subtitle(), '100.5 BPM');
});

test('a single reading whose mixing data was never reached is asked for once, then the note is rewritten', async (t) => {
  const net = setup(t);
  t.mock.method(console, 'warn', () => {});

  // Resolved while the mixing data was unreachable: audio-features said G major (9B).
  const partial = {
    ...RECORD,
    source: 'audio-features',
    key: 7,
    mode: 1,
    tempo: 124.2,
    keySource: 'features',
    tempoSource: 'features',
    partial: true,
  };
  net.reply = mixingDataReply('lazy1', { bpm: 127.56, keyName: 'F#', mode: 1 });

  hover('lazy1', partial);
  assert.deepEqual(noteLines(), [
    "Only Spotify's older analysis has a key for this track · still an estimate",
  ]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(net.requests, 1);

  // The mixing data's F♯ major (2B) now leads, and the note is about the reading it replaced.
  assert.equal(trackDb.lazy1.key, 6);
  assert.deepEqual(noteLines(), [
    "Spotify's other analysis says G (9B): treat this key as uncertain",
    'The other analysis reads the tempo as 124.2 BPM',
  ]);
  assert.equal(noteOf().classes.has('crate-popover__note--uncertain'), true);

  // Hovering again finds both readings in the record and sends nothing.
  hover('lazy1', null);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(net.requests, 1);

  // A record from the previous schema is asked about too; one that learns nothing keeps its note.
  net.reply = new Uint8Array(0);
  hover('lazy2', { ...partial, v: CACHE_SCHEMA_VERSION - 1, partial: undefined });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(net.requests, 2);
  assert.deepEqual(noteLines(), [
    "Only Spotify's older analysis has a key for this track · still an estimate",
  ]);
});
