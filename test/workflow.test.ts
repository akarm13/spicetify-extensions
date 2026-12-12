import test from 'node:test';
import assert from 'node:assert/strict';

const { CONFIG, DEFAULTS } = await import('../src/config.ts');
const { idb, trackDb } = await import('../src/data/trackCache.ts');
const { ensureWritable, getFolderPermission, hasFileInFolder, writeIntoFolder } =
  await import('../src/download/folder.ts');
const { buildTrackMetadata, chooseCandidate, deliver, describeAudio, downloadTracks } =
  await import('../src/download/menu.ts');
const { disposeDownloadProgress, enqueueDownloadBatch, getDownloadProgress } =
  await import('../src/download/progress.ts');
const { closeDrawer, isDrawerOpen, openDrawer } = await import('../src/setbuilder/drawer.ts');
const { createBuilderSession, formatPitchDelta, openSetBuilder, registerSetBuilderMenu } =
  await import('../src/setbuilder/builder.ts');
const {
  ARC_PRESETS,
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

// --- 6. editable planner ----------------------------------------------------

const plan = (id, camelot, tempo, energy = 50) => ({
  uri: `spotify:track:${id}`,
  id,
  title: `Title ${id}`,
  artist: `Artist ${id}`,
  camelot,
  tempo,
  energy,
});
const idsOf = (state) => state.ordered.map((track) => track.id);

test('setlist.ts: a hand-made order survives arc changes until Re-order, and seams are re-scored on every move', () => {
  // One step up the wheel each, tempos to one decimal: any neighbours mix, the ends do not.
  const tracks = [
    plan('p1', '8A', 120, 20),
    plan('p2', '8A', 121.5, 35),
    plan('p3', '9A', 123, 50),
    plan('p4', '10A', 124.5, 65),
    plan('p5', '11A', 126, 80),
    plan('p6', '12A', 127.5, 95),
  ];
  const planner = createPlannerSession(tracks, { arc: 'warmup-peak' });
  const computed = planner.getState();
  assert.deepEqual(idsOf(computed), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  assert.equal(computed.manual, false);
  assert.equal(computed.analysis.roughIndices.length, 0);

  // Move the last track to second place by hand.
  const moved = planner.move('spotify:track:p6', 1);
  assert.deepEqual(idsOf(moved), ['p1', 'p6', 'p2', 'p3', 'p4', 'p5']);
  assert.equal(moved.manual, true);
  // 8A → 12A and 12A → 8A both clash now, and the analysis says so straight away.
  assert.deepEqual(moved.analysis.roughIndices, [1, 2]);
  assert.equal(moved.analysis.seams[0].to.id, 'p6');
  assert.equal(moved.analysis.seams.length, 5);

  // Switching arc selects it but does not throw the hand-made order away.
  for (const arc of ['peak-cooldown', 'smooth', 'warmup-peak']) {
    const kept = planner.setArc(arc);
    assert.equal(kept.arc, arc);
    assert.equal(kept.manual, true);
    assert.deepEqual(idsOf(kept), ['p1', 'p6', 'p2', 'p3', 'p4', 'p5']);
  }

  // Up and down by one, and no further than the ends.
  assert.deepEqual(idsOf(planner.moveBy('spotify:track:p6', -1)), [
    'p6',
    'p1',
    'p2',
    'p3',
    'p4',
    'p5',
  ]);
  assert.equal(planner.moveTarget('spotify:track:p6', -1), -1);
  const atTop = planner.getState();
  assert.equal(
    planner.moveBy('spotify:track:p6', -1),
    atTop,
    'a move that goes nowhere changes nothing',
  );
  assert.deepEqual(idsOf(planner.moveBy('spotify:track:p6', 1)), [
    'p1',
    'p6',
    'p2',
    'p3',
    'p4',
    'p5',
  ]);
  assert.equal(planner.move('spotify:track:nope', 0), planner.getState());

  // Re-order is the one thing that sequences again, under the arc that is selected.
  const reordered = planner.reorder();
  assert.equal(reordered.manual, false);
  assert.deepEqual(idsOf(reordered), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  // And from then on the arc reorders live again.
  assert.deepEqual(idsOf(planner.setArc('peak-cooldown')), ['p6', 'p5', 'p4', 'p3', 'p2', 'p1']);
});

test('setlist.ts: locked and pinned tracks hold their place through moves, arcs, Re-order and outlier exclusion', () => {
  const tracks = [
    plan('p1', '8A', 120, 20),
    plan('p2', '8A', 121.5, 35),
    plan('p3', '9A', 123, 50),
    plan('p4', '10A', 124.5, 65),
    plan('p5', '11A', 126, 80),
    plan('p6', '12A', 127.5, 95),
  ];
  const planner = createPlannerSession(tracks, { arc: 'warmup-peak' });

  // Put the peak track second by hand and lock it there.
  planner.move('spotify:track:p6', 1);
  const locked = planner.toggleLock('spotify:track:p6');
  assert.ok(locked.lockedUris.has('spotify:track:p6'));
  assert.deepEqual(idsOf(locked), ['p1', 'p6', 'p2', 'p3', 'p4', 'p5'], 'locking moves nothing');

  // A locked track cannot be moved, and other tracks step over it.
  assert.equal(planner.moveTarget('spotify:track:p6', 1), -1);
  assert.equal(planner.move('spotify:track:p6', 4), planner.getState());
  assert.equal(planner.moveTarget('spotify:track:p1', 1), 2);
  assert.deepEqual(idsOf(planner.moveBy('spotify:track:p1', 1)), [
    'p2',
    'p6',
    'p1',
    'p3',
    'p4',
    'p5',
  ]);
  // Dropped onto the locked position itself, a track lands on the nearest free one.
  assert.equal(idsOf(planner.move('spotify:track:p5', 1))[1], 'p6');

  // Re-order and every arc sequence the rest and leave the lock where it is.
  for (const arc of ['warmup-peak', 'peak-cooldown', 'smooth']) {
    planner.setArc(arc);
    const state = planner.reorder();
    assert.equal(state.ordered[1].id, 'p6', `${arc}: lock held`);
    assert.equal(state.manual, false);
    assert.deepEqual(idsOf(state).slice().sort(), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  }
  // With the order computed again, an arc change alone re-sequences, still around the lock.
  assert.equal(planner.setArc('warmup-peak').ordered[1].id, 'p6');

  // Pin the end and the start from any row: both are honoured, the lock too.
  const ended = planner.setEnd('spotify:track:p2');
  assert.equal(ended.endUri, 'spotify:track:p2');
  assert.equal(ended.ordered.at(-1).id, 'p2');
  const started = planner.setStart('spotify:track:p4');
  assert.equal(started.ordered[0].id, 'p4');
  assert.equal(started.ordered[1].id, 'p6');
  assert.equal(started.ordered.at(-1).id, 'p2');
  // Pinned tracks are held like locked ones.
  assert.equal(planner.moveTarget('spotify:track:p4', 1), -1);
  assert.equal(
    planner.toggleLock('spotify:track:p4'),
    planner.getState(),
    'a pin is already a hold',
  );
  for (const arc of ['peak-cooldown', 'smooth']) {
    const state = planner.setArc(arc);
    assert.deepEqual(
      [state.ordered[0].id, state.ordered[1].id, state.ordered.at(-1).id],
      ['p4', 'p6', 'p2'],
    );
  }

  // In a manual order a new pin only carries that track to its end; the rest stays as it was.
  const movable = planner.getState().ordered.find((track) => planner.moveTarget(track.uri, 1) >= 0);
  planner.moveBy(movable.uri, 1);
  assert.equal(planner.getState().manual, true);
  const before = idsOf(planner.getState());
  const repinned = planner.setStart('spotify:track:p5');
  assert.equal(repinned.manual, true);
  assert.equal(repinned.ordered[0].id, 'p5');
  assert.equal(repinned.ordered[1].id, 'p6');
  assert.equal(repinned.ordered.at(-1).id, 'p2');
  assert.deepEqual(
    idsOf(repinned).filter((id) => !['p5', 'p6', 'p2'].includes(id)),
    before.filter((id) => !['p5', 'p6', 'p2'].includes(id)),
  );
  // The same pin again releases it without moving anything; pinning the end track as the start
  // moves the pin across.
  assert.equal(planner.setStart('spotify:track:p5').startUri, null);
  assert.deepEqual(idsOf(planner.getState()), idsOf(repinned));
  const crossed = planner.setStart('spotify:track:p2');
  assert.equal(crossed.startUri, 'spotify:track:p2');
  assert.equal(crossed.endUri, null);
  assert.equal(crossed.ordered[0].id, 'p2');

  // Opening from a track pins it as the start, as before.
  assert.equal(
    createPlannerSession(tracks, { startUri: 'spotify:track:p3' }).getState().startUri,
    'spotify:track:p3',
  );
  assert.equal(
    createPlannerSession(tracks, { startUri: 'spotify:track:zz' }).getState().startUri,
    null,
  );

  // Outliers: a held track is never excluded, and a manual order keeps its shape when one goes.
  const mixed = [
    plan('s1', '8A', 120, 25),
    plan('s2', '8A', 122, 55),
    plan('s3', '9A', 124, 85),
    plan('s4', '2A', 148, 90),
  ];
  const held = createPlannerSession(mixed);
  assert.equal(held.getState().excludableCount, 1);
  held.toggleLock('spotify:track:s4');
  assert.equal(held.getState().excludableCount, 0);
  assert.equal(held.toggleExcludeOutliers().ordered.length, 4);

  const byHand = createPlannerSession(mixed);
  // By hand, the outlier goes to the front and then to the very end.
  byHand.move('spotify:track:s4', 0);
  byHand.move('spotify:track:s4', 3);
  assert.equal(byHand.getState().manual, true);
  const shape = idsOf(byHand.getState());
  const without = byHand.toggleExcludeOutliers();
  assert.equal(without.manual, true);
  assert.deepEqual(
    idsOf(without),
    shape.filter((id) => id !== 's4'),
  );
  const back = byHand.toggleExcludeOutliers();
  assert.deepEqual(
    idsOf(back),
    [...shape.filter((id) => id !== 's4'), 's4'],
    'restored at the end',
  );
});

test('setlist.ts: rows move by keyboard and by drag with focus on the moved row, and outputs use the order shown', async (t) => {
  const queued = [];
  const played = [];
  const created = [];
  const added = [];
  let clipboard = '';
  const names = ['m1', 'm2', 'm3', 'm4', 'm5'];
  const { document } = installGlobals(t, {
    navigator: {
      clipboard: {
        writeText: async (text) => {
          clipboard = text;
        },
      },
    },
    Spicetify: {
      showNotification: () => {},
      Player: { playUri: (uri) => played.push(uri) },
      Platform: {
        History: { location: { pathname: '/playlist/pl-edit' } },
        PlayerAPI: {
          addToQueue: async (items) => {
            queued.push(items.map((item) => item.uri));
          },
        },
        PlaylistAPI: {
          getContents: async () => ({
            totalLength: names.length,
            items: names.map((id) => ({
              track: {
                uri: `spotify:track:${id}`,
                name: `Title ${id}`,
                artists: [{ name: `Artist ${id}` }],
              },
            })),
          }),
          add: async (uri, tracks) => {
            added.push({ uri, tracks });
          },
        },
        RootlistAPI: {
          createPlaylist: async (name) => {
            created.push(name);
            return 'spotify:playlist:new';
          },
        },
      },
    },
  });
  t.after(() => {
    for (const id of names) delete trackDb[id];
  });
  // 8A 8A 9A 10A 11A at one tempo: in order every seam mixes; 11A next to 8A clashes.
  [9, 9, 4, 11, 6].forEach((key, index) => {
    trackDb[names[index]] = {
      v: 3,
      source: 'audio-features',
      key,
      mode: 0,
      tempo: 124.5,
      energy: 50,
    };
  });

  const byKey = (key) =>
    document.querySelectorAll('[data-crate-focus]').find((n) => n.dataset.crateFocus === key);
  const rows = () => document.querySelectorAll('.crate-plan__row');
  const shown = () => rows().map((row) => row.dataset.crateFocus.replace('row:spotify:track:', ''));
  const status = () => document.querySelector('.crate-picker__hint').textContent;
  const roughSeams = () => document.querySelectorAll('.crate-drawer__seam--rough').length;
  const seamText = () => document.querySelectorAll('.crate-drawer__seam').map((n) => n.textContent);
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const layOutRows = () =>
    rows().forEach((row, index) => {
      row.getBoundingClientRect = () => ({ top: index * 40, height: 40 });
    });

  // Opened from m1, so m1 is pinned as the start and says so.
  await openSetPlanner(['spotify:track:m1']);
  assert.deepEqual(shown(), ['m1', 'm2', 'm3', 'm4', 'm5']);
  assert.match(status(), /5 tracks · ~\d+m · 125 BPM · every transition mixes/);
  assert.equal(roughSeams(), 0);
  assert.equal(byKey('start:spotify:track:m1').getAttribute('aria-pressed'), 'true');
  assert.match(rows()[0].getAttribute('aria-label'), /start of the set/);
  assert.equal(rows()[0].querySelector('.crate-plan__flag').textContent, 'Start');
  assert.equal(byKey('reorder'), undefined, 'nothing to re-order until something is moved');

  // Keyboard: Alt+Up on the focused row moves it; the row is reachable and says how.
  const row = byKey('row:spotify:track:m5');
  assert.equal(row.tabIndex, 0);
  assert.equal(row.getAttribute('aria-keyshortcuts'), 'Alt+ArrowUp Alt+ArrowDown');
  row.focus();
  const before = seamText();
  const event = row.dispatchEvent({ type: 'keydown', key: 'ArrowUp', altKey: true });
  assert.equal(event.defaultPrevented, true);
  assert.deepEqual(shown(), ['m1', 'm2', 'm3', 'm5', 'm4']);
  // Focus is on the moved row: a new node, the same track.
  assert.notEqual(byKey('row:spotify:track:m5'), row);
  assert.equal(document.activeElement, byKey('row:spotify:track:m5'));
  // Announced in the live status line, and the seams are scored again.
  assert.match(status(), /Title m5 moved to 4 of 5/);
  assert.notDeepEqual(seamText(), before);

  // Twice more: now 11A sits between the two 8A tracks, which is two clashes, counted at once.
  for (let i = 0; i < 2; i += 1) {
    byKey('row:spotify:track:m5').dispatchEvent({ type: 'keydown', key: 'ArrowUp', altKey: true });
  }
  assert.deepEqual(shown(), ['m1', 'm5', 'm2', 'm3', 'm4']);
  assert.equal(document.activeElement, byKey('row:spotify:track:m5'));
  assert.match(status(), /2 clashes · your order · Title m5 moved to 2 of 5/);
  assert.equal(roughSeams(), 2);
  assert.match(seamText()[0], /^key clash · /);
  // It cannot pass the pinned start, and a plain arrow or a key on a row button does not move it.
  byKey('row:spotify:track:m5').dispatchEvent({ type: 'keydown', key: 'ArrowUp', altKey: true });
  byKey('row:spotify:track:m5').dispatchEvent({ type: 'keydown', key: 'ArrowDown' });
  byKey('row:spotify:track:m5').dispatchEvent({
    type: 'keydown',
    key: 'ArrowDown',
    altKey: true,
    target: byKey('lock:spotify:track:m5'),
  });
  assert.deepEqual(shown(), ['m1', 'm5', 'm2', 'm3', 'm4']);
  // The pinned row does not move at all.
  byKey('row:spotify:track:m1').dispatchEvent({ type: 'keydown', key: 'ArrowDown', altKey: true });
  assert.deepEqual(shown(), ['m1', 'm5', 'm2', 'm3', 'm4']);

  // The arc pills still select an arc, but the hand-made order stays and the panel says why.
  byKey('arc:peak-cooldown').click();
  assert.equal(byKey('arc:peak-cooldown').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(shown(), ['m1', 'm5', 'm2', 'm3', 'm4']);
  assert.match(
    document.querySelector('.crate-plan__notice').textContent,
    /moved tracks by hand.*Peak → Cooldown/,
  );
  assert.ok(byKey('reorder'));

  // Lock m5 where it is: focus stays on the lock button and the row carries the flag.
  byKey('lock:spotify:track:m5').focus();
  byKey('lock:spotify:track:m5').click();
  assert.equal(document.activeElement, byKey('lock:spotify:track:m5'));
  assert.equal(byKey('lock:spotify:track:m5').getAttribute('aria-pressed'), 'true');
  assert.match(byKey('row:spotify:track:m5').getAttribute('aria-label'), /locked$/);
  assert.equal(played.length, 0, 'a tool is not a click on the row');

  // Drag m4 (last) upwards. A press that does not travel is not a drag.
  layOutRows();
  const dragged = byKey('row:spotify:track:m4');
  dragged.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 1, clientY: 170 });
  dragged.dispatchEvent({ type: 'pointermove', pointerId: 1, clientY: 168 });
  assert.equal(dragged.classList.contains('crate-plan__row--dragging'), false);
  dragged.dispatchEvent({ type: 'pointerup', pointerId: 1, clientY: 168 });
  assert.deepEqual(shown(), ['m1', 'm5', 'm2', 'm3', 'm4']);
  dragged.click();
  assert.deepEqual(played, ['spotify:track:m4'], 'an ordinary click still previews');

  // Dragged to just above m2 (row 2): the row is marked, and so is where it will land.
  dragged.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 1, clientY: 170 });
  dragged.dispatchEvent({ type: 'pointermove', pointerId: 1, clientY: 85 });
  assert.equal(dragged.classList.contains('crate-plan__row--dragging'), true);
  assert.equal(rows()[2].classList.contains('crate-plan__row--drop-before'), true);
  dragged.dispatchEvent({ type: 'pointerup', pointerId: 1, clientY: 85 });
  assert.deepEqual(shown(), ['m1', 'm5', 'm4', 'm2', 'm3'], 'm5 is locked and did not shift');
  assert.equal(
    document.activeElement,
    byKey('row:spotify:track:m4'),
    'focus is on the dropped row',
  );
  assert.match(status(), /Title m4 moved to 3 of 5/);
  assert.equal(String(roughSeams()), /(\d+) clash/.exec(status())[1]);
  // The click the browser sends after a drop is not a preview.
  dragged.click();
  assert.equal(played.length, 1);
  await settle();

  // A locked row does not drag.
  layOutRows();
  const heldRow = byKey('row:spotify:track:m5');
  heldRow.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 1, clientY: 50 });
  heldRow.dispatchEvent({ type: 'pointermove', pointerId: 1, clientY: 170 });
  heldRow.dispatchEvent({ type: 'pointerup', pointerId: 1, clientY: 170 });
  assert.deepEqual(shown(), ['m1', 'm5', 'm4', 'm2', 'm3']);

  // Pin an end from its row.
  byKey('end:spotify:track:m2').focus();
  byKey('end:spotify:track:m2').click();
  assert.deepEqual(shown(), ['m1', 'm5', 'm4', 'm3', 'm2']);
  assert.equal(document.activeElement, byKey('end:spotify:track:m2'));
  assert.equal(byKey('lock:spotify:track:m2').disabled, true, 'a pin already holds the row');
  assert.match(status(), /Title m2 ends the set/);

  // Queue, Save and Copy text all take the order as shown.
  const order = shown().map((id) => `spotify:track:${id}`);
  byKey('queue').click();
  byKey('save').click();
  byKey('export:text').click();
  await settle();
  assert.deepEqual(queued, [order]);
  assert.deepEqual(created, ['Diaton Set (Custom)']);
  assert.deepEqual(added[0].tracks, order);
  assert.deepEqual(
    clipboard.split('\n').map((line) => /Title (m\d)/.exec(line)[1]),
    shown(),
  );
  assert.match(clipboard.split('\n')[0], /· 8A · 124\.5 BPM$|· 8A · 125 BPM$/);

  // Re-order sequences the two free tracks again; the pins and the lock stay exactly where they are.
  byKey('reorder').focus();
  byKey('reorder').click();
  assert.equal(byKey('reorder'), undefined);
  assert.equal(document.querySelector('.crate-plan__notice'), null);
  assert.equal(
    document.activeElement,
    document.querySelector('.crate-drawer'),
    'focus stays in the drawer',
  );
  const after = shown();
  assert.deepEqual([after[0], after[1], after[4]], ['m1', 'm5', 'm2']);
  assert.match(status(), /re-ordered as Peak → Cooldown/);
  assert.doesNotMatch(status(), /your order/);
  // Computed again, so the saved set takes the arc's name.
  byKey('save').click();
  await settle();
  assert.equal(created[1], 'Diaton Set (Peak → Cooldown)');
});

// --- 7. set builder: show more, artist separation, other sources -------------

test('builder.ts: suggestions are revealed a step at a time and an artist is not suggested straight after themselves', () => {
  const anchor = { ...plan('a0', '8A', 124.5), artist: 'Bicep' };
  const pool = [anchor];
  for (let i = 1; i <= 30; i += 1) pool.push(plan(`c${i}`, i % 2 ? '8A' : '9A', 124 + i / 10));
  const session = createBuilderSession(anchor, pool);

  assert.equal(session.suggestionCount(), 30);
  assert.equal(session.suggestions().length, 12);
  assert.equal(session.moreCount(), 12);
  const firstPage = session.suggestions().map((s) => s.uri);

  session.showMore();
  const secondPage = session.suggestions().map((s) => s.uri);
  assert.equal(secondPage.length, 24);
  assert.deepEqual(secondPage.slice(0, 12), firstPage, 'more is added below, nothing reshuffles');
  assert.equal(session.moreCount(), 6);
  session.showMore();
  assert.equal(session.suggestions().length, 30);
  assert.equal(session.moreCount(), 0);
  session.showMore();
  assert.equal(session.suggestions().length, 30);
  // Still ranked best first, all the way down, each with its move and level.
  const all = session.suggestions();
  for (let i = 1; i < all.length; i += 1) assert.ok(all[i - 1].score >= all[i].score);
  assert.ok(all.every((s) => s.move && s.level && typeof s.pitch === 'string'));

  // Anything that re-ranks starts again from the top.
  session.setBias('build');
  assert.equal(session.suggestions().length, 12);
  session.showMore();
  session.pick(pool[5]);
  assert.equal(session.suggestions().length, 12);
  session.showMore();
  session.undo();
  assert.equal(session.suggestions().length, 12);

  // Another pool (another playlist): the set so far is kept, and nothing in it is suggested.
  session.pick(pool[1]);
  session.showMore();
  const other = [pool[0], pool[1], plan('z1', '8A', 124.5), plan('z2', '8A', 125)];
  session.setPool(other);
  assert.deepEqual(
    session
      .suggestions()
      .map((s) => s.id)
      .sort(),
    ['z1', 'z2'],
  );
  assert.equal(session.suggestionCount(), 2);
  assert.equal(session.moreCount(), 0);
  assert.equal(session.getPicked().length, 2);
  session.setPool(null);
  assert.deepEqual(session.suggestions(), []);

  // Artist separation: of two identical candidates, the one by another artist comes first; the
  // same artist is still suggested, and still beats a track that clashes.
  const same = { ...plan('same', '8A', 124.5), artist: 'Bicep, Hammer' };
  const different = { ...plan('diff', '8A', 124.5), artist: 'Overmono' };
  const clash = { ...plan('clash', '2A', 124.5), artist: 'Overmono' };
  const ranked = createBuilderSession(anchor, [same, different, clash]).suggestions();
  assert.deepEqual(
    ranked.map((s) => s.id),
    ['diff', 'same', 'clash'],
  );
  assert.ok(ranked[0].score > ranked[1].score);
});

test('builder.ts: another source is loaded only on request, with progress, a working cancel and the cap said out loud', async (t) => {
  const notifications = [];
  const listing = [];
  let gate = null; // when set, the big playlist's listing waits on it
  const bigItems = Array.from({ length: 30 }, (_, i) => ({
    track: { uri: `spotify:track:b${i}`, name: `Big ${i}`, artists: [{ name: `Artist ${i}` }] },
  }));
  // The anchor is in the other playlist too; it must never be suggested back.
  bigItems[3] = { track: { uri: 'spotify:track:u1', name: 'One', artists: [{ name: 'A' }] } };
  const hugeItems = Array.from({ length: 2100 }, (_, i) => ({
    track: { uri: `spotify:track:h${i}`, name: `Huge ${i}`, artists: [{ name: `H ${i}` }] },
  }));

  const Spicetify = {
    showNotification: (msg, isError) => notifications.push({ msg, isError }),
    Platform: {
      History: { location: { pathname: '/playlist/pl-src' } },
      AuthorizationAPI: { getState: () => ({ token: { accessToken: 'test-token' } }) },
      PlayerAPI: { addToQueue: async () => {} },
      RootlistAPI: {
        getContents: async () => ({
          items: [
            { type: 'playlist', uri: 'spotify:playlist:big', name: 'Big one' },
            {
              type: 'folder',
              name: 'Folder',
              items: [
                { type: 'playlist', uri: 'spotify:playlist:huge', name: 'Huge one' },
                { type: 'playlist', uri: 'spotify:playlist:broken', name: 'Broken one' },
              ],
            },
          ],
        }),
      },
      PlaylistAPI: {
        getContents: async (uri, { offset, limit }) => {
          listing.push(uri);
          if (uri === 'spotify:playlist:big') {
            if (gate) await gate.promise;
            return { items: bigItems.slice(offset, offset + limit), totalLength: bigItems.length };
          }
          if (uri === 'spotify:playlist:huge') {
            return {
              items: hugeItems.slice(offset, offset + limit),
              totalLength: hugeItems.length,
            };
          }
          if (uri === 'spotify:playlist:broken') throw new Error('boom');
          return {
            totalLength: 3,
            items: [
              { track: { uri: 'spotify:track:u1', name: 'One', artists: [{ name: 'A' }] } },
              { track: { uri: 'spotify:track:u2', name: 'Two', artists: [{ name: 'B' }] } },
              { track: { uri: 'spotify:track:u3', name: 'Three', artists: [{ name: 'C' }] } },
            ],
          };
        },
      },
    },
  };
  const { document } = installGlobals(t, { Spicetify });
  const { clearAllCache } = await import('../src/data/trackCache.ts');
  const { resetMetadataState } = await import('../src/spotify/metadata.ts');
  const warn = console.warn;
  console.warn = () => {};
  t.after(async () => {
    console.warn = warn;
    resetMetadataState();
    await clearAllCache();
  });
  for (const id of ['u1', 'u2', 'u3']) {
    trackDb[id] = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 124.5, energy: 50 };
  }
  // Key data for everything else comes from the "network", a batch at a time, optionally held.
  let batches = 0;
  let batchGate = null;
  globalThis.fetch = async (url) => {
    if (String(url).includes('/audio-features')) {
      batches += 1;
      if (batchGate) await batchGate.promise;
      const ids = new URL(url).searchParams.get('ids').split(',');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          audio_features: ids.map((id) => ({ id, key: 9, mode: 0, tempo: 125.5, energy: 50 })),
        }),
      };
    }
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(0).buffer };
  };
  const makeGate = () => {
    let open;
    const promise = new Promise((resolve) => {
      open = resolve;
    });
    return { promise, open };
  };

  const byKey = (key) =>
    document.querySelectorAll('[data-crate-focus]').find((n) => n.dataset.crateFocus === key);
  const addRows = () =>
    document
      .querySelectorAll('[data-crate-focus]')
      .map((n) => n.dataset.crateFocus)
      .filter((key) => key.startsWith('add:'));
  const notes = () => document.querySelectorAll('.crate-source__note').map((n) => n.textContent);
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const until = async (check) => {
    for (let i = 0; i < 400 && !check(); i += 1) await new Promise((r) => setTimeout(r, 5));
    assert.ok(check(), 'timed out waiting for the panel');
  };
  const choose = (uri) => {
    const select = byKey('source');
    select.value = uri;
    select.dispatchEvent({ type: 'change' });
  };

  await openSetBuilder('spotify:track:u1');
  await settle();

  // The picker lists this list and the user's playlists, folders opened. This client has no
  // Liked Songs API, which is said plainly instead of offering a source that cannot load.
  const options = byKey('source').querySelectorAll('option');
  assert.deepEqual(
    options.map((o) => [o.value, o.textContent]),
    [
      ['this-list', 'This list'],
      ['spotify:playlist:big', 'Big one'],
      ['spotify:playlist:huge', 'Huge one'],
      ['spotify:playlist:broken', 'Broken one'],
    ],
  );
  assert.deepEqual(notes(), [
    'This Spotify client cannot list Liked Songs, so that source is not offered.',
  ]);
  assert.deepEqual(addRows(), ['add:spotify:track:u2', 'add:spotify:track:u3']);
  assert.equal(byKey('more'), undefined);

  // Picking a source loads nothing: it offers Load, and says what loading will do.
  const listedBefore = listing.length;
  choose('spotify:playlist:big');
  assert.equal(listing.length, listedBefore, 'choosing is not loading');
  assert.equal(byKey('source').value, 'spotify:playlist:big');
  assert.ok(byKey('source-load'));
  assert.match(
    document.querySelector('.crate-source__line').textContent,
    /up to the 2,000 most recently added/,
  );
  assert.deepEqual(addRows(), ['add:spotify:track:u2', 'add:spotify:track:u3'], 'still this list');

  // Load, then Cancel while the list is being read: back on this list, nothing switched.
  gate = makeGate();
  byKey('source-load').focus();
  byKey('source-load').click();
  assert.equal(byKey('source-load'), undefined);
  assert.ok(byKey('source-cancel'));
  assert.match(
    document.querySelector('.crate-source__line').textContent,
    /Reading the track list…/,
  );
  byKey('source-cancel').click();
  assert.equal(byKey('source-cancel'), undefined);
  assert.equal(byKey('source').value, 'this-list');
  gate.open();
  gate = null;
  await settle();
  await settle();
  assert.deepEqual(addRows(), ['add:spotify:track:u2', 'add:spotify:track:u3']);
  assert.equal(batches, 0, 'a cancelled load fetches no key data');

  // Load again and hold the key data: progress is shown as a count, with Cancel beside it.
  batchGate = makeGate();
  choose('spotify:playlist:big');
  byKey('source-load').click();
  await until(() => batches === 1);
  assert.match(
    document.querySelector('.crate-source__line').textContent,
    /Loading key and BPM… 0 \/ 29/,
  );
  assert.ok(byKey('source-cancel'));
  // Picking another source mid-load abandons this one.
  choose('spotify:playlist:huge');
  assert.equal(byKey('source-cancel'), undefined);
  assert.ok(byKey('source-load'));
  batchGate.open();
  batchGate = null;
  await settle();
  await settle();
  assert.deepEqual(
    addRows(),
    ['add:spotify:track:u2', 'add:spotify:track:u3'],
    'the abandoned load never lands',
  );

  // A load that runs to the end switches the suggestions over, a dozen at a time.
  choose('spotify:playlist:big');
  byKey('source-load').click();
  await until(() => addRows().length === 12);
  assert.equal(byKey('source').value, 'spotify:playlist:big');
  assert.equal(byKey('source-load'), undefined);
  assert.ok(addRows().every((key) => key.startsWith('add:spotify:track:b')));
  const label = document.querySelectorAll('.crate-drawer__label').map((n) => n.textContent);
  assert.ok(label.includes('Suggestions · 12 of 29'), label.join(' | '));

  // Show more keeps focus on the button while there is more, and reveals the rest in steps.
  assert.equal(byKey('more').textContent, 'Show 12 more');
  byKey('more').focus();
  byKey('more').click();
  assert.equal(addRows().length, 24);
  assert.equal(document.activeElement, byKey('more'));
  assert.equal(byKey('more').textContent, 'Show 5 more');
  byKey('more').click();
  assert.equal(addRows().length, 29);
  assert.equal(byKey('more'), undefined);
  // The anchor is in that playlist and already in the set: never suggested, whatever the source.
  assert.ok(!addRows().includes('add:spotify:track:u1'));
  // Nor is a track added from it, once added.
  byKey('add:spotify:track:b0').click();
  await settle();
  assert.ok(!addRows().includes('add:spotify:track:b0'));
  assert.equal(addRows().length, 12, 'a pick starts the list from the top again');

  // Going back to a source already loaded is immediate, with no second load.
  const listedNow = listing.length;
  choose('this-list');
  assert.deepEqual(addRows(), ['add:spotify:track:u2', 'add:spotify:track:u3']);
  choose('spotify:playlist:big');
  assert.equal(byKey('source-load'), undefined);
  assert.equal(addRows().length, 12);
  assert.equal(listing.length, listedNow);

  // A source over the cap loads its most recent 2,000 and the panel says so.
  choose('spotify:playlist:huge');
  byKey('source-load').click();
  await until(() => notes().some((note) => /most recently added/.test(note)));
  assert.ok(
    notes().includes('Only the 2,000 most recently added of 2,100 tracks are loaded.'),
    notes().join(' | '),
  );
  assert.ok(addRows().every((key) => /^add:spotify:track:h\d+$/.test(key)));
  byKey('more').click();
  const hugeIds = addRows().map((key) => Number(key.replace('add:spotify:track:h', '')));
  assert.ok(
    hugeIds.every((n) => n >= 100),
    'the oldest hundred were not loaded',
  );

  // A source that fails to load says so and leaves the suggestions where they were.
  choose('spotify:playlist:broken');
  byKey('source-load').click();
  await until(() => notes().some((note) => /Could not load/.test(note)));
  assert.ok(
    notes().includes('Could not load Broken one: boom. Still suggesting from Huge one.'),
    notes().join(' | '),
  );
  assert.equal(byKey('source').value, 'spotify:playlist:huge');
  assert.equal(addRows().length, 24, 'what was showing is still showing');

  // Closing the drawer mid-load stops it: nothing lands afterwards and nothing is reported.
  clearContextCache();
  gate = makeGate();
  choose('spotify:playlist:big');
  // Loaded once already in this session, so it switches straight back without a request.
  assert.equal(byKey('source-load'), undefined);
  closeDrawer();
  gate.open();
  gate = null;

  await openSetBuilder('spotify:track:u1');
  await settle();
  gate = makeGate();
  choose('spotify:playlist:big');
  byKey('source-load').click();
  closeDrawer();
  gate.open();
  gate = null;
  await settle();
  await settle();
  assert.equal(isDrawerOpen(), false);
  assert.equal(notifications.length, 0);
});

test('builder.ts: with no playlist or library API the builder stays on this list and says why', async (t) => {
  const { document } = installGlobals(t, {
    Spicetify: {
      showNotification: () => {},
      Platform: {
        History: { location: { pathname: '/playlist/pl-bare' } },
        PlaylistAPI: {
          getContents: async () => ({
            totalLength: 2,
            items: [
              { track: { uri: 'spotify:track:u1', name: 'One', artists: [{ name: 'A' }] } },
              { track: { uri: 'spotify:track:u2', name: 'Two', artists: [{ name: 'B' }] } },
            ],
          }),
        },
      },
    },
  });
  t.after(() => {
    delete trackDb.u1;
    delete trackDb.u2;
  });
  trackDb.u1 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 124, energy: 50 };
  trackDb.u2 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 125, energy: 55 };

  await openSetBuilder('spotify:track:u1');
  await new Promise((resolve) => setTimeout(resolve, 0));

  const select = document
    .querySelectorAll('[data-crate-focus]')
    .find((n) => n.dataset.crateFocus === 'source');
  assert.deepEqual(
    select.querySelectorAll('option').map((o) => o.textContent),
    ['This list'],
  );
  assert.deepEqual(
    document.querySelectorAll('.crate-source__note').map((n) => n.textContent),
    [
      'This Spotify client cannot list Liked Songs or your playlists, so suggestions come from this list.',
    ],
  );
  assert.ok(
    document
      .querySelectorAll('[data-crate-focus]')
      .some((n) => n.dataset.crateFocus === 'add:spotify:track:u2'),
  );
});

// --- 8. Wave 2: Options disclosure, manual-mode freeze, in-place reorder, download sync ---

function createFakeIndexedDB({ databases = {}, failOpens = false } = {}) {
  function makeReq(executor) {
    const req = {
      result: null,
      error: null,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
    };
    queueMicrotask(() => executor(req));
    return req;
  }
  function wrapDb(name) {
    const stores = databases[name];
    return {
      name,
      objectStoreNames: {
        contains: (storeName) => Object.prototype.hasOwnProperty.call(stores, storeName),
      },
      createObjectStore: (storeName, { keyPath }) => {
        if (!stores[storeName]) stores[storeName] = { keyPath, rows: new Map() };
        return stores[storeName];
      },
      transaction: (storeNames) => {
        const tx = {
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore: (storeName) => {
            const store = stores[storeName];
            return {
              get: (key) =>
                makeReq((r) => {
                  r.result = store.rows.get(key);
                  r.onsuccess?.({ target: r });
                }),
              put: (val) => {
                store.rows.set(val[store.keyPath], structuredClone(val));
                return makeReq((r) => {
                  r.result = val[store.keyPath];
                  r.onsuccess?.({ target: r });
                });
              },
              clear: () =>
                makeReq((r) => {
                  store.rows.clear();
                  r.onsuccess?.({ target: r });
                }),
            };
          },
        };
        queueMicrotask(() => tx.oncomplete?.({ target: tx }));
        return tx;
      },
      close: () => {},
    };
  }
  return {
    open: (name) =>
      makeReq((r) => {
        if (failOpens) {
          r.error = new Error('IDB unavailable');
          r.onerror?.({ target: r });
          return;
        }
        const existed = Object.prototype.hasOwnProperty.call(databases, name);
        if (!existed) databases[name] = {};
        const db = wrapDb(name);
        r.result = db;
        if (!existed) r.onupgradeneeded?.({ target: r });
        r.onsuccess?.({ target: r });
      }),
  };
}

test('setlist.ts: Options disclosure, ARIA states, 6 arc SVG glyphs, <50% valence disable, and manual-mode freeze', async (t) => {
  // 1. Session-level manual-mode freeze across all option changes.
  const tracks = [];
  for (let i = 0; i < 12; i += 1) {
    tracks.push({
      uri: `spotify:track:opt${i}`,
      id: `opt${i}`,
      title: `Track ${i}`,
      artist: `Artist ${i % 3}`,
      camelot: `${(i % 4) + 8}A`,
      tempo: 120 + i,
      energy: 25 + i * 6,
      valence: i < 4 ? 40 + i * 10 : null, // 4/12 = 33% (<50%)
      duration_ms: 360_000,
    });
  }

  const session = createPlannerSession(tracks, { arc: 'smooth' });
  assert.equal(session.getState().moodAvailable, false);
  assert.equal(session.getState().ordered.length, 12);

  // Move one track by hand to enter manual mode.
  const firstFree = session.getState().ordered[0].uri;
  session.move(firstFree, 5);
  assert.equal(session.getState().manual, true);
  const frozenUris = session.getState().ordered.map((x) => x.uri);

  // Changing arc, harmonicStyle, targetMinutes, artistWindow, moodDirection must preserve manual order & count.
  session.setArc('wave');
  session.setHarmonicStyle('dynamic');
  session.setTargetMinutes(30);
  session.setArtistWindow(4);
  session.setMoodDirection('dark-to-bright');
  assert.equal(session.getState().manual, true);
  assert.deepEqual(
    session.getState().ordered.map((x) => x.uri),
    frozenUris,
  );
  assert.equal(session.getState().ordered.length, 12);

  // Calling reorder() exits manual mode and applies the subset + options.
  const reordered = session.reorder();
  assert.equal(reordered.manual, false);
  assert.ok(reordered.ordered.length < 12, '30m subset should trim 12x 6-min tracks');

  // 2. Drawer UI: 6 arc chips with inline SVG glyphs, Options disclosure ARIA states, summary pills, and <50% Mood disable.
  const { document } = installGlobals(t, {
    Spicetify: {
      showNotification: () => {},
      Platform: {
        History: { location: { pathname: '/album/alb-options' } },
        AlbumAPI: {
          getAlbum: async () => ({
            name: 'Test Album',
            tracks: {
              items: tracks.map((tr) => ({
                uri: tr.uri,
                name: tr.title,
                artists: [{ name: tr.artist }],
                duration_ms: tr.duration_ms,
              })),
            },
          }),
        },
      },
    },
  });
  t.after(() => {
    closeDrawer();
    for (const tr of tracks) delete trackDb[tr.id];
  });
  for (let i = 0; i < tracks.length; i += 1) {
    trackDb[tracks[i].id] = {
      v: 3,
      source: 'audio-features',
      key: (i % 4) + 5,
      mode: 0,
      tempo: tracks[i].tempo,
      energy: tracks[i].energy,
      valence: tracks[i].valence,
      duration_ms: tracks[i].duration_ms,
    };
  }

  const byKey = (key) =>
    document.querySelectorAll('[data-crate-focus]').find((n) => n.dataset.crateFocus === key);

  await openSetPlanner([]);
  assert.equal(ARC_PRESETS.length, 6);
  for (const preset of ARC_PRESETS) {
    const pill = byKey(`arc:${preset.id}`);
    assert.ok(pill, `missing arc pill ${preset.id}`);
    const svgHtml = pill.querySelector('.crate-plan__arc-icon').innerHTML;
    assert.match(svgHtml, /aria-hidden="true"/);
    assert.match(svgHtml, /stroke="currentColor"/);
    assert.match(svgHtml, /fill="none"/);
  }

  // Subtitle includes runtime (~XXm) and BPM span (120–131 BPM).
  const subtitle = document.querySelector('.crate-picker__hint').textContent;
  assert.match(subtitle, /~\d+m/);
  assert.match(subtitle, /120–131 BPM/);

  // Options disclosure starts collapsed with aria-expanded="false".
  const toggle = byKey('options-toggle');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(toggle.getAttribute('aria-controls'), 'crate-plan-options');
  assert.equal(document.querySelector('.crate-plan__options-panel').hidden, true);
  assert.equal(toggle.querySelector('.crate-plan__options-summary'), null);

  // Clicking Options expands panel.
  toggle.click();
  assert.equal(byKey('options-toggle').getAttribute('aria-expanded'), 'true');
  assert.equal(document.querySelector('.crate-plan__options-panel').hidden, false);

  // Mood buttons are auto-disabled with explanatory note because valence coverage is 33% (<50%).
  assert.equal(byKey('opt:mood:dark-to-bright').disabled, true);
  assert.equal(byKey('opt:mood:bright-to-dark').disabled, true);
  assert.match(document.querySelector('.crate-plan__option-note').textContent, /at least half/i);

  // Selecting Dynamic, 60m, and Spread updates the collapsed summary pills.
  byKey('opt:harmonic:dynamic').click();
  byKey('opt:length:60').click();
  byKey('opt:artist:4').click();
  assert.equal(
    byKey('options-toggle').querySelector('.crate-plan__options-summary').textContent,
    'Dynamic · 60m · Spread',
  );
  assert.equal(byKey('opt:harmonic:dynamic').getAttribute('aria-pressed'), 'true');
  assert.equal(byKey('opt:length:60').getAttribute('aria-pressed'), 'true');
  assert.equal(byKey('opt:artist:4').getAttribute('aria-pressed'), 'true');

  // Reorder this playlist is NOT shown on an album view (Gate 1: isPlaylist).
  assert.equal(byKey('reorder-playlist'), undefined);
});

test('setlist.ts: all 9 Reorder this playlist gates, inline confirmation, cancellable progress, Undo, and conflict backup', async (t) => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 15));
  const notifications = [];
  const createdPlaylists = [];
  const addedToPlaylists = [];

  const setupPlaylistTest = (
    tCtx,
    {
      playlistId = 'pl-bawkaro',
      playlistName = 'Bawkaro',
      canEdit = true,
      items,
      totalLength,
      failIdb = false,
      putHandler,
      databases = {},
    },
  ) => {
    const fakeIdb = createFakeIndexedDB({ databases, failOpens: failIdb });
    const prevIdb = globalThis.indexedDB;
    globalThis.indexedDB = fakeIdb;
    idb.reset();

    const env = installGlobals(tCtx, {
      Spicetify: {
        showNotification: (msg, isError) => notifications.push({ msg, isError }),
        CosmosAsync: {
          put: putHandler || (async (_url, body) => ({ snapshot_id: `snap-${body.range_start}` })),
        },
        Platform: {
          History: { location: { pathname: `/playlist/${playlistId}` } },
          PlaylistAPI: {
            getMetadata: async () => ({
              name: playlistName,
              isOwnedBySelf: canEdit,
              collaborative: false,
              canAdd: canEdit,
              canRemove: canEdit,
              snapshotId: 'snap-0',
              totalLength: totalLength ?? items.length,
            }),
            getContents: async () => ({
              totalLength: totalLength ?? items.length,
              snapshotId: 'snap-0',
              items,
            }),
            add: async (uri, uris) => addedToPlaylists.push({ uri, uris }),
          },
          RootlistAPI: {
            createPlaylist: async (name) => {
              createdPlaylists.push(name);
              return 'spotify:playlist:backup-999';
            },
          },
        },
      },
    });
    tCtx.after(() => {
      closeDrawer();
      globalThis.indexedDB = prevIdb;
      idb.reset();
    });
    return env;
  };

  const baseItems = [
    { uid: 'u1', track: { uri: 'spotify:track:r1', name: 'One', artists: [{ name: 'A' }] } },
    { uid: 'u2', track: { uri: 'spotify:track:r2', name: 'Two', artists: [{ name: 'B' }] } },
    { uid: 'u3', track: { uri: 'spotify:track:r3', name: 'Three', artists: [{ name: 'C' }] } },
    { uid: 'u4', track: { uri: 'spotify:track:r4', name: 'Four', artists: [{ name: 'D' }] } },
    // 2 unanalyzed items (one episode, one unanalyzed track)
    { uid: 'u5', track: { uri: 'spotify:episode:ep1', name: 'Intro Ep', artists: [] } },
    { uid: 'u6', track: { uri: 'spotify:track:r_unanalysed', name: 'No Data', artists: [] } },
  ];
  trackDb.r1 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 120, energy: 20 };
  trackDb.r2 = { v: 3, source: 'audio-features', key: 4, mode: 0, tempo: 124, energy: 80 };
  trackDb.r3 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 121, energy: 40 };
  trackDb.r4 = { v: 3, source: 'audio-features', key: 6, mode: 0, tempo: 150, energy: 95 };
  t.after(() => {
    delete trackDb.r1;
    delete trackDb.r2;
    delete trackDb.r3;
    delete trackDb.r4;
  });

  // Gate 2: !canEdit disables button with permission tooltip.
  {
    const { document } = setupPlaylistTest(t, {
      playlistId: 'pl-ro',
      canEdit: false,
      items: baseItems,
    });
    await openSetPlanner([]);
    await settle();
    const btn = document
      .querySelectorAll('[data-crate-focus]')
      .find((n) => n.dataset.crateFocus === 'reorder-playlist');
    assert.ok(btn);
    assert.equal(btn.disabled, true);
    assert.match(btn.title, /permission/i);
    closeDrawer();
  }

  // Gate 3: loadedCount !== totalLength disables button.
  {
    const { document } = setupPlaylistTest(t, {
      playlistId: 'pl-partial',
      items: baseItems,
      totalLength: 20,
    });
    await openSetPlanner([]);
    await settle();
    const btn = document
      .querySelectorAll('[data-crate-focus]')
      .find((n) => n.dataset.crateFocus === 'reorder-playlist');
    assert.equal(btn.disabled, true);
    assert.match(btn.title, /full playlist/i);
    closeDrawer();
  }

  // Gate 4: missing uid disables button.
  {
    const { document } = setupPlaylistTest(t, {
      playlistId: 'pl-nouid',
      items: baseItems.map((it, idx) => (idx === 0 ? { ...it, uid: '' } : it)),
    });
    await openSetPlanner([]);
    await settle();
    const btn = document
      .querySelectorAll('[data-crate-focus]')
      .find((n) => n.dataset.crateFocus === 'reorder-playlist');
    assert.equal(btn.disabled, true);
    assert.match(btn.title, /unique IDs/i);
    closeDrawer();
  }

  // Gate 5: duplicate track URIs disables button.
  {
    const { document } = setupPlaylistTest(t, {
      playlistId: 'pl-dups',
      items: [
        ...baseItems,
        {
          uid: 'u7',
          track: { uri: 'spotify:track:r1', name: 'One Dup', artists: [{ name: 'A' }] },
        },
      ],
    });
    await openSetPlanner([]);
    await settle();
    const btn = document
      .querySelectorAll('[data-crate-focus]')
      .find((n) => n.dataset.crateFocus === 'reorder-playlist');
    assert.equal(btn.disabled, true);
    assert.match(btn.title, /duplicate/i);
    closeDrawer();
  }

  // Gate 8: displaced moves > MAX_INPLACE_MOVES (250) disables button with max-moves tooltip.
  {
    const manyItems = [];
    for (let i = 0; i < 260; i += 1) {
      const id = `mv${i}`;
      manyItems.push({
        uid: `umv${i}`,
        track: { uri: `spotify:track:${id}`, name: `Move ${i}`, artists: [{ name: `Art ${i}` }] },
      });
      // Descending tempo so Tempo ramp reverses the entire list (259 LIS moves > 250).
      trackDb[id] = {
        v: 3,
        source: 'audio-features',
        key: 9,
        mode: 0,
        tempo: 146 - i * 0.1,
        energy: 50,
      };
    }
    t.after(() => {
      for (let i = 0; i < 260; i += 1) delete trackDb[`mv${i}`];
    });
    const { document } = setupPlaylistTest(t, {
      playlistId: 'pl-huge',
      items: manyItems,
    });
    await openSetPlanner([]);
    await settle();
    const tempoRamp = document
      .querySelectorAll('[data-crate-focus]')
      .find((n) => n.dataset.crateFocus === 'arc:tempo-ramp');
    tempoRamp.click();
    const btn = document
      .querySelectorAll('[data-crate-focus]')
      .find((n) => n.dataset.crateFocus === 'reorder-playlist');
    assert.equal(btn.disabled, true);
    assert.match(btn.title, /max 250/i);
    closeDrawer();
  }

  // Gate 9: IndexedDB unavailable disables button.
  {
    const { document } = setupPlaylistTest(t, {
      playlistId: 'pl-noidb',
      items: baseItems,
      failIdb: true,
    });
    await openSetPlanner([]);
    await settle();
    const btn = document
      .querySelectorAll('[data-crate-focus]')
      .find((n) => n.dataset.crateFocus === 'reorder-playlist');
    assert.equal(btn.disabled, true);
    assert.match(btn.title, /IndexedDB/i);
    closeDrawer();
  }

  // Gates 6 & 7 + happy path: inline confirmation, cancellable progress, Undo, and conflict backup.
  {
    const sharedDatabases = {};
    let liveItems = baseItems.slice();
    let holdFirstMove = null;
    const putCalls = [];

    const { document } = setupPlaylistTest(t, {
      playlistId: 'pl-bawkaro',
      playlistName: 'Bawkaro',
      items: liveItems,
      databases: sharedDatabases,
      putHandler: async (_url, body) => {
        putCalls.push(body);
        if (holdFirstMove) {
          const wait = holdFirstMove;
          holdFirstMove = null;
          await wait;
        }
        // Apply Spotify pre-removal range move to liveItems so subsequent snapshots reflect it.
        const moved = liveItems.splice(body.range_start, body.range_length);
        const targetIdx =
          body.insert_before > body.range_start
            ? body.insert_before - body.range_length
            : body.insert_before;
        liveItems.splice(targetIdx, 0, ...moved);
        return { snapshot_id: `snap-${putCalls.length}` };
      },
    });
    // Override getContents to always return current liveItems.
    Spicetify.Platform.PlaylistAPI.getContents = async () => ({
      totalLength: liveItems.length,
      snapshotId: `snap-${putCalls.length}`,
      items: liveItems.slice(),
    });
    Spicetify.Platform.PlaylistAPI.getMetadata = async () => ({
      name: 'Bawkaro',
      isOwnedBySelf: true,
      collaborative: false,
      canAdd: true,
      canRemove: true,
      snapshotId: `snap-${putCalls.length}`,
      totalLength: liveItems.length,
    });

    const byKey = (key) =>
      document.querySelectorAll('[data-crate-focus]').find((n) => n.dataset.crateFocus === key);

    await openSetPlanner([]);
    await settle();

    // All 9 gates hold -> enabled!
    assert.equal(byKey('reorder-playlist').disabled, false);

    // Gate 6: Set length != All disables Reorder this playlist.
    byKey('options-toggle').click();
    byKey('opt:length:30').click();
    assert.equal(byKey('reorder-playlist').disabled, true);
    assert.match(byKey('reorder-playlist').title, /Set length must be All/i);
    byKey('opt:length:all').click();
    assert.equal(byKey('reorder-playlist').disabled, false);

    // Gate 7: Exclude outliers disables Reorder this playlist.
    byKey('outliers').click();
    assert.equal(byKey('reorder-playlist').disabled, true);
    assert.match(byKey('reorder-playlist').title, /Exclude outliers/i);
    byKey('outliers').click();
    assert.equal(byKey('reorder-playlist').disabled, false);

    // Clicking Reorder this playlist opens inline confirmation disclosing trailing unanalyzed items.
    byKey('reorder-playlist').click();
    const confirmBar = document.querySelector('.crate-plan__reorder-bar');
    assert.ok(confirmBar);
    assert.match(
      confirmBar.textContent,
      /Reorder 4 tracks in "Bawkaro"\? 2 unanalyzed items move to the end\./,
    );

    // Confirming shows cancellable progress while move is in flight, then completes with Undo banner.
    let releaseMove;
    holdFirstMove = new Promise((r) => {
      releaseMove = r;
    });
    byKey('reorder-confirm').click();
    await settle();
    assert.match(document.querySelector('.crate-plan__reorder-bar').textContent, /Reordering…/);
    assert.ok(byKey('reorder-abort'), 'Cancel button should be visible during reorder progress');
    releaseMove();
    await settle();
    await settle();

    assert.ok(putCalls.length >= 1, 'at least one range move should execute');
    assert.ok(byKey('reorder-undo'), 'Undo reorder button should appear after completion');

    // External edit changes playlist membership -> Undo detects conflict and offers backup playlist.
    liveItems.push({
      uid: 'u-ext',
      track: { uri: 'spotify:track:ext1', name: 'External', artists: [{ name: 'E' }] },
    });
    byKey('reorder-undo').click();
    await settle();
    await settle();
    assert.ok(
      byKey('reorder-backup'),
      'Save original as backup playlist should appear on undo conflict',
    );
    byKey('reorder-backup').click();
    await settle();
    assert.equal(createdPlaylists[0], 'Bawkaro (Backup)');
    assert.equal(addedToPlaylists[0].uris.length, 6);
    closeDrawer();

    // Reopening playlist with latest 'applied' journal entry surfaces Undo reorder automatically.
    await openSetPlanner([]);
    await settle();
    assert.ok(byKey('reorder-undo'), 'reopening playlist should show Undo reorder banner');
    closeDrawer();
  }
});

test('setlist.ts: drawer-open download progress syncs footer status, hides pill, and supports Cancel', async (t) => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
  const { document } = installGlobals(t, {
    Spicetify: {
      showNotification: () => {},
      Platform: {
        History: { location: { pathname: '/album/alb-dl' } },
        AlbumAPI: {
          getAlbum: async () => ({
            name: 'DL Album',
            tracks: {
              items: [
                { uri: 'spotify:track:d1', name: 'One', artists: [{ name: 'A' }] },
                { uri: 'spotify:track:d2', name: 'Two', artists: [{ name: 'B' }] },
              ],
            },
          }),
        },
      },
    },
  });
  t.after(() => {
    closeDrawer();
    disposeDownloadProgress();
    delete trackDb.d1;
    delete trackDb.d2;
  });
  trackDb.d1 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 124, energy: 50 };
  trackDb.d2 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 125, energy: 55 };

  let releaseRunner;
  const batchPromise = enqueueDownloadBatch(
    [
      { uri: 'spotify:track:d1', metadata: { title: 'One', artist: 'A' } },
      { uri: 'spotify:track:d2', metadata: { title: 'Two', artist: 'B' } },
    ],
    {
      runner: async (_item, { signal, setStage }) => {
        setStage('Downloading');
        return new Promise((resolve) => {
          signal.addEventListener('abort', () => resolve('cancelled'), { once: true });
          releaseRunner = () => resolve('saved');
        });
      },
    },
  );
  await settle();

  // While drawer is closed, floating pill is visible.
  const pill = document.querySelector('.crate-dl-pill');
  assert.ok(pill);
  assert.equal(pill.hidden, false);
  assert.equal(getDownloadProgress().drawerOpen, false);

  // Opening Set Planner sets drawerOpen=true, hides floating pill, and renders footer progress + Cancel.
  await openSetPlanner([]);
  assert.equal(getDownloadProgress().drawerOpen, true);
  assert.equal(pill.hidden, true);
  const footerStatus = document.querySelector('.crate-plan__dl-status');
  assert.ok(footerStatus);
  assert.match(footerStatus.textContent, /Downloading 1 of 2 \(2 left\)/);

  // Clicking Cancel in the footer cancels active downloads.
  const cancelBtn = document
    .querySelectorAll('[data-crate-focus]')
    .find((n) => n.dataset.crateFocus === 'download-cancel');
  assert.ok(cancelBtn);
  cancelBtn.click();
  const result = await batchPromise;
  assert.equal(result.cancelled, 2);
  assert.equal(getDownloadProgress().active, false);

  // Closing drawer restores drawerOpen=false.
  closeDrawer();
  assert.equal(getDownloadProgress().drawerOpen, false);
  void releaseRunner;
});

test('builder.ts: openSetBuilder uses wrapping footer, syncs download progress, and supports Cancel', async (t) => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
  const { document } = installGlobals(t, {
    Spicetify: {
      showNotification: () => {},
      Platform: {
        History: { location: { pathname: '/album/alb-builder-dl' } },
        AlbumAPI: {
          getAlbum: async () => ({
            name: 'Builder DL Album',
            tracks: {
              items: [
                { uri: 'spotify:track:bd1', name: 'One', artists: [{ name: 'A' }] },
                { uri: 'spotify:track:bd2', name: 'Two', artists: [{ name: 'B' }] },
              ],
            },
          }),
        },
      },
    },
  });
  t.after(() => {
    closeDrawer();
    disposeDownloadProgress();
    delete trackDb.bd1;
    delete trackDb.bd2;
  });
  trackDb.bd1 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 124, energy: 50 };
  trackDb.bd2 = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 125, energy: 55 };

  const batchPromise = enqueueDownloadBatch(
    [
      { uri: 'spotify:track:bd1', metadata: { title: 'One', artist: 'A' } },
      { uri: 'spotify:track:bd2', metadata: { title: 'Two', artist: 'B' } },
    ],
    {
      runner: async (_item, { signal, setStage }) => {
        setStage('Downloading');
        return new Promise((resolve) => {
          signal.addEventListener('abort', () => resolve('cancelled'), { once: true });
        });
      },
    },
  );
  await settle();

  await openSetBuilder('spotify:track:bd1');
  assert.equal(getDownloadProgress().drawerOpen, true);
  assert.ok(
    document.querySelector('.crate-plan__foot'),
    'Set Builder footer should use .crate-plan__foot',
  );
  const footerStatus = document.querySelector('.crate-plan__dl-status');
  assert.ok(footerStatus, 'Set Builder should render inline download progress bar');
  assert.match(footerStatus.textContent, /Downloading 1 of 2 \(2 left\)/);

  const cancelBtn = document
    .querySelectorAll('[data-crate-focus]')
    .find((n) => n.dataset.crateFocus === 'download-cancel');
  assert.ok(cancelBtn);
  cancelBtn.click();
  const result = await batchPromise;
  assert.equal(result.cancelled, 2);
  assert.equal(getDownloadProgress().active, false);

  closeDrawer();
  assert.equal(getDownloadProgress().drawerOpen, false);
});

test('drawer.ts preserves scrollTop across setBody rebuilds and builder removeAt drops individual tracks', (t) => {
  const { document } = installGlobals(t);

  const drawer = openDrawer({ title: 'Scroll test' });
  drawer.bodyEl.scrollTop = 240;
  drawer.setBody(document.createElement('div'));
  assert.equal(drawer.bodyEl.scrollTop, 240, 'body scrollTop must survive DOM rebuild');
  closeDrawer();

  const mk = (id) => ({
    uri: `spotify:track:${id}`,
    id,
    title: id,
    artist: 'Artist',
    key: 9,
    mode: 0,
    camelot: '8A',
    tempo: 128,
    energy: 70,
  });
  const session = createBuilderSession(mk('seed'), [mk('seed'), mk('t2'), mk('t3')]);
  session.pick(mk('t2'));
  session.pick(mk('t3'));
  assert.equal(session.getPicked().length, 3);
  assert.equal(session.removeAt(0), null, 'seed track cannot be removed');
  const removed = session.removeAt(1);
  assert.equal(removed?.id, 't2');
  assert.deepEqual(
    session.getPicked().map((x) => x.id),
    ['seed', 't3'],
  );
});
