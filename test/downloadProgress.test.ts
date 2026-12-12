import test from 'node:test';
import assert from 'node:assert/strict';

const { CONFIG, DEFAULTS } = await import('../src/config.ts');
const { tokenCss } = await import('../src/ui/tokens.ts');
const { chooseCandidate, deliver, downloadTracks } = await import('../src/download/menu.ts');
const {
  cancelActiveDownloads,
  disposeDownloadProgress,
  enqueueDownloadBatch,
  getDownloadProgress,
  setDownloadDrawerOpen,
  subscribeDownloadProgress,
} = await import('../src/download/progress.ts');
const { default: crate } = await import('../src/main.ts');

/** Minimal zero-dep DOM shim matching workflow.test.ts for exercising pill, modal, and main.ts. */
function createDomShim() {
  class MockClassList {
    _node: any;
    _set: Set<string>;
    constructor(node: any) {
      this._node = node;
      this._set = new Set();
    }
    _syncFromString(str: string) {
      this._set = new Set(
        String(str || '')
          .split(/\s+/)
          .filter(Boolean),
      );
    }
    _syncToNode() {
      this._node._className = Array.from(this._set).join(' ');
    }
    add(...tokens: string[]) {
      for (const token of tokens) if (token) this._set.add(token);
      this._syncToNode();
    }
    remove(...tokens: string[]) {
      for (const token of tokens) this._set.delete(token);
      this._syncToNode();
    }
    contains(token: string) {
      return this._set.has(token);
    }
  }

  class MockNode {
    tagName: string;
    children: any[];
    parentNode: any;
    attributes: Map<string, string>;
    dataset: Record<string, string>;
    listeners: Map<string, Array<(...args: any[]) => void>>;
    style: any;
    _className: string;
    classList: MockClassList;
    _textContent: string;
    hidden: boolean;
    disabled: boolean;
    tabIndex: number;
    isConnected: boolean;
    id: string;
    type: string;
    nodeType: number;

    constructor(tagName: string) {
      this.tagName = String(tagName || 'DIV').toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.attributes = new Map();
      this.dataset = {};
      this.listeners = new Map();
      this.style = {
        _props: new Map(),
        setProperty(k: string, v: string) {
          this._props.set(k, v);
        },
        getPropertyValue(k: string) {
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
      this.id = '';
      this.type = '';
      this.nodeType = 1;
    }

    get className() {
      return this._className;
    }
    set className(val: string) {
      this._className = String(val || '');
      this.classList._syncFromString(this._className);
    }

    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map((c) => c.textContent).join('');
    }
    set textContent(val: any) {
      this._textContent = val == null ? '' : String(val);
      for (const child of this.children) {
        child.parentNode = null;
        child._setConnected(false);
      }
      this.children = [];
    }

    _setConnected(flag: boolean) {
      this.isConnected = flag;
      for (const child of this.children) child._setConnected(flag);
    }

    appendChild(child: any) {
      if (child.parentNode) child.remove();
      child.parentNode = this;
      this.children.push(child);
      child._setConnected(this.isConnected);
      return child;
    }

    append(...nodes: any[]) {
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

    setAttribute(name: string, value: string) {
      this.attributes.set(name, String(value));
    }

    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    }

    addEventListener(type: string, fn: any, capture: any = false) {
      const cap = typeof capture === 'object' ? Boolean(capture?.capture) : Boolean(capture);
      const key = `${type}:${cap}`;
      if (!this.listeners.has(key)) this.listeners.set(key, []);
      this.listeners.get(key)!.push(fn);
    }

    removeEventListener(type: string, fn: any, capture: any = false) {
      const cap = typeof capture === 'object' ? Boolean(capture?.capture) : Boolean(capture);
      const key = `${type}:${cap}`;
      const list = this.listeners.get(key);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    }

    dispatchEvent(event: any) {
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

      const runPhase = (capture: boolean) => {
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

    closest() {
      return null;
    }

    findAll(predicate: (n: any) => boolean, out: any[] = []) {
      if (predicate(this)) out.push(this);
      for (const child of this.children) child.findAll(predicate, out);
      return out;
    }

    querySelectorAll(selector: string) {
      if (selector.startsWith('.')) {
        const cls = selector.slice(1);
        return this.findAll((n) => n.classList.contains(cls));
      }
      return this.findAll((n) => n.tagName === selector.toUpperCase());
    }

    querySelector(selector: string) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
  }

  const head = new MockNode('head');
  head.isConnected = true;
  const body = new MockNode('body');
  body.isConnected = true;

  const doc: any = new MockNode('#document');
  doc.head = head;
  doc.body = body;
  doc.createElement = (tag: string) => new MockNode(tag);
  doc.getElementById = (id: string) =>
    head.findAll((n) => n.id === id)[0] ?? body.findAll((n) => n.id === id)[0] ?? null;
  doc.querySelectorAll = (sel: string) => body.querySelectorAll(sel);
  doc.querySelector = (sel: string) => body.querySelector(sel);

  return { document: doc, head, body, MockNode };
}

function installGlobals(t: any, overrides: any = {}) {
  const prev = {
    document: globalThis.document,
    window: globalThis.window,
    Spicetify: (globalThis as any).Spicetify,
    fetch: globalThis.fetch,
    IntersectionObserver: globalThis.IntersectionObserver,
    MutationObserver: globalThis.MutationObserver,
    Node: globalThis.Node,
  };
  const prevConfig = { ...CONFIG };

  const shim = createDomShim();
  (globalThis as any).document = shim.document;
  (globalThis as any).window = {
    open: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
    ...(overrides.window || {}),
  };
  if (overrides.Spicetify !== undefined) {
    (globalThis as any).Spicetify = overrides.Spicetify;
  }
  if (overrides.IntersectionObserver !== undefined) {
    (globalThis as any).IntersectionObserver = overrides.IntersectionObserver;
  }
  if (overrides.MutationObserver !== undefined) {
    (globalThis as any).MutationObserver = overrides.MutationObserver;
  }
  if (overrides.Node !== undefined) {
    (globalThis as any).Node = overrides.Node;
  }

  t.after(() => {
    disposeDownloadProgress();
    (globalThis as any).document = prev.document;
    (globalThis as any).window = prev.window;
    (globalThis as any).Spicetify = prev.Spicetify;
    globalThis.fetch = prev.fetch;
    (globalThis as any).IntersectionObserver = prev.IntersectionObserver;
    (globalThis as any).MutationObserver = prev.MutationObserver;
    (globalThis as any).Node = prev.Node;
    for (const key of Object.keys(CONFIG)) delete (CONFIG as any)[key];
    Object.assign(CONFIG, DEFAULTS, prevConfig);
  });

  return shim;
}

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: any) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('tokens.ts exports --crate-pill-bottom and --crate-z-pill', () => {
  const css = tokenCss();
  assert.match(css, /--crate-pill-bottom:\s*96px;/);
  assert.match(css, /--crate-z-pill:\s*2147482850;/);
});

test('progress.ts tracks done/remaining/total, deduplicates mid-run batches, resolves each batch with its own counts, and resets from idle', async (t) => {
  const { body } = installGlobals(t);

  const gates = new Map<string, ReturnType<typeof deferred<'saved' | 'skipped'>>>();
  const seenSnapshots: any[] = [];
  const unsubscribe = subscribeDownloadProgress((snap) => seenSnapshots.push(snap));
  t.after(() => unsubscribe());

  const runner = async (item: any, ctx: any) => {
    ctx.setStage('Downloading');
    const gate = deferred<'saved' | 'skipped'>();
    gates.set(item.uri, gate);
    return gate.promise;
  };

  const batch1Promise = enqueueDownloadBatch(
    [
      { uri: 'spotify:track:a1', metadata: { title: 'Track A', artist: 'Artist 1' } },
      { uri: 'spotify:track:b2', metadata: { title: 'Track B', artist: 'Artist 2' } },
    ],
    { runner },
  );

  // Wait a microtask so track a1 starts running.
  await Promise.resolve();
  assert.ok(gates.has('spotify:track:a1'));

  let snap = getDownloadProgress();
  assert.equal(snap.active, true);
  assert.equal(snap.done, 0);
  assert.equal(snap.remaining, 2);
  assert.equal(snap.total, 2);
  assert.equal(snap.currentUri, 'spotify:track:a1');
  assert.equal(snap.stage, 'Downloading');

  // Floating pill is mounted on document.body with required ARIA & children.
  const pill = body.querySelector('.crate-dl-pill');
  assert.ok(pill, 'pill should mount on document.body');
  assert.equal(pill.getAttribute('role'), 'status');
  assert.equal(pill.getAttribute('aria-live'), 'polite');
  assert.equal(pill.hidden, false);
  assert.ok(pill.querySelector('.crate-dl-pill__body'));
  assert.ok(pill.querySelector('.crate-dl-pill__counts'));
  assert.ok(pill.querySelector('.crate-dl-pill__detail'));
  assert.ok(pill.querySelector('.crate-dl-pill__cancel'));

  // Mid-run batch appending: a1 (active) and b2 (pending) must be deduplicated, c3 appended.
  const batch2Promise = enqueueDownloadBatch(
    [
      { uri: 'spotify:track:a1', metadata: { title: 'Track A' } },
      { uri: 'spotify:track:b2', metadata: { title: 'Track B' } },
      { uri: 'spotify:track:c3', metadata: { title: 'Track C' } },
    ],
    { runner },
  );

  snap = getDownloadProgress();
  assert.equal(snap.total, 3);
  assert.equal(snap.remaining, 3);
  assert.equal(snap.done, 0);

  // Finish a1 -> saved, then b2 -> skipped.
  gates.get('spotify:track:a1')!.resolve('saved');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(getDownloadProgress().done, 1);
  assert.equal(getDownloadProgress().remaining, 2);

  gates.get('spotify:track:b2')!.resolve('skipped');
  const batch1Result = await batch1Promise;
  assert.deepEqual(batch1Result, { saved: 1, skipped: 1, failed: 0, cancelled: 0, total: 2 });

  // Batch 1 resolved while Batch 2 (c3) is still active!
  assert.equal(getDownloadProgress().active, true);
  assert.equal(getDownloadProgress().currentUri, 'spotify:track:c3');
  assert.equal(getDownloadProgress().done, 2);
  assert.equal(getDownloadProgress().remaining, 1);

  gates.get('spotify:track:c3')!.resolve('saved');
  const batch2Result = await batch2Promise;
  assert.deepEqual(batch2Result, { saved: 1, skipped: 0, failed: 0, cancelled: 0, total: 1 });

  snap = getDownloadProgress();
  assert.equal(snap.active, false);
  assert.equal(snap.done, 3);
  assert.equal(snap.remaining, 0);
  assert.equal(snap.total, 3);
  assert.equal(snap.saved, 2);
  assert.equal(snap.skipped, 1);
  assert.equal(snap.stage, 'Completed');
  assert.ok(seenSnapshots.length >= 4);

  // Starting a new batch after idle resets session counters.
  const batch3Result = await enqueueDownloadBatch(
    [{ uri: 'spotify:track:d4', metadata: { title: 'Track D' } }],
    { runner: async () => 'saved' },
  );
  assert.deepEqual(batch3Result, { saved: 1, skipped: 0, failed: 0, cancelled: 0, total: 1 });
  snap = getDownloadProgress();
  assert.equal(snap.total, 1);
  assert.equal(snap.done, 1);
  assert.equal(snap.saved, 1);
  assert.equal(snap.skipped, 0);
});

test('menu.ts suppresses per-track toasts when total > 1, keeps single-track toasts, warnings, and summary, and reports live stages', async (t) => {
  const notifications: Array<{ msg: string; isError: boolean }> = [];
  installGlobals(t, {
    Spicetify: {
      showNotification: (msg: string, isError: boolean) => notifications.push({ msg, isError }),
      PopupModal: { display: () => {}, hide: () => {} },
    },
  });

  CONFIG.endpoint = 'https://bridge.example.ts.net:8446';
  CONFIG.token = 'tok';
  CONFIG.downloadFormat = 'flac';
  CONFIG.saveToDevice = true;

  const stages: string[] = [];
  const unsub = subscribeDownloadProgress((s) => {
    if (stages[stages.length - 1] !== s.stage) stages.push(s.stage);
  });
  t.after(() => unsub());

  // 1. Single-track download (total === 1): per-track Queued and Saved toasts MUST appear.
  let pollCount = 0;
  globalThis.fetch = (async (url: string, init?: any) => {
    if (init?.method === 'POST' && url.endsWith('/jobs')) {
      return { ok: true, status: 202, json: async () => ({ id: 'single1', status: 'queued' }) };
    }
    if (url.endsWith('/jobs/single1')) {
      pollCount += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'single1',
          status: 'downloaded',
          saved_locally: true,
          file: '/music/Solo.flac',
          track: { title: 'Solo' },
        }),
      };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }) as any;

  await downloadTracks(['spotify:track:solo111'], { loadFolderFn: async () => null });
  assert.ok(
    notifications.some((n) => /Queued download/.test(n.msg)),
    'single-track download should show Queued toast',
  );
  assert.ok(
    notifications.some((n) => /Saved Solo\.flac/.test(n.msg)),
    'single-track download should show Saved toast',
  );
  assert.ok(pollCount >= 1);

  // 2. Multi-track download (total === 2): quiet mode suppresses per-track Queued/Ready/Saved,
  //    keeps warnings and final summary, and transitions through Queued -> Downloading ->
  //    Waiting for version choice -> Saving to folder -> Completed.
  notifications.length = 0;
  stages.length = 0;
  let postIdx = 0;
  let j1Polls = 0;

  globalThis.fetch = (async (url: string, init?: any) => {
    if (init?.method === 'POST' && url.endsWith('/jobs')) {
      postIdx += 1;
      return { ok: true, status: 202, json: async () => ({ id: `m${postIdx}`, status: 'queued' }) };
    }
    if (url.endsWith('/jobs/m1')) {
      j1Polls += 1;
      if (j1Polls === 1) {
        return { ok: true, status: 200, json: async () => ({ id: 'm1', status: 'running' }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'm1',
          status: 'needs_selection',
          candidates: [{ id: 777, title: 'Club Mix', duration_seconds: 240 }],
        }),
      };
    }
    if (url.endsWith('/jobs/m2')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'm2',
          status: 'downloaded',
          file: '/srv/Club Mix.flac',
          track: { title: 'Club Mix' },
          warnings: ['Duration differs by +12s'],
        }),
      };
    }
    if (url.endsWith('/jobs/m3')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'm3',
          status: 'exists',
          saved_locally: true,
          file: '/music/Second.flac',
          track: { title: 'Second' },
        }),
      };
    }
    if (url.includes('/files/')) {
      return { ok: true, status: 200, blob: async () => 'BYTES' };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }) as any;

  // Use a short poll interval? waitForJob polls every 2000ms by default, so instead return
  // needs_selection on m1 directly or wait? Actually waitForJob's first poll returns 'running' and
  // sleeps 2000ms before second poll. Let's make m1 return needs_selection immediately and test
  // 'Downloading' via a separate fast test or let it wait 10ms? Wait: waitForJob default is 2000ms,
  // let's keep tests fast by making m1 return needs_selection immediately and verifying 'Downloading'
  // in progress.ts / mock! Let's actually use mock timers or let m1 return needs_selection directly:
  j1Polls = 1;

  const folder = { name: 'USB' };
  const result = await downloadTracks(['spotify:track:multi1', 'spotify:track:multi2'], {
    loadFolderFn: async () => folder,
    ensureWritableFn: async () => true,
    chooseCandidateFn: async (job: any) => job.candidates[0].id,
    deliverOpts: {
      ensureWritableFn: async () => true,
      hasFileInFolderFn: async () => false,
      writeIntoFolderFn: async () => {},
    },
  });

  assert.deepEqual(result, { saved: 1, skipped: 1, failed: 0, cancelled: 0, total: 2 });
  assert.ok(
    !notifications.some((n) => /Queued download/.test(n.msg)),
    'multi-track batch must suppress per-track Queued toasts',
  );
  assert.ok(
    !notifications.some((n) => /^Saved |^Ready:|^Already in your folder:/.test(n.msg)),
    'multi-track batch must suppress per-track Ready/Saved/Skipped toasts',
  );
  assert.ok(
    notifications.some((n) => n.isError && /Duration differs/.test(n.msg)),
    'warnings must still be shown in quiet mode',
  );
  assert.ok(
    notifications.some((n) => /Downloads: 1 saved, 1 skipped \(2 total\)/.test(n.msg)),
    'final summary toast must still be shown',
  );
  assert.ok(stages.includes('Queued'));
  assert.ok(stages.includes('Waiting for version choice'));
  assert.ok(stages.includes('Saving to folder'));
  assert.ok(stages.includes('Completed'));
});

test('deliver() rethrows AbortError in both catch blocks without browser/blob fallthrough or error toast', async (t) => {
  installGlobals(t);

  const job = {
    id: 'abort-job',
    file: '/srv/Track.flac',
    download_url: 'https://bridge.example/files/abort-job?sig=1',
  };

  // Case 1: Abort during chosen-folder fetchFileFn must NOT fall through to browser or blob.
  const controller1 = new AbortController();
  controller1.abort(new DOMException('Aborted', 'AbortError'));
  let browserOpened = 0;
  let blobSaved = 0;
  const toasts1: any[] = [];

  await assert.rejects(
    () =>
      deliver(job, {
        folder: { name: 'Crate' },
        openInBrowser: true,
        signal: controller1.signal,
        ensureWritableFn: async () => true,
        hasFileInFolderFn: async () => false,
        fetchFileFn: async () => {
          throw new DOMException('Aborted', 'AbortError');
        },
        openUrlFn: () => {
          browserOpened += 1;
          return {};
        },
        saveBlobFn: () => {
          blobSaved += 1;
        },
        notifyFn: (msg: string, isErr: boolean) => toasts1.push({ msg, isErr }),
      }),
    (err: any) => err?.name === 'AbortError',
  );
  assert.equal(browserOpened, 0, 'AbortError must not fall through to openUrlFn');
  assert.equal(blobSaved, 0, 'AbortError must not fall through to saveBlobFn');
  assert.equal(toasts1.length, 0, 'AbortError must not emit bridge-only error toast');

  // Case 2: Abort during blob-fallback fetchFileFn must rethrow without "Kept on the bridge only".
  const controller2 = new AbortController();
  controller2.abort(new DOMException('Aborted', 'AbortError'));
  const toasts2: any[] = [];

  await assert.rejects(
    () =>
      deliver(job, {
        folder: null,
        openInBrowser: false,
        signal: controller2.signal,
        fetchFileFn: async () => {
          throw new DOMException('Aborted', 'AbortError');
        },
        saveBlobFn: () => {
          blobSaved += 1;
        },
        notifyFn: (msg: string, isErr: boolean) => toasts2.push({ msg, isErr }),
      }),
    (err: any) => err?.name === 'AbortError',
  );
  assert.equal(blobSaved, 0);
  assert.equal(toasts2.length, 0, 'AbortError in blob fallback must not emit bridge-only toast');
});

test('chooseCandidate() aborts cleanly on signal and pill Cancel triggers un-aborted deleteJob and clears remaining queue', async (t) => {
  const { body } = installGlobals(t, {
    Spicetify: {
      showNotification: () => {},
      PopupModal: {
        display: () => {
          modalDisplays += 1;
        },
        hide: () => {
          modalHides += 1;
        },
      },
    },
  });

  let modalDisplays = 0;
  let modalHides = 0;

  // 1. Direct chooseCandidate abort test.
  const directController = new AbortController();
  const directPromise = chooseCandidate(
    { candidates: [{ id: 101, title: 'Direct Track', duration_seconds: 180 }] },
    { expectedDurationMs: 180000, signal: directController.signal },
  );
  assert.equal(modalDisplays, 1);
  directController.abort();
  assert.equal(await directPromise, null);
  assert.equal(modalHides, 1);

  // 2. End-to-end 3-track downloadTracks cancelled via pill Cancel button during track 2's modal.
  CONFIG.endpoint = 'https://bridge.example.ts.net:8446';
  CONFIG.token = 'tok';
  CONFIG.downloadFormat = 'flac';
  CONFIG.saveToDevice = false;

  const postedUrls: string[] = [];
  const deleteCalls: Array<{ url: string; aborted: boolean }> = [];
  const modalShown = deferred<void>();

  globalThis.fetch = (async (url: string, init?: any) => {
    if (init?.method === 'POST' && url.endsWith('/jobs')) {
      const parsed = JSON.parse(init.body);
      postedUrls.push(parsed.url);
      const id = `job${postedUrls.length}`;
      return { ok: true, status: 202, json: async () => ({ id, status: 'queued' }) };
    }
    if (init?.method === 'DELETE' && url.includes('/jobs/')) {
      deleteCalls.push({ url, aborted: Boolean(init?.signal?.aborted) });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
    if (url.endsWith('/jobs/job1')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'job1',
          status: 'downloaded',
          saved_locally: true,
          file: '/music/One.flac',
          track: { title: 'One' },
        }),
      };
    }
    if (url.endsWith('/jobs/job2')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'job2',
          status: 'needs_selection',
          candidates: [{ id: 202, title: 'Two (Mix)', duration_seconds: 210 }],
        }),
      };
    }
    throw new Error(`Unexpected fetch: ${init?.method || 'GET'} ${url}`);
  }) as any;

  const batchPromise = downloadTracks(
    ['spotify:track:one111', 'spotify:track:two222', 'spotify:track:three333'],
    {
      loadFolderFn: async () => null,
      chooseCandidateFn: (job: any, opts: any) => {
        modalShown.resolve();
        return chooseCandidate(job, opts);
      },
    },
  );

  await modalShown.promise;
  assert.equal(getDownloadProgress().stage, 'Waiting for version choice');

  const cancelBtn = body.querySelector('.crate-dl-pill__cancel');
  assert.ok(cancelBtn, 'pill cancel button should be mounted');
  cancelBtn.click();

  const summary = await batchPromise;
  assert.deepEqual(summary, { saved: 1, skipped: 0, failed: 0, cancelled: 2, total: 3 });
  assert.equal(postedUrls.length, 2, 'third track must never be started after Cancel');
  assert.equal(deleteCalls.length, 1, 'in-flight job2 should receive a best-effort DELETE');
  assert.ok(deleteCalls[0].url.endsWith('/jobs/job2'), 'deleteJob should not pass delete_file=1');
  assert.equal(deleteCalls[0].aborted, false, 'deleteJob must NOT use the aborted signal');
  assert.equal(getDownloadProgress().active, false);
  assert.equal(getDownloadProgress().stage, 'Cancelled');
  assert.equal(getDownloadProgress().remaining, 0);
});

test('pill hides while drawerOpen === true and auto-hides after completion', async (t) => {
  const { body } = installGlobals(t);

  const gate = deferred<'saved' | 'failed'>();
  const runPromise = enqueueDownloadBatch(
    [{ uri: 'spotify:track:vis1', metadata: { title: 'Visible Track' } }],
    {
      runner: () => gate.promise,
      autoHideMs: 30,
      failedAutoHideMs: 80,
    },
  );

  await Promise.resolve();
  const pill = body.querySelector('.crate-dl-pill');
  assert.ok(pill);
  assert.equal(pill.hidden, false);

  setDownloadDrawerOpen(true);
  assert.equal(pill.hidden, true, 'pill must hide while Set Planner drawer is open');

  setDownloadDrawerOpen(false);
  assert.equal(pill.hidden, false, 'pill must reappear when drawer closes during active download');

  gate.resolve('saved');
  await runPromise;
  assert.equal(pill.hidden, false, 'pill remains visible briefly after completion');

  await new Promise((r) => setTimeout(r, 60));
  assert.equal(pill.hidden, true, 'pill must auto-hide after completion timer');
  assert.equal(getDownloadProgress().stage, 'Idle');

  // Verify failed > 0 uses the longer failedAutoHideMs window.
  await enqueueDownloadBatch([{ uri: 'spotify:track:fail1', metadata: { title: 'Broken' } }], {
    runner: async () => 'failed',
    autoHideMs: 25,
    failedAutoHideMs: 120,
  });
  assert.equal(pill.hidden, false);
  await new Promise((r) => setTimeout(r, 55));
  assert.equal(pill.hidden, false, 'pill must stay visible past normal autoHideMs when failed > 0');
  await new Promise((r) => setTimeout(r, 95));
  assert.equal(pill.hidden, true, 'pill must auto-hide after failedAutoHideMs');
});

test('cancelActiveDownloads aborts in-flight waitForJob and issues un-aborted deleteJob', async (t) => {
  installGlobals(t, {
    Spicetify: {
      showNotification: () => {},
      PopupModal: { display: () => {}, hide: () => {} },
    },
  });

  CONFIG.endpoint = 'https://bridge.example.ts.net:8446';
  CONFIG.token = 'tok';
  CONFIG.downloadFormat = 'flac';
  CONFIG.saveToDevice = false;

  const runningSeen = deferred<void>();
  const deleteCalls: Array<{ url: string; aborted: boolean }> = [];

  globalThis.fetch = (async (url: string, init?: any) => {
    if (init?.method === 'POST' && url.endsWith('/jobs')) {
      return { ok: true, status: 202, json: async () => ({ id: 'inflight99', status: 'queued' }) };
    }
    if (init?.method === 'DELETE' && url.includes('/jobs/')) {
      deleteCalls.push({ url, aborted: Boolean(init?.signal?.aborted) });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
    if (url.endsWith('/jobs/inflight99')) {
      runningSeen.resolve();
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 'inflight99', status: 'running' }),
      };
    }
    throw new Error(`Unexpected fetch: ${init?.method || 'GET'} ${url}`);
  }) as any;

  const batchPromise = downloadTracks(['spotify:track:run1', 'spotify:track:run2'], {
    loadFolderFn: async () => null,
  });

  await runningSeen.promise;
  // Let waitForJob process the 'running' payload and enter abortableSleep.
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(getDownloadProgress().stage, 'Downloading');

  cancelActiveDownloads();
  const res = await batchPromise;

  assert.deepEqual(res, { saved: 0, skipped: 0, failed: 0, cancelled: 2, total: 2 });
  assert.equal(deleteCalls.length, 1);
  assert.ok(deleteCalls[0].url.endsWith('/jobs/inflight99'));
  assert.equal(
    deleteCalls[0].aborted,
    false,
    'deleteJob during waitForJob abort must not be aborted',
  );
});

test('window.__crateDispose removes the floating pill DOM and resets progress state', async (t) => {
  const { body } = installGlobals(t, {
    Node: { ELEMENT_NODE: 1 },
    IntersectionObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    Spicetify: {
      showNotification: () => {},
      Platform: {
        History: { listen: () => () => {} },
        ProductStateAPI: { productStateApi: { getValues: async () => ({}) } },
      },
      Menu: {
        Item: class {
          register() {}
          deregister() {}
        },
      },
      ContextMenu: {
        Item: class {
          register() {}
          deregister() {}
        },
      },
      Player: {
        data: null,
        addEventListener: () => {},
        removeEventListener: () => {},
      },
      SVGIcons: { download: '', queue: '' },
    },
  });

  await crate();
  assert.equal(typeof (globalThis.window as any).__crateDispose, 'function');

  const gate = deferred<'saved'>();
  const pending = enqueueDownloadBatch(
    [{ uri: 'spotify:track:disp1', metadata: { title: 'Dispose Me' } }],
    {
      runner: (_item, { signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
          gate.promise.then(resolve, reject);
        }),
    },
  );

  await Promise.resolve();
  assert.ok(body.querySelector('.crate-dl-pill'), 'pill should be mounted before dispose');

  (globalThis.window as any).__crateDispose();

  assert.equal(
    body.querySelector('.crate-dl-pill'),
    null,
    'window.__crateDispose must remove .crate-dl-pill from document.body',
  );
  assert.equal(getDownloadProgress().active, false);
  assert.equal(getDownloadProgress().stage, 'Idle');

  // Pending promise should settle cleanly without resurrecting the pill.
  const res = await pending;
  assert.equal(res.cancelled, 1);
  assert.equal(body.querySelector('.crate-dl-pill'), null);
});
