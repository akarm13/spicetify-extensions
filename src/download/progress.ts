/**
 * Observable appendable download queue and floating status pill.
 *
 * Safe to import in Node.js without a DOM: every `document` access is guarded behind
 * `typeof document !== 'undefined' && document?.body`.
 */

export type DownloadStage =
  | 'Idle'
  | 'Queued'
  | 'Downloading'
  | 'Waiting for version choice'
  | 'Saving to folder'
  | 'Completed'
  | 'Cancelled';

export type DownloadOutcome = 'saved' | 'skipped' | 'failed' | 'cancelled';

export interface DownloadProgressSnapshot {
  active: boolean;
  done: number;
  remaining: number;
  total: number;
  saved: number;
  skipped: number;
  failed: number;
  cancelled: number;
  currentUri: string | null;
  currentTitle: string;
  stage: DownloadStage;
  drawerOpen: boolean;
}

export interface DownloadBatchResult {
  saved: number;
  skipped: number;
  failed: number;
  cancelled: number;
  total: number;
}

export interface DownloadQueueItem {
  uri: string;
  metadata?: any;
  format?: string;
  folder?: any;
  chooseCandidateFn?: any;
  deliverOpts?: any;
}

export interface DownloadRunnerContext {
  signal: AbortSignal;
  quiet: boolean;
  getBatchTotal: () => number;
  setStage: (stage: DownloadStage) => void;
  setTitle: (title: string) => void;
}

export interface EnqueueDownloadBatchOptions {
  runner: (item: DownloadQueueItem, ctx: DownloadRunnerContext) => Promise<DownloadOutcome>;
  signal?: AbortSignal;
  onProgress?: (event: any) => void;
  onSummary?: (result: DownloadBatchResult) => void;
  autoHideMs?: number;
  failedAutoHideMs?: number;
}

interface BatchRecord {
  total: number;
  done: number;
  saved: number;
  skipped: number;
  failed: number;
  cancelled: number;
  runner: EnqueueDownloadBatchOptions['runner'];
  signal?: AbortSignal;
  onProgress?: (event: any) => void;
  onSummary?: (result: DownloadBatchResult) => void;
  autoHideMs: number;
  failedAutoHideMs: number;
  settled: boolean;
  resolve: (result: DownloadBatchResult) => void;
}

interface QueuedEntry {
  item: DownloadQueueItem;
  batch: BatchRecord;
  indexInBatch: number;
}

const DEFAULT_AUTO_HIDE_MS = 4000;
const DEFAULT_FAILED_AUTO_HIDE_MS = 8000;

function createInitialState(): DownloadProgressSnapshot {
  return {
    active: false,
    done: 0,
    remaining: 0,
    total: 0,
    saved: 0,
    skipped: 0,
    failed: 0,
    cancelled: 0,
    currentUri: null,
    currentTitle: '',
    stage: 'Idle',
    drawerOpen: false,
  };
}

let state: DownloadProgressSnapshot = createInitialState();
const pendingQueue: QueuedEntry[] = [];
const listeners = new Set<(snapshot: DownloadProgressSnapshot) => void>();

let draining = false;
let sessionGeneration = 0;
let sessionController: AbortController | null = null;
let sessionCancelled = false;
let lastSummaryFn: ((result: DownloadBatchResult) => void) | null = null;
let lastAutoHideMs = DEFAULT_AUTO_HIDE_MS;
let lastFailedAutoHideMs = DEFAULT_FAILED_AUTO_HIDE_MS;
let autoHideTimer: ReturnType<typeof setTimeout> | null = null;
let pillVisibleWhileIdle = false;

let pillEl: HTMLElement | null = null;
let countsEl: HTMLElement | null = null;
let detailEl: HTMLElement | null = null;
let cancelBtnEl: HTMLButtonElement | null = null;

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('Aborted', 'AbortError');
  }
  const err = new Error('Aborted');
  err.name = 'AbortError';
  return err;
}

function isAbortError(error: any, signal?: AbortSignal | null): boolean {
  return error?.name === 'AbortError' || Boolean(signal?.aborted);
}

function combineSignals(
  sessionSignal: AbortSignal | null,
  callerSignal?: AbortSignal | null,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const signals = [sessionSignal, callerSignal].filter(Boolean) as AbortSignal[];
  const onAbort = (source: AbortSignal) => {
    if (!controller.signal.aborted) {
      controller.abort(source.reason ?? createAbortError());
    }
  };
  const bound: Array<{ source: AbortSignal; handler: () => void }> = [];

  for (const source of signals) {
    if (source.aborted) {
      onAbort(source);
      return { signal: controller.signal, cleanup: () => {} };
    }
    const handler = () => onAbort(source);
    source.addEventListener('abort', handler, { once: true });
    bound.push({ source, handler });
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      for (const { source, handler } of bound) {
        source.removeEventListener('abort', handler);
      }
    },
  };
}

function titleFromItem(item: DownloadQueueItem): string {
  const title = item?.metadata?.title;
  const artist = item?.metadata?.artist;
  if (title && artist) return `${title} — ${artist}`;
  if (title) return String(title);
  if (artist) return String(artist);
  return '';
}

function summaryText(counts: {
  saved: number;
  skipped: number;
  failed: number;
  cancelled: number;
}): string {
  const parts = [`${counts.saved} saved`];
  if (counts.skipped > 0) parts.push(`${counts.skipped} skipped`);
  if (counts.cancelled > 0) parts.push(`${counts.cancelled} cancelled`);
  if (counts.failed > 0) parts.push(`${counts.failed} failed`);
  return parts.join(', ');
}

function clearAutoHideTimer() {
  if (autoHideTimer !== null) {
    clearTimeout(autoHideTimer);
    autoHideTimer = null;
  }
}

function hasDom(): boolean {
  return typeof document !== 'undefined' && Boolean(document?.body);
}

function ensurePill(): HTMLElement | null {
  if (!hasDom()) return null;

  if (pillEl && pillEl.parentNode === document.body) {
    return pillEl;
  }

  if (pillEl) {
    try {
      pillEl.remove();
    } catch {}
  }

  const root = document.createElement('div');
  root.className = 'crate-dl-pill';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  root.hidden = true;

  const body = document.createElement('div');
  body.className = 'crate-dl-pill__body';

  const counts = document.createElement('span');
  counts.className = 'crate-dl-pill__counts';

  const detail = document.createElement('span');
  detail.className = 'crate-dl-pill__detail';

  body.appendChild(counts);
  body.appendChild(detail);

  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'crate-btn crate-btn--ghost crate-btn--small crate-dl-pill__cancel';
  cancel.textContent = 'Cancel';
  cancel.addEventListener('click', () => {
    cancelActiveDownloads();
  });

  root.appendChild(body);
  root.appendChild(cancel);
  document.body.appendChild(root);

  pillEl = root;
  countsEl = counts;
  detailEl = detail;
  cancelBtnEl = cancel;
  return pillEl;
}

function syncPill() {
  if (!hasDom()) return;

  const shouldShow =
    !state.drawerOpen &&
    (state.active ||
      (pillVisibleWhileIdle && (state.stage === 'Completed' || state.stage === 'Cancelled')));

  // Don't mount the pill while idle and nothing has ever been shown.
  if (!shouldShow && !pillEl) return;

  const pill = ensurePill();
  if (!pill || !countsEl || !detailEl || !cancelBtnEl) return;

  if (state.active) {
    const currentIndex = Math.min(state.done + 1, Math.max(1, state.total));
    countsEl.textContent = `Downloading ${currentIndex} of ${state.total} (${state.remaining} left)`;
    detailEl.textContent = state.currentTitle
      ? `${state.stage} · ${state.currentTitle}`
      : state.stage;
    cancelBtnEl.hidden = false;
    cancelBtnEl.disabled = false;
  } else if (state.stage === 'Cancelled') {
    countsEl.textContent =
      state.saved > 0 ? `Downloads cancelled (${state.saved} saved)` : 'Downloads cancelled';
    detailEl.textContent = summaryText(state);
    cancelBtnEl.hidden = true;
  } else if (state.stage === 'Completed') {
    countsEl.textContent = `Downloads complete (${state.done} of ${state.total})`;
    detailEl.textContent = summaryText(state);
    cancelBtnEl.hidden = true;
  } else {
    countsEl.textContent = '';
    detailEl.textContent = '';
    cancelBtnEl.hidden = true;
  }

  pill.hidden = !shouldShow;
  if (shouldShow) {
    try {
      const bar =
        document.querySelector?.('[data-testid="now-playing-bar"]') ??
        document.querySelector?.('footer');
      const barHeight = bar?.getBoundingClientRect?.()?.height ?? 0;
      if (barHeight > 0) {
        pill.style.bottom = `${Math.max(96, Math.round(barHeight) + 12)}px`;
      }
    } catch {
      // Fall back to --crate-pill-bottom token.
    }
  }
}

function emit() {
  syncPill();
  const snapshot = getDownloadProgress();
  for (const listener of Array.from(listeners)) {
    try {
      listener(snapshot);
    } catch {}
  }
}

function scheduleAutoHide() {
  clearAutoHideTimer();
  pillVisibleWhileIdle = true;
  const delay = state.failed > 0 ? lastFailedAutoHideMs : lastAutoHideMs;
  autoHideTimer = setTimeout(() => {
    autoHideTimer = null;
    pillVisibleWhileIdle = false;
    if (!state.active) {
      state.stage = 'Idle';
      emit();
    }
  }, delay);
  if (typeof (autoHideTimer as any)?.unref === 'function') {
    (autoHideTimer as any).unref();
  }
}

function resolveBatchIfDone(batch: BatchRecord) {
  if (batch.settled || batch.done < batch.total) return;
  batch.settled = true;
  batch.resolve({
    saved: batch.saved,
    skipped: batch.skipped,
    failed: batch.failed,
    cancelled: batch.cancelled,
    total: batch.total,
  });
}

function recordBatchOutcome(batch: BatchRecord, outcome: DownloadOutcome) {
  if (outcome === 'saved') batch.saved += 1;
  else if (outcome === 'skipped') batch.skipped += 1;
  else if (outcome === 'cancelled') batch.cancelled += 1;
  else batch.failed += 1;
  batch.done += 1;
}

function recordOutcome(batch: BatchRecord, outcome: DownloadOutcome) {
  if (outcome === 'saved') state.saved += 1;
  else if (outcome === 'skipped') state.skipped += 1;
  else if (outcome === 'cancelled') state.cancelled += 1;
  else state.failed += 1;
  state.done += 1;
  state.remaining = Math.max(0, state.total - state.done);
  recordBatchOutcome(batch, outcome);
}

function finalizeSession() {
  const wasCancelled = sessionCancelled;
  const summarySnapshot: DownloadBatchResult = {
    saved: state.saved,
    skipped: state.skipped,
    failed: state.failed,
    cancelled: state.cancelled,
    total: state.total,
  };
  const summaryFn = lastSummaryFn;

  state.active = false;
  state.currentUri = null;
  state.currentTitle = '';
  state.remaining = 0;
  state.stage = wasCancelled ? 'Cancelled' : 'Completed';
  sessionController = null;
  sessionCancelled = false;
  lastSummaryFn = null;

  scheduleAutoHide();
  emit();

  if (summaryFn && summarySnapshot.total > 1) {
    try {
      summaryFn(summarySnapshot);
    } catch {}
  }
}

async function drainQueue() {
  if (draining) return;
  draining = true;
  const myGen = sessionGeneration;

  try {
    while (pendingQueue.length > 0 && myGen === sessionGeneration) {
      const entry = pendingQueue.shift()!;
      const { item, batch, indexInBatch } = entry;

      if (sessionCancelled || sessionController?.signal.aborted || batch.signal?.aborted) {
        recordOutcome(batch, 'cancelled');
        if (pendingQueue.length === 0) {
          finalizeSession();
        } else {
          emit();
        }
        resolveBatchIfDone(batch);
        continue;
      }

      state.currentUri = item.uri;
      state.currentTitle = titleFromItem(item);
      state.stage = 'Queued';
      emit();

      batch.onProgress?.({
        index: indexInBatch,
        done: batch.done,
        total: batch.total,
        uri: item.uri,
        status: 'running',
        saved: batch.saved,
        skipped: batch.skipped,
        failed: batch.failed,
        cancelled: batch.cancelled,
      });

      const { signal: itemSignal, cleanup } = combineSignals(
        sessionController?.signal ?? null,
        batch.signal ?? null,
      );

      let outcome: DownloadOutcome = 'failed';
      try {
        outcome = await batch.runner(item, {
          signal: itemSignal,
          quiet: state.total > 1,
          getBatchTotal: () => state.total,
          setStage: (nextStage: DownloadStage) => {
            if (
              myGen === sessionGeneration &&
              state.active &&
              state.currentUri === item.uri &&
              state.stage !== nextStage
            ) {
              state.stage = nextStage;
              emit();
            }
          },
          setTitle: (nextTitle: string) => {
            if (
              myGen === sessionGeneration &&
              state.active &&
              state.currentUri === item.uri &&
              nextTitle
            ) {
              state.currentTitle = nextTitle;
              emit();
            }
          },
        });
      } catch (error) {
        if (isAbortError(error, itemSignal)) {
          outcome = 'cancelled';
        } else {
          outcome = 'failed';
        }
      } finally {
        cleanup();
      }

      if (myGen !== sessionGeneration) {
        recordBatchOutcome(batch, 'cancelled');
        resolveBatchIfDone(batch);
        return;
      }

      recordOutcome(batch, outcome);

      batch.onProgress?.({
        index: indexInBatch,
        done: batch.done,
        total: batch.total,
        uri: item.uri,
        status: 'done',
        saved: batch.saved,
        skipped: batch.skipped,
        failed: batch.failed,
        cancelled: batch.cancelled,
      });

      // If this batch's own caller signal aborted, cancel any remaining pending items for it.
      if (batch.signal?.aborted && !sessionCancelled) {
        for (let i = pendingQueue.length - 1; i >= 0; i -= 1) {
          if (pendingQueue[i].batch === batch) {
            pendingQueue.splice(i, 1);
            recordOutcome(batch, 'cancelled');
          }
        }
      }

      if (pendingQueue.length === 0) {
        finalizeSession();
      } else {
        emit();
      }

      resolveBatchIfDone(batch);
    }
  } finally {
    draining = false;
    // In case a new batch was enqueued synchronously during a callback on the last iteration.
    if (pendingQueue.length > 0) {
      void drainQueue();
    }
  }
}

export function getDownloadProgress(): DownloadProgressSnapshot {
  return { ...state };
}

export function subscribeDownloadProgress(
  listener: (snapshot: DownloadProgressSnapshot) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setDownloadDrawerOpen(open: boolean) {
  const next = Boolean(open);
  if (state.drawerOpen === next) {
    syncPill();
    return;
  }
  state.drawerOpen = next;
  emit();
}

export function enqueueDownloadBatch(
  items: DownloadQueueItem[],
  {
    runner,
    signal,
    onProgress,
    onSummary,
    autoHideMs = DEFAULT_AUTO_HIDE_MS,
    failedAutoHideMs = DEFAULT_FAILED_AUTO_HIDE_MS,
  }: EnqueueDownloadBatchOptions,
): Promise<DownloadBatchResult> {
  const activeUris = new Set<string>();
  if (state.active && state.currentUri) {
    activeUris.add(state.currentUri);
  }
  for (const entry of pendingQueue) {
    activeUris.add(entry.item.uri);
  }

  const accepted: DownloadQueueItem[] = [];
  for (const item of items || []) {
    if (!item?.uri || activeUris.has(item.uri)) continue;
    activeUris.add(item.uri);
    accepted.push(item);
  }

  if (accepted.length === 0) {
    return Promise.resolve({ saved: 0, skipped: 0, failed: 0, cancelled: 0, total: 0 });
  }

  return new Promise<DownloadBatchResult>((resolve) => {
    const batch: BatchRecord = {
      total: accepted.length,
      done: 0,
      saved: 0,
      skipped: 0,
      failed: 0,
      cancelled: 0,
      runner,
      signal,
      onProgress,
      onSummary,
      autoHideMs,
      failedAutoHideMs,
      settled: false,
      resolve,
    };

    if (onSummary) lastSummaryFn = onSummary;
    lastAutoHideMs = autoHideMs;
    lastFailedAutoHideMs = failedAutoHideMs;

    if (!state.active) {
      clearAutoHideTimer();
      pillVisibleWhileIdle = false;
      sessionCancelled = false;
      sessionController = new AbortController();
      state = {
        ...createInitialState(),
        active: true,
        remaining: accepted.length,
        total: accepted.length,
        stage: 'Queued',
        drawerOpen: state.drawerOpen,
      };
    } else {
      state.total += accepted.length;
      state.remaining += accepted.length;
    }

    for (let i = 0; i < accepted.length; i += 1) {
      pendingQueue.push({ item: accepted[i], batch, indexInBatch: i });
    }

    emit();
    void drainQueue();
  });
}

export function cancelActiveDownloads() {
  if (!state.active) return;

  sessionCancelled = true;

  // Clear all remaining queued items immediately and settle any batches that only had pending items.
  const touchedBatches = new Set<BatchRecord>();
  while (pendingQueue.length > 0) {
    const entry = pendingQueue.shift()!;
    recordOutcome(entry.batch, 'cancelled');
    touchedBatches.add(entry.batch);
  }

  state.stage = 'Cancelled';
  emit();

  if (sessionController && !sessionController.signal.aborted) {
    sessionController.abort(createAbortError());
  }

  for (const batch of touchedBatches) {
    resolveBatchIfDone(batch);
  }
}

export function disposeDownloadProgress() {
  sessionGeneration += 1;
  clearAutoHideTimer();
  pillVisibleWhileIdle = false;

  if (state.active) {
    sessionCancelled = true;
    const touchedBatches = new Set<BatchRecord>();
    while (pendingQueue.length > 0) {
      const entry = pendingQueue.shift()!;
      recordOutcome(entry.batch, 'cancelled');
      touchedBatches.add(entry.batch);
    }
    if (sessionController && !sessionController.signal.aborted) {
      sessionController.abort(createAbortError());
    }
    for (const batch of touchedBatches) {
      resolveBatchIfDone(batch);
    }
  } else {
    pendingQueue.length = 0;
  }

  sessionController = null;
  sessionCancelled = false;
  lastSummaryFn = null;

  if (pillEl) {
    try {
      pillEl.remove();
    } catch {}
  }
  pillEl = null;
  countsEl = null;
  detailEl = null;
  cancelBtnEl = null;

  listeners.clear();
  state = createInitialState();
}
