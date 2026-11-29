import test from 'node:test';
import assert from 'node:assert/strict';

const { CONFIG, DEFAULTS } = await import('../src/config.ts');
const { trackDb } = await import('../src/data/trackCache.ts');
const { ensureWritable, getFolderPermission, hasFileInFolder, writeIntoFolder } =
  await import('../src/download/folder.ts');
const { buildTrackMetadata, chooseCandidate, deliver, describeAudio, downloadTracks } =
  await import('../src/download/menu.ts');
const { closeDrawer, isDrawerOpen, openDrawer } = await import('../src/setbuilder/drawer.ts');
const { createBuilderSession, formatPitchDelta, openSetBuilder, registerSetBuilderMenu } =
  await import('../src/setbuilder/builder.ts');
const {
  createPlannerSession,
  openSetPlanner,
  previewTrack,
  queueTracks,
  resolvePlannerTracks,
  saveAsNewPlaylist,
} = await import('../src/setbuilder/setlist.ts');
const { clearContextCache } = await import('../src/spotify/contextTracks.ts');

/** Minimal zero-dep DOM shim for exercising drawer, modal, builder, and setlist code in Node. */
function createDomShim() {
  class MockClassList {
    constructor(node) {
      this._node = node;
      this._set = new Set();
    }
    _syncFromString(str) {
      this._set = new Set(
        String(str || '')
          .split(/\s+/)
          .filter(Boolean),
      );
    }
    _syncToNode() {
      this._node._className = Array.from(this._set).join(' ');
    }
    add(...tokens) {
      for (const token of tokens) if (token) this._set.add(token);
      this._syncToNode();
    }
    remove(...tokens) {
      for (const token of tokens) this._set.delete(token);
      this._syncToNode();
    }
    contains(token) {
      return this._set.has(token);
    }
  }

  class MockNode {
    constructor(tagName) {
      this.tagName = String(tagName || 'DIV').toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.attributes = new Map();
      this.dataset = {};
      this.listeners = new Map();
      this.style = {
        _props: new Map(),
        setProperty(k, v) {
          this._props.set(k, v);
        },
        getPropertyValue(k) {
          return this._props.get(k) || '';
        },
      };
      this._className = '';
      this.classList = new MockClassList(this);
      this._textContent = '';
      this.hidden = false;
      this.disabled = false;
      this.tabIndex = 0;
      this.isConnected = false;
    }

    get className() {
      return this._className;
    }
    set className(val) {
      this._className = String(val || '');
      this.classList._syncFromString(this._className);
    }

    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map((c) => c.textContent).join('');
    }
    set textContent(val) {
      this._textContent = val == null ? '' : String(val);
      for (const child of this.children) {
        child.parentNode = null;
        child._setConnected(false);
      }
      this.children = [];
    }

    _setConnected(flag) {
      this.isConnected = flag;
      for (const child of this.children) child._setConnected(flag);
    }

    appendChild(child) {
      if (child.parentNode) child.remove();
      child.parentNode = this;
      this.children.push(child);
      child._setConnected(this.isConnected);
      return child;
    }

    append(...nodes) {
      for (const node of nodes) {
        if (node != null) this.appendChild(node);
      }
    }

    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
      this._setConnected(false);
    }

    setAttribute(name, value) {
      this.attributes.set(name, String(value));
    }

    getAttribute(name) {
      return this.attributes.get(name) ?? null;
    }

    addEventListener(type, fn, capture = false) {
      const key = `${type}:${Boolean(capture)}`;
      if (!this.listeners.has(key)) this.listeners.set(key, []);
      this.listeners.get(key).push(fn);
    }

    removeEventListener(type, fn, capture = false) {
      const key = `${type}:${Boolean(capture)}`;
      const list = this.listeners.get(key);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    }

    dispatchEvent(event) {
      let stopped = false;
      let immediateStopped = false;
      const ev = {
        ...event,
        target: event.target ?? this,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopPropagation() {
          stopped = true;
        },
        stopImmediatePropagation() {
          stopped = true;
          immediateStopped = true;
        },
      };

      const runPhase = (capture) => {
        const list = (this.listeners.get(`${ev.type}:${capture}`) ?? []).slice();
        for (const fn of list) {
          fn(ev);
          if (immediateStopped) break;
        }
      };

      runPhase(true);
      if (!stopped) runPhase(false);
      return ev;
    }

    click() {
      return this.dispatchEvent({ type: 'click' });
    }

    focus() {
      // As in a browser, a disabled control cannot take focus.
      if (!this.disabled) doc.activeElement = this;
    }

    contains(other) {
      for (let node = other; node; node = node.parentNode) {
        if (node === this) return true;
      }
      return false;
    }

    findAll(predicate, out = []) {
      if (predicate(this)) out.push(this);
      for (const child of this.children) child.findAll(predicate, out);
      return out;
    }

    querySelectorAll(selector) {
      if (selector.startsWith('.')) {
        const cls = selector.slice(1);
        return this.findAll((n) => n.classList.contains(cls));
      }
      if (selector === '[data-crate-uri]') {
        return this.findAll((n) => Boolean(n.dataset?.crateUri));
      }
      if (selector === '[data-crate-focus]') {
        return this.findAll((n) => Boolean(n.dataset?.crateFocus));
      }
      return this.findAll((n) => n.tagName === selector.toUpperCase());
    }

    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
  }

  const body = new MockNode('body');
  body.isConnected = true;

  const doc = new MockNode('#document');
  doc.body = body;
  doc.activeElement = null;
  doc.createElement = (tag) => new MockNode(tag);
  doc.createTextNode = (text) => {
    const node = new MockNode('#text');
    node._textContent = String(text ?? '');
    return node;
  };
  doc.querySelectorAll = (sel) => body.querySelectorAll(sel);
  doc.querySelector = (sel) => body.querySelector(sel);

  return { document: doc, body, MockNode };
}

function installGlobals(t, overrides = {}) {
  const prev = {
    document: globalThis.document,
    window: globalThis.window,
    Spicetify: globalThis.Spicetify,
    navigator: globalThis.navigator,
    fetch: globalThis.fetch,
    CustomEvent: globalThis.CustomEvent,
    URL: globalThis.URL,
  };
  const prevConfig = { ...CONFIG };

  const shim = createDomShim();
  globalThis.document = shim.document;
  globalThis.window = { open: () => null, ...(overrides.window || {}) };
  globalThis.CustomEvent =
    globalThis.CustomEvent ||
    class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    };

  if (overrides.Spicetify !== undefined) globalThis.Spicetify = overrides.Spicetify;
  if (overrides.navigator !== undefined) {
    Object.defineProperty(globalThis, 'navigator', {
      value: overrides.navigator,
      configurable: true,
      writable: true,
    });
  }

  t.after(() => {
    closeDrawer();
    clearContextCache();
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    globalThis.Spicetify = prev.Spicetify;
    globalThis.fetch = prev.fetch;
    globalThis.CustomEvent = prev.CustomEvent;
    globalThis.URL = prev.URL;
    Object.defineProperty(globalThis, 'navigator', {
      value: prev.navigator,
      configurable: true,
      writable: true,
    });
    for (const key of Object.keys(CONFIG)) delete CONFIG[key];
    Object.assign(CONFIG, DEFAULTS, prevConfig);
  });

  return shim;
}

// --- 1. folder.ts tests -----------------------------------------------------

test('folder.ts: getFolderPermission reports granted, prompt, denied, and stale states', async () => {
  assert.equal(await getFolderPermission(null), 'stale');
  assert.equal(await getFolderPermission({}), 'stale');

  assert.equal(await getFolderPermission({ queryPermission: async () => 'granted' }), 'granted');
  assert.equal(await getFolderPermission({ queryPermission: async () => 'prompt' }), 'prompt');
  assert.equal(await getFolderPermission({ queryPermission: async () => 'denied' }), 'denied');
  assert.equal(await getFolderPermission({ queryPermission: async () => 'unexpected' }), 'stale');
  assert.equal(
    await getFolderPermission({
      queryPermission: async () => {
        throw new Error('revoked handle');
      },
    }),
    'stale',
  );
});

test('folder.ts: hasFileInFolder checks existence without creating files', async () => {
  const calls = [];
  const existingFolder = {
    getFileHandle: async (name, opts) => {
      calls.push({ name, opts });
      if (name === 'Already.flac') return { name };
      const err = new Error('Not found');
      err.name = 'NotFoundError';
      throw err;
    },
  };

  assert.equal(await hasFileInFolder(existingFolder, 'Already.flac'), true);
  assert.equal(await hasFileInFolder(existingFolder, 'Missing.flac'), false);
  assert.equal(await hasFileInFolder(null, 'Already.flac'), false);
  assert.deepEqual(calls, [
    { name: 'Already.flac', opts: { create: false } },
    { name: 'Missing.flac', opts: { create: false } },
  ]);
});

test('folder.ts: ensureWritable respects request flag and writeIntoFolder writes cleanly', async () => {
  let requested = 0;
  const promptHandle = {
    queryPermission: async () => 'prompt',
    requestPermission: async () => {
      requested += 1;
      return 'granted';
    },
  };

  assert.equal(await ensureWritable(promptHandle, { request: false }), false);
  assert.equal(requested, 0);
  assert.equal(await ensureWritable(promptHandle, { request: true }), true);
  assert.equal(requested, 1);

  const written = [];
  let closed = false;
  const dirHandle = {
    getFileHandle: async (name, opts) => {
      assert.equal(opts.create, true);
      return {
        createWritable: async () => ({
          write: async (blob) => written.push({ name, blob }),
          close: async () => {
            closed = true;
          },
        }),
      };
    },
  };

  await writeIntoFolder(dirHandle, 'Track.flac', 'AUDIO_BYTES');
  assert.equal(closed, true);
  assert.deepEqual(written, [{ name: 'Track.flac', blob: 'AUDIO_BYTES' }]);
});

// --- 2. menu.ts tests -------------------------------------------------------

test('menu.ts: deliver follows folder -> skip-existing -> browser -> blob fallback and never touches clipboard', async (t) => {
  let clipboardWrites = 0;
  installGlobals(t, {
    navigator: {
      clipboard: {
        writeText: async () => {
          clipboardWrites += 1;
        },
      },
    },
  });

  const job = {
    id: 'job-1',
    file: '/srv/tiddl/Artist - Track.flac',
    download_url: 'https://bridge.example/files/job-1?e=999&t=sig',
  };

  // Case A: file already exists in chosen folder -> skipped without fetch/write.
  let fetched = 0;
  let wrote = 0;
  const folder = { name: 'DJ Crate' };
  const skippedRes = await deliver(job, {
    folder,
    ensureWritableFn: async () => true,
    hasFileInFolderFn: async () => true,
    fetchFileFn: async () => {
      fetched += 1;
      return { blob: 'data', name: 'Artist - Track.flac' };
    },
    writeIntoFolderFn: async () => {
      wrote += 1;
    },
    notifyFn: () => {},
  });
  assert.equal(skippedRes.method, 'skipped');
  assert.equal(fetched, 0);
  assert.equal(wrote, 0);

  // Case B: file absent in chosen folder -> fetches and writes to folder.
  const folderRes = await deliver(job, {
    folder,
    ensureWritableFn: async () => true,
    hasFileInFolderFn: async () => false,
    fetchFileFn: async () => {
      fetched += 1;
      return { blob: 'flac-blob', name: 'Artist - Track.flac' };
    },
    writeIntoFolderFn: async () => {
      wrote += 1;
    },
    notifyFn: () => {},
  });
  assert.equal(folderRes.method, 'folder');
  assert.equal(fetched, 1);
  assert.equal(wrote, 1);

  // Case C: no folder -> falls back to system browser signed URL.
  const openedUrls = [];
  const browserRes = await deliver(job, {
    folder: null,
    openInBrowser: true,
    openUrlFn: (url) => {
      openedUrls.push(url);
      return {};
    },
    notifyFn: () => {},
  });
  assert.equal(browserRes.method, 'browser');
  assert.deepEqual(openedUrls, [job.download_url]);

  // Case D: browser open blocked -> falls back to blob download.
  const savedBlobs = [];
  const blobRes = await deliver(job, {
    folder: null,
    openInBrowser: true,
    openUrlFn: () => null,
    fetchFileFn: async () => ({ blob: 'blob-bytes', name: 'Artist - Track.flac' }),
    saveBlobFn: (blob, name) => savedBlobs.push({ blob, name }),
    notifyFn: () => {},
  });
  assert.equal(blobRes.method, 'blob');
  assert.deepEqual(savedBlobs, [{ blob: 'blob-bytes', name: 'Artist - Track.flac' }]);
  assert.equal(clipboardWrites, 0, 'deliver must never clobber navigator.clipboard');
});

test('menu.ts: downloadTracks acquires permission upfront, forwards metadata+format, skips existing, warns on drift, and never clobbers clipboard', async (t) => {
  const notifications = [];
  let clipboardWrites = 0;

  installGlobals(t, {
    Spicetify: {
      showNotification: (msg, isError) => notifications.push({ msg, isError }),
      PopupModal: { display: () => {}, hide: () => {} },
    },
    navigator: {
      clipboard: {
        writeText: async () => {
          clipboardWrites += 1;
        },
      },
    },
  });

  CONFIG.endpoint = 'https://bridge.example.ts.net:8446';
  CONFIG.token = 'secret-token';
  CONFIG.downloadFormat = 'aiff';
  CONFIG.saveToDevice = true;

  trackDb.trackAAA = {
    key: 9,
    mode: 0,
    tempo: 126,
    energy: 74,
    isrc: 'USRC17607839',
    duration_ms: 245000,
    release_date: '2024',
  };
  trackDb.trackBBB = {
    key: 0,
    mode: 1,
    tempo: 128,
    energy: 80,
    isrc: 'GBAYE0601498',
    duration_ms: 300000,
    release_date: '2023',
  };

  const events = [];
  const sentBodies = [];
  let jobCounter = 0;

  globalThis.fetch = async (url, init) => {
    events.push(`fetch:${init?.method || 'GET'}:${url}`);
    if (init?.method === 'POST' && url.endsWith('/jobs')) {
      jobCounter += 1;
      const body = JSON.parse(init.body);
      sentBodies.push(body);
      return {
        ok: true,
        status: 202,
        json: async () => ({ id: `job00${jobCounter}`, status: 'queued' }),
      };
    }
    if (url.endsWith('/jobs/job001')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'job001',
          status: 'downloaded',
          format: 'aiff',
          file: '/srv/bridge/Track One.aiff',
          track: { title: 'Track One', artist: 'DJ One' },
          audio: { codec: 'AIFF', bit_depth: 16, sample_rate_hz: 44100 },
          warnings: ['Duration differs by +18.0s — verify Radio Edit vs Extended Mix'],
        }),
      };
    }
    if (url.endsWith('/jobs/job002')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'job002',
          status: 'exists',
          format: 'aiff',
          file: '/srv/bridge/Track Two.aiff',
          track: { title: 'Track Two', artist: 'DJ Two' },
        }),
      };
    }
    if (url.includes('/files/')) {
      return {
        ok: true,
        status: 200,
        blob: async () => 'AIFF_BYTES',
      };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  const mockFolder = {
    name: 'USB Crate',
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
  };

  const writtenFiles = [];
  const progressEvents = [];
  const metaMap = new Map([
    ['spotify:track:trackAAA', { title: 'Track One', artist: 'DJ One', album: 'Club EP' }],
    ['spotify:track:trackBBB', { title: 'Track Two', artist: 'DJ Two', album: 'Peak LP' }],
  ]);

  const result = await downloadTracks(
    ['spotify:track:trackAAA', 'spotify:track:trackAAA', 'spotify:track:trackBBB'],
    {
      trackMetaMap: metaMap,
      onProgress: (p) => progressEvents.push(p),
      loadFolderFn: async () => {
        events.push('loadFolder');
        return mockFolder;
      },
      ensureWritableFn: async (_h, opts) => {
        events.push(`ensureWritable:request=${Boolean(opts?.request)}`);
        return true;
      },
      deliverOpts: {
        ensureWritableFn: async () => true,
        hasFileInFolderFn: async (_folder, name) => name === 'Track Two.aiff',
        writeIntoFolderFn: async (_folder, name) => writtenFiles.push(name),
      },
    },
  );

  // Upfront gesture permission MUST occur BEFORE any network fetch!
  assert.equal(events[0], 'loadFolder');
  assert.equal(events[1], 'ensureWritable:request=true');
  assert.ok(events[2].startsWith('fetch:POST:'));

  // Duplicate URI was deduplicated (2 jobs instead of 3).
  assert.equal(sentBodies.length, 2);
  assert.equal(sentBodies[0].format, 'aiff');
  assert.deepEqual(sentBodies[0].metadata, {
    title: 'Track One',
    artist: 'DJ One',
    album: 'Club EP',
    isrc: 'USRC17607839',
    duration_ms: 245000,
    bpm: 126,
    key: 'Am',
    camelot: '8A',
    energy: 74,
    year: '2024',
  });

  // Track One saved, Track Two skipped because already in folder.
  assert.deepEqual(result, { saved: 1, skipped: 1, failed: 0, cancelled: 0, total: 2 });
  assert.deepEqual(writtenFiles, ['Track One.aiff']);
  assert.ok(progressEvents.length >= 4);
  assert.ok(
    notifications.some((n) => n.isError && /Duration differs/.test(n.msg)),
    'duration drift warning should be surfaced to the user',
  );
  assert.equal(clipboardWrites, 0, 'remote bridge path must never be written to clipboard');
});

test('menu.ts: batch needs_selection serializes modals without clobbering and Cancel resolves cleanly', async (t) => {
  const modalDisplays = [];
  let modalHiddenCount = 0;

  installGlobals(t, {
    Spicetify: {
      showNotification: () => {},
      PopupModal: {
        display: ({ title, content }) => modalDisplays.push({ title, content }),
        hide: () => {
          modalHiddenCount += 1;
        },
      },
    },
  });

  CONFIG.endpoint = 'https://bridge.example.ts.net:8446';
  CONFIG.token = 'tok';
  CONFIG.downloadFormat = 'flac';
  CONFIG.saveToDevice = false;

  // Test enriched chooseCandidate DOM + 44.1 kHz + Tidal link + Cancel button directly.
  const pickPromise = chooseCandidate(
    {
      candidates: [
        {
          id: 991,
          title: 'Midnight Groove',
          version: 'Extended Mix',
          artist: 'Daft Artist',
          album: 'Club Album',
          year: 2022,
          duration_seconds: 360,
          codec: 'FLAC',
          bit_depth: 16,
          sample_rate: 44100,
          url: 'https://tidal.com/track/991',
        },
      ],
    },
    { expectedDurationMs: 210000 },
  );

  assert.equal(modalDisplays.length, 1);
  const modalText = modalDisplays[0].content.textContent;
  assert.ok(modalText.includes('Daft Artist'));
  assert.ok(modalText.includes('Club Album'));
  assert.ok(modalText.includes('2022'));
  assert.ok(modalText.includes('44.1 kHz'), `expected 44.1 kHz in: ${modalText}`);
  assert.ok(modalText.includes('+150s'), `expected duration delta in: ${modalText}`);

  // Clicking "Open on Tidal" stops propagation and does NOT resolve selection.
  const tidalLink = modalDisplays[0].content.querySelector('a');
  assert.equal(tidalLink.href, 'https://tidal.com/track/991');
  const linkEv = tidalLink.click();
  assert.equal(linkEv.type, 'click');

  // Clicking Cancel resolves null cleanly.
  const cancelBtn = modalDisplays[0].content
    .querySelectorAll('button')
    .find((b) => b.textContent === 'Cancel');
  assert.ok(cancelBtn, 'Cancel button should be present');
  cancelBtn.click();
  assert.equal(await pickPromise, null);
  assert.ok(modalHiddenCount >= 1);

  // Test serialized concurrent downloadTracks batches with needs_selection.
  const activePickers = [];
  let maxConcurrentPickers = 0;
  let openPickers = 0;
  const createdUrls = [];

  globalThis.fetch = async (url, init) => {
    if (init?.method === 'POST' && url.endsWith('/jobs')) {
      const body = JSON.parse(init.body);
      createdUrls.push(body.url);
      const id = `j${createdUrls.length}`;
      return { ok: true, status: 202, json: async () => ({ id, status: 'queued' }) };
    }
    const jobNum = Number(url.split('/jobs/j')[1]);
    const origUrl = createdUrls[jobNum - 1];
    if (origUrl.includes('open.spotify.com')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: `j${jobNum}`,
          status: 'needs_selection',
          candidates: [{ id: 500 + jobNum, title: 'Track', duration_seconds: 200 }],
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: `j${jobNum}`,
        status: 'downloaded',
        file: `/srv/t${jobNum}.flac`,
        track: { title: `T${jobNum}` },
      }),
    };
  };

  const stubPicker = async (job) => {
    openPickers += 1;
    maxConcurrentPickers = Math.max(maxConcurrentPickers, openPickers);
    activePickers.push(job.id);
    await new Promise((r) => setTimeout(r, 10));
    openPickers -= 1;
    // Cancel the 2nd track, pick the 1st and 3rd.
    return activePickers.length === 2 ? null : job.candidates[0].id;
  };

  // Fire two overlapping downloadTracks calls simultaneously!
  const [batch1, batch2] = await Promise.all([
    downloadTracks(['spotify:track:aaa111', 'spotify:track:bbb222'], {
      chooseCandidateFn: stubPicker,
      loadFolderFn: async () => null,
    }),
    downloadTracks(['spotify:track:ccc333'], {
      chooseCandidateFn: stubPicker,
      loadFolderFn: async () => null,
    }),
  ]);

  assert.equal(maxConcurrentPickers, 1, 'selection modals must never overlap or clobber');
  assert.deepEqual(batch1, { saved: 1, skipped: 0, failed: 0, cancelled: 1, total: 2 });
  assert.deepEqual(batch2, { saved: 1, skipped: 0, failed: 0, cancelled: 0, total: 1 });
  assert.equal(
    describeAudio({ codec: 'flac', bit_depth: 16, sample_rate_hz: 44100 }),
    'FLAC 16-bit/44.1 kHz',
  );
  assert.equal(buildTrackMetadata('spotify:track:nonexistent_xyz'), undefined);
});

// --- 3. drawer.ts tests -----------------------------------------------------

test('drawer.ts: mounts only while open, intercepts Escape without bubbling to filter, and aborts signal on close', (t) => {
  const { document, body } = installGlobals(t);

  assert.equal(isDrawerOpen(), false);
  assert.equal(body.children.length, 0);

  let bubbleEscapeCalls = 0;
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') bubbleEscapeCalls += 1;
  });

  let closedCallbacks = 0;
  const handle = openDrawer({
    title: 'Build a set',
    subtitle: 'From Track A',
    onClose: () => {
      closedCallbacks += 1;
    },
  });

  assert.equal(isDrawerOpen(), true);
  assert.equal(body.children.length, 1);
  assert.ok(handle.root.classList.contains('crate-drawer'));
  assert.ok(handle.root.classList.contains('crate-drawer--open'));
  assert.equal(handle.signal.aborted, false);

  // Pressing Escape closes drawer and stops propagation so tracklist filter is NOT cleared.
  document.dispatchEvent({ type: 'keydown', key: 'Escape' });

  assert.equal(isDrawerOpen(), false);
  assert.equal(body.children.length, 0, 'drawer must unmount from document.body when closed');
  assert.equal(handle.signal.aborted, true, 'closing drawer must abort its AbortController');
  assert.equal(closedCallbacks, 1);
  assert.equal(bubbleEscapeCalls, 0, 'Escape must not leak to bubble-phase filter listeners');
});

test('drawer.ts: takes focus on open, keeps it on the same control across a rebuild, and announces its status line', (t) => {
  const { document } = installGlobals(t);
  const button = (key, disabled = false) => {
    const node = document.createElement('button');
    node.dataset.crateFocus = key;
    node.disabled = disabled;
    return node;
  };
  const content = (...nodes) => {
    const wrap = document.createElement('div');
    wrap.append(...nodes);
    return wrap;
  };

  const outside = document.createElement('button');
  document.body.appendChild(outside);
  outside.focus();

  const handle = openDrawer({ title: 'Build a set', subtitle: 'Reading the list…' });
  assert.equal(document.activeElement, handle.root, 'focus moves into the drawer on open');
  assert.equal(handle.root.getAttribute('role'), 'dialog');
  assert.equal(handle.root.getAttribute('aria-labelledby'), 'crate-drawer-title');
  assert.equal(handle.root.tabIndex, -1);

  const status = handle.root.querySelector('.crate-picker__hint');
  assert.equal(status.getAttribute('aria-live'), 'polite');
  handle.setSubtitle('Loading track details… 100 / 300');
  assert.equal(status.textContent, 'Loading track details… 100 / 300');

  // Focus sitting on the drawer itself is left alone by a rebuild.
  handle.setBody(content(button('undo'), button('add:x')));
  assert.equal(document.activeElement, handle.root);

  // The same control in the rebuilt body gets focus back: a new node, the same key.
  const before = handle.bodyEl.querySelectorAll('[data-crate-focus]')[1];
  before.focus();
  handle.setBody(content(button('undo'), button('add:x')));
  const after = handle.bodyEl.querySelectorAll('[data-crate-focus]')[1];
  assert.notEqual(after, before);
  assert.equal(document.activeElement, after);

  // The control is gone, or came back disabled: focus stays in the drawer, not on <body>.
  handle.setBody(content(button('undo')));
  assert.equal(document.activeElement, handle.root);
  handle.bodyEl.querySelectorAll('[data-crate-focus]')[0].focus();
  handle.setBody(content(button('undo', true)));
  assert.equal(document.activeElement, handle.root);

  // The footer is restored on its own; rebuilding the body does not move a footer focus.
  handle.setFooter(content(button('save')));
  const save = handle.footerEl.querySelectorAll('[data-crate-focus]')[0];
  save.focus();
  handle.setBody(content(button('undo')));
  assert.equal(document.activeElement, save);
  handle.setFooter(content(button('save')));
  assert.equal(document.activeElement, handle.footerEl.querySelectorAll('[data-crate-focus]')[0]);

  closeDrawer();
  assert.equal(document.activeElement, outside, 'closing returns focus to where it was');
});

// --- 4. builder.ts tests ----------------------------------------------------

test('builder.ts: session excludes visited tracks (no ping-pong), supports Undo, bias re-ranking, and pitch labels', () => {
  const anchor = {
    uri: 'spotify:track:a',
    id: 'a',
    title: 'Anchor',
    artist: 'DJ A',
    camelot: '8A',
    tempo: 124,
    energy: 50,
  };
  const chill = {
    uri: 'spotify:track:b',
    id: 'b',
    title: 'Chill',
    artist: 'DJ B',
    camelot: '8A',
    tempo: 124,
    energy: 35,
  };
  const lift = {
    uri: 'spotify:track:c',
    id: 'c',
    title: 'Lift',
    artist: 'DJ C',
    camelot: '8A',
    tempo: 124,
    energy: 65,
  };

  const session = createBuilderSession(anchor, [anchor, chill, lift]);
  assert.equal(session.canUndo(), false);
  assert.equal(session.getPicked().length, 1);

  // Anchor itself is excluded from suggestions.
  const initialSugs = session.suggestions();
  assert.ok(initialSugs.every((s) => s.uri !== anchor.uri));

  // Build bias prefers higher energy (+10 target) over lower energy.
  session.setBias('build');
  assert.equal(session.suggestions()[0].uri, lift.uri);

  // Cooldown bias prefers lower energy (-10 target).
  session.setBias('cooldown');
  assert.equal(session.suggestions()[0].uri, chill.uri);

  // Picking lift removes BOTH anchor and lift from subsequent suggestions (no A -> C -> A loop!).
  assert.equal(session.pick(lift), true);
  assert.equal(session.pick(lift), false, 'duplicate pick must be rejected');
  assert.equal(session.canUndo(), true);
  assert.equal(session.currentAnchor().uri, lift.uri);
  const afterPick = session.suggestions();
  assert.deepEqual(
    afterPick.map((s) => s.uri),
    [chill.uri],
  );

  // Undo restores anchor and returns lift to suggestions.
  const undone = session.undo();
  assert.equal(undone.uri, lift.uri);
  assert.equal(session.currentAnchor().uri, anchor.uri);
  assert.equal(session.canUndo(), false);
  assert.ok(session.suggestions().some((s) => s.uri === lift.uri));

  // Pitch delta formatting supports 1x, 2x, and 0.5x.
  assert.equal(formatPitchDelta(125, 127), '+1.6%');
  assert.equal(formatPitchDelta(128, 64), '0% (double-time)');
  assert.equal(formatPitchDelta(64, 128), '0% (half-time)');
  assert.equal(formatPitchDelta(127, 125), '−1.6%', 'a true minus sign, as in the moves');
});

test('builder.ts: queue-vs-preview separation, abort-on-close, and crate-open-setbuilder event listener', async (t) => {
  const queuedCalls = [];
  const playedCalls = [];
  const notifications = [];
  const registeredMenus = [];
  let resolvePlaylistFetch;

  const { document } = installGlobals(t, {
    Spicetify: {
      SVGIcons: { list: 'icon' },
      showNotification: (msg, isError) => notifications.push({ msg, isError }),
      Player: { playUri: (uri) => playedCalls.push(uri) },
      ContextMenu: {
        Item: class {
          constructor(name, onClick, shouldAdd) {
            this.name = name;
            this.onClick = onClick;
            this.shouldAdd = shouldAdd;
          }
          register() {
            registeredMenus.push(this);
          }
          deregister() {
            this.deregistered = true;
          }
        },
      },
      Platform: {
        History: { location: { pathname: '/playlist/pl-abort-test' } },
        PlayerAPI: {
          addToQueue: async (items) => {
            queuedCalls.push(items);
          },
        },
        PlaylistAPI: {
          getContents: async () =>
            new Promise((resolve) => {
              resolvePlaylistFetch = resolve;
            }),
        },
      },
    },
  });

  // Queue and preview stay strictly separated.
  await queueTracks(['spotify:track:q1']);
  assert.deepEqual(queuedCalls, [[{ uri: 'spotify:track:q1' }]]);
  assert.equal(playedCalls.length, 0);

  previewTrack('spotify:track:p1');
  assert.deepEqual(playedCalls, ['spotify:track:p1']);
  assert.equal(queuedCalls.length, 1);

  // Opening builder and closing mid-load aborts cleanly without reopening a zombie drawer or error toast.
  const pendingOpen = openSetBuilder('spotify:track:t1');
  assert.equal(isDrawerOpen(), true);
  closeDrawer();
  assert.equal(isDrawerOpen(), false);
  resolvePlaylistFetch({ items: [] });
  await pendingOpen;
  assert.equal(isDrawerOpen(), false, 'drawer must stay closed after mid-load abort');
  assert.equal(notifications.length, 0, 'aborting mid-load must not show an error notification');

  // Registering menu listens for crate-open-setbuilder CustomEvent and cleans up on dispose.
  const dispose = registerSetBuilderMenu();
  assert.equal(registeredMenus.length, 1);
  document.dispatchEvent({
    type: 'crate-open-setbuilder',
    detail: { uri: 'spotify:track:fromPopover' },
  });
  assert.equal(isDrawerOpen(), true);
  closeDrawer();
  dispose();
  assert.equal(registeredMenus[0].deregistered, true);
});

test('builder.ts: Undo takes the track Add queued back out of the queue, and focus survives each rebuild', async (t) => {
  const queued = [];
  const removed = [];
  const notifications = [];
  const Spicetify = {
    showNotification: (msg, isError) => notifications.push({ msg, isError }),
    removeFromQueue: async (items) => {
      removed.push(items);
    },
    Platform: {
      History: { location: { pathname: '/playlist/pl-undo' } },
      PlayerAPI: {
        addToQueue: async (items) => {
          queued.push(items);
        },
      },
      PlaylistAPI: {
        getContents: async () => ({
          totalLength: 3,
          items: [
            { track: { uri: 'spotify:track:u1', name: 'One', artists: [{ name: 'A' }] } },
            { track: { uri: 'spotify:track:u2', name: 'Two', artists: [{ name: 'B' }] } },
            { track: { uri: 'spotify:track:u3', name: 'Three', artists: [{ name: 'C' }] } },
          ],
        }),
      },
    },
  };
  const { document } = installGlobals(t, { Spicetify });
  t.after(() => {
    delete trackDb.u1;
    delete trackDb.u2;
    delete trackDb.u3;
  });
  trackDb.u1 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 124, energy: 50 };
  trackDb.u2 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 125, energy: 55 };
  trackDb.u3 = { v: 3, source: 'audio-features', key: 4, mode: 0, tempo: 126, energy: 60 };

  const byKey = (key) =>
    document.querySelectorAll('[data-crate-focus]').find((n) => n.dataset.crateFocus === key);
  const drawerRoot = () => document.querySelector('.crate-drawer');
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  await openSetBuilder('spotify:track:u1');
  assert.equal(document.activeElement, drawerRoot());
  assert.equal(byKey('undo').disabled, true);

  // An energy pill re-renders the drawer; focus lands on the same pill, not on <body>.
  const pill = byKey('bias:build');
  pill.focus();
  pill.click();
  assert.notEqual(byKey('bias:build'), pill);
  assert.equal(document.activeElement, byKey('bias:build'));
  assert.equal(byKey('bias:build').getAttribute('aria-pressed'), 'true');

  // Add queues the track. Its Add button is gone afterwards, so focus falls back to the drawer.
  const add = byKey('add:spotify:track:u2');
  add.focus();
  add.click();
  await settle();
  assert.deepEqual(queued, [[{ uri: 'spotify:track:u2' }]]);
  assert.equal(document.activeElement, drawerRoot());

  // Undo pops the trail AND removes exactly that track from Spotify's queue.
  byKey('undo').focus();
  byKey('undo').click();
  await settle();
  assert.deepEqual(removed, [[{ uri: 'spotify:track:u2' }]]);
  assert.ok(byKey('add:spotify:track:u2'), 'the track is a suggestion again');
  assert.equal(notifications.length, 0);

  // Undo pressed before the add has finished still removes it, once the add lands.
  let finishAdd;
  Spicetify.Platform.PlayerAPI.addToQueue = (items) =>
    new Promise((resolve) => {
      finishAdd = () => {
        queued.push(items);
        resolve();
      };
    });
  byKey('add:spotify:track:u3').click();
  byKey('undo').click();
  await settle();
  assert.equal(removed.length, 1, 'nothing is removed before it has been queued');
  finishAdd();
  await settle();
  assert.deepEqual(removed[1], [{ uri: 'spotify:track:u3' }]);

  // A failed add queued nothing, so Undo has nothing to remove.
  Spicetify.Platform.PlayerAPI.addToQueue = async () => {
    throw new Error('offline');
  };
  byKey('add:spotify:track:u2').click();
  await settle();
  byKey('undo').click();
  await settle();
  assert.equal(removed.length, 2);
  notifications.length = 0;

  // An older client without removeFromQueue: Undo still works and says the track is still queued.
  Spicetify.Platform.PlayerAPI.addToQueue = async (items) => {
    queued.push(items);
  };
  delete Spicetify.removeFromQueue;
  byKey('add:spotify:track:u2').click();
  await settle();
  byKey('undo').click();
  await settle();
  assert.equal(byKey('undo').disabled, true);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].isError, true);
  assert.match(notifications[0].msg, /still queued/);
});

// --- 5. setlist.ts tests ----------------------------------------------------

test('setlist.ts: multi-select resolves only selected tracks, 3-arc planner + outlier exclusion, non-destructive playlist save', async (t) => {
  let contextCalls = 0;
  const createdPlaylists = [];
  const addedToPlaylists = [];

  const { document } = installGlobals(t, {
    Spicetify: {
      showNotification: () => {},
      Platform: {
        History: { location: { pathname: '/playlist/pl-multi' } },
        PlaylistAPI: {
          getContents: async () => {
            contextCalls += 1;
            return {
              totalLength: 4,
              items: [
                { track: { uri: 'spotify:track:s1', name: 'One', artists: [{ name: 'A' }] } },
                { track: { uri: 'spotify:track:s2', name: 'Two', artists: [{ name: 'B' }] } },
                { track: { uri: 'spotify:track:s3', name: 'Three', artists: [{ name: 'C' }] } },
                { track: { uri: 'spotify:track:s4', name: 'Four', artists: [{ name: 'D' }] } },
              ],
            };
          },
          add: async (uri, tracks) => {
            addedToPlaylists.push({ uri, tracks });
          },
        },
        RootlistAPI: {
          createPlaylist: async (name) => {
            createdPlaylists.push(name);
            return 'spotify:playlist:brand-new-123';
          },
        },
      },
    },
  });

  trackDb.s1 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 120, energy: 25 };
  trackDb.s2 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 122, energy: 55 };
  trackDb.s3 = { v: 3, source: 'audio-features', key: 4, mode: 0, tempo: 124, energy: 85 };
  trackDb.s4 = { v: 3, source: 'audio-features', key: 6, mode: 0, tempo: 148, energy: 90 };

  // Multi-select (3 URIs) must NOT load the whole playlist via PlaylistAPI.getContents.
  const multi = await resolvePlannerTracks([
    'spotify:track:s1',
    'spotify:track:s2',
    'spotify:track:s3',
  ]);
  assert.equal(multi.length, 3);
  assert.equal(contextCalls, 0);

  // Single URI loads full context via PlaylistAPI.getContents.
  const singleCtx = await resolvePlannerTracks(['spotify:track:s1']);
  assert.equal(singleCtx.length, 4);
  assert.equal(contextCalls, 1);

  // Planner session: 3 arc presets + outlier exclusion toggle.
  const candidates = [
    { uri: 'spotify:track:s1', id: 's1', title: 'Low', camelot: '8A', tempo: 120, energy: 25 },
    { uri: 'spotify:track:s2', id: 's2', title: 'Mid', camelot: '8A', tempo: 122, energy: 55 },
    { uri: 'spotify:track:s3', id: 's3', title: 'High', camelot: '9A', tempo: 124, energy: 85 },
    { uri: 'spotify:track:s4', id: 's4', title: 'Outlier', camelot: '2A', tempo: 148, energy: 90 },
  ];
  const planner = createPlannerSession(candidates);
  const smooth = planner.getState();
  assert.equal(smooth.ordered.length, 4);
  assert.ok(smooth.analysis.roughIndices.length >= 1);

  const excluded = planner.toggleExcludeOutliers();
  assert.equal(excluded.excludeOutliers, true);
  assert.equal(excluded.ordered.length, 3);
  assert.equal(excluded.analysis.roughIndices.length, 0);

  const warmup = planner.setArc('warmup-peak');
  assert.equal(warmup.ordered[0].id, 's1');
  assert.equal(warmup.ordered.at(-1).id, 's3');

  const cooldown = planner.setArc('peak-cooldown');
  assert.equal(cooldown.ordered[0].id, 's3');
  assert.equal(cooldown.ordered.at(-1).id, 's1');

  // Restoring brings all 4 tracks back.
  const restored = planner.toggleExcludeOutliers();
  assert.equal(restored.ordered.length, 4);

  // End-to-end openSetPlanner renders seams and rough-seam marker in drawer.
  await openSetPlanner(['spotify:track:s1']);
  assert.equal(isDrawerOpen(), true);
  assert.ok(document.querySelectorAll('.crate-drawer__seam').length === 3);
  assert.ok(document.querySelectorAll('.crate-drawer__seam--rough').length >= 1);

  // An arc pill reorders and rebuilds the list; keyboard focus stays on that pill.
  const arcPill = () =>
    document
      .querySelectorAll('[data-crate-focus]')
      .find((n) => n.dataset.crateFocus === 'arc:warmup-peak');
  const pressed = arcPill();
  pressed.focus();
  pressed.click();
  assert.notEqual(arcPill(), pressed);
  assert.equal(document.activeElement, arcPill());
  assert.equal(arcPill().getAttribute('aria-pressed'), 'true');
  closeDrawer();

  // Non-destructive playlist save creates a NEW playlist and only adds to that new URI.
  const newUri = await saveAsNewPlaylist('Diaton Set (Smooth)', [
    'spotify:track:s1',
    'spotify:track:s2',
  ]);
  assert.equal(newUri, 'spotify:playlist:brand-new-123');
  assert.deepEqual(createdPlaylists, ['Diaton Set (Smooth)']);
  assert.deepEqual(addedToPlaylists, [
    { uri: 'spotify:playlist:brand-new-123', tracks: ['spotify:track:s1', 'spotify:track:s2'] },
  ]);
});
