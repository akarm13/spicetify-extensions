/**
 * Debounced track-metadata batcher.
 *
 * Collects track IDs entering the viewport over a short 100 ms window, fetches them in 100-track
 * batches, and invokes the registered row renderer once data lands. Navigation cancels pending
 * timers and aborts in-flight requests cleanly.
 */

import { hasActiveNegativeMiss, trackDb } from '../data/trackCache.ts';
import { getTrackInfoBatch } from './metadata.ts';

const FLUSH_DELAY_MS = 100;
const MAX_WAIT_MS = 250;
const EARLY_FLUSH_THRESHOLD = 50;
const MAX_BATCH_IDS = 100;

type RowRenderer = (row: Element, isRecommended: boolean) => void;

export const trackInfoQueue = new Map<string, Set<Element>>();

let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let firstQueuedAt = 0;
let renderRow: RowRenderer | null = null;
let activeAbort: AbortController | null = null;

export function setAddInfoToTrack(renderer: RowRenderer) {
  renderRow = renderer;
}

export function cancelTrackInfoQueue() {
  if (pendingTimer !== null) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  firstQueuedAt = 0;
  trackInfoQueue.clear();
  activeAbort?.abort();
  activeAbort = null;
}

function resolveAbortSignal(external?: AbortSignal): AbortSignal {
  if (external) return external;
  if (!activeAbort || activeAbort.signal.aborted) {
    activeAbort = new AbortController();
  }
  return activeAbort.signal;
}

export async function processTrackInfoQueue(options: { signal?: AbortSignal } = {}) {
  if (trackInfoQueue.size === 0) return;

  firstQueuedAt = 0;
  const snapshot = new Map<string, Set<Element>>(trackInfoQueue);
  trackInfoQueue.clear();

  const allIds = [...snapshot.keys()];
  const signal = resolveAbortSignal(options.signal);

  for (let offset = 0; offset < allIds.length; offset += MAX_BATCH_IDS) {
    if (signal.aborted) return;
    await getTrackInfoBatch(allIds.slice(offset, offset + MAX_BATCH_IDS), { signal });
  }

  if (signal.aborted || !renderRow) return;

  for (const [trackId, rows] of snapshot) {
    if (!trackDb[trackId]) continue;
    for (const row of rows) {
      if (!row?.isConnected) continue;
      const recommended = row.closest('[data-testid="recommended-track"]') !== null;
      renderRow(row, recommended);
    }
  }
}

export function queueTrackInfo(trackId: string, row?: Element | null) {
  if (!trackId || hasActiveNegativeMiss(trackId)) return;

  if (trackInfoQueue.size === 0) {
    firstQueuedAt = Date.now();
  }

  let subscribers = trackInfoQueue.get(trackId);
  if (!subscribers) {
    subscribers = new Set<Element>();
    trackInfoQueue.set(trackId, subscribers);
  }
  if (row) subscribers.add(row);

  if (pendingTimer !== null) clearTimeout(pendingTimer);

  const elapsed = firstQueuedAt > 0 ? Date.now() - firstQueuedAt : 0;
  if (trackInfoQueue.size >= EARLY_FLUSH_THRESHOLD || elapsed >= MAX_WAIT_MS) {
    pendingTimer = null;
    void processTrackInfoQueue();
    return;
  }

  const delay = Math.min(FLUSH_DELAY_MS, Math.max(0, MAX_WAIT_MS - elapsed));
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    void processTrackInfoQueue();
  }, delay);
}
