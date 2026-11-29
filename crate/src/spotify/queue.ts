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
const MAX_BATCH_IDS = 100;

type RowRenderer = (row: Element, isRecommended: boolean) => void;

export const trackInfoQueue = new Map<string, Set<Element>>();

let pendingTimer: ReturnType<typeof setTimeout> | null = null;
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

  let subscribers = trackInfoQueue.get(trackId);
  if (!subscribers) {
    subscribers = new Set<Element>();
    trackInfoQueue.set(trackId, subscribers);
  }
  if (row) subscribers.add(row);

  if (pendingTimer !== null) clearTimeout(pendingTimer);
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    void processTrackInfoQueue();
  }, FLUSH_DELAY_MS);
}
