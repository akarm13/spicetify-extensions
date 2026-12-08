/**
 * Reversible in-place Spotify playlist reordering.
 *
 * Uses Longest Increasing Subsequence (LIS) to keep a maximal in-order subsequence fixed and
 * emits minimal contiguous block moves (`range_length`) via Spotify Web API pre-removal
 * `insert_before` indices. Every reorder writes an `in-progress` journal entry to IndexedDB
 * (`crate-tracks` meta store) before move 1 so completed or interrupted runs can be undone by
 * re-diffing against the live playlist snapshot.
 */

import { idb } from '../data/trackCache.ts';
import { clearContextCache, loadPlaylistRawSnapshot } from './contextTracks.ts';

export const MAX_INPLACE_MOVES = 250;

const HISTORY_KEY_PREFIX = 'reorder-history:';
const MAX_HISTORY_ENTRIES = 10;
const MAX_429_RETRIES = 3;

function historyKey(playlistUri: string): string {
  return `${HISTORY_KEY_PREFIX}${playlistUri}`;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw signal.reason ?? new DOMException('Aborted', 'AbortError');
  }
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener?.('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener?.('abort', onAbort, { once: true });
  });
}

function parsePlaylistId(playlistUri: string): string {
  if (typeof playlistUri !== 'string' || !playlistUri.startsWith('spotify:playlist:')) {
    throw new Error('Invalid playlist URI');
  }
  const id = playlistUri.split(':')[2];
  if (!id) throw new Error('Invalid playlist URI');
  return id;
}

/**
 * Longest Increasing Subsequence of `ranks` (strictly increasing), returning the indices into
 * `ranks` that belong to one maximal LIS.
 */
function lisIndices(ranks: number[]): number[] {
  const n = ranks.length;
  if (n === 0) return [];

  const tails: number[] = [];
  const prev = new Int32Array(n).fill(-1);

  for (let i = 0; i < n; i += 1) {
    const value = ranks[i];
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ranks[tails[mid]] < value) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[i] = tails[lo - 1];
    tails[lo] = i;
  }

  const out: number[] = [];
  let cursor = tails[tails.length - 1];
  while (cursor !== -1) {
    out.push(cursor);
    cursor = prev[cursor];
  }
  out.reverse();
  return out;
}

/**
 * Compute minimal sequential contiguous block moves to transform `currentUids` into `targetUids`.
 *
 * Holds a Longest Increasing Subsequence fixed and moves remaining items in contiguous blocks
 * against the mutating working array using Spotify Web API pre-removal `insert_before` indices:
 * when moving `[s .. s + L - 1]` to post-move start `t`, `insert_before = t <= s ? t : t + L`.
 */
export function computeMinimalMoves(currentUids: string[], targetUids: string[]) {
  if (!Array.isArray(currentUids) || !Array.isArray(targetUids)) {
    throw new Error('currentUids and targetUids must be arrays');
  }
  if (currentUids.length !== targetUids.length) {
    throw new Error('currentUids and targetUids must have the same length');
  }
  const n = currentUids.length;
  if (n <= 1) return [];

  const targetRank = new Map<string, number>();
  for (let i = 0; i < n; i += 1) {
    const uid = targetUids[i];
    if (targetRank.has(uid)) {
      throw new Error('targetUids must contain unique UIDs');
    }
    targetRank.set(uid, i);
  }

  const ranks: number[] = new Array(n);
  const seenCurrent = new Set<string>();
  for (let i = 0; i < n; i += 1) {
    const uid = currentUids[i];
    const rank = targetRank.get(uid);
    if (rank === undefined || seenCurrent.has(uid)) {
      throw new Error('currentUids and targetUids must contain the same unique UIDs');
    }
    seenCurrent.add(uid);
    ranks[i] = rank;
  }

  const fixedIndices = lisIndices(ranks);
  if (fixedIndices.length === n) return [];

  const placed = new Set<string>();
  for (const idx of fixedIndices) {
    placed.add(currentUids[idx]);
  }

  const working = currentUids.slice();
  const moves: Array<{
    uids: string[];
    range_start: number;
    range_length: number;
    insert_before: number;
  }> = [];

  for (let i = 0; i < n; i += 1) {
    const uid = targetUids[i];
    if (placed.has(uid)) continue;

    const s = working.indexOf(uid);
    let length = 1;
    while (
      i + length < n &&
      s + length < n &&
      working[s + length] === targetUids[i + length] &&
      !placed.has(targetUids[i + length])
    ) {
      length += 1;
    }

    const uids = working.slice(s, s + length);
    // Remove block from working array to compute post-move insertion index `t`.
    working.splice(s, length);
    const t = i === 0 ? 0 : working.indexOf(targetUids[i - 1]) + 1;
    working.splice(t, 0, ...uids);

    if (t !== s) {
      const insert_before = t <= s ? t : t + length;
      moves.push({
        uids,
        range_start: s,
        range_length: length,
        insert_before,
      });
    }

    for (const movedUid of uids) {
      placed.add(movedUid);
    }
    i += length - 1;
  }

  return moves;
}

/**
 * Build the full playlist target UID order: sequenced track UIDs first in `orderedTrackUris`
 * order, followed by all remaining raw items (unanalyzed tracks, episodes, local files, other)
 * in their original relative order.
 */
export function buildTargetUids(rawItems: any[], orderedTrackUris: string[]) {
  const items = Array.isArray(rawItems) ? rawItems : [];
  const uris = Array.isArray(orderedTrackUris) ? orderedTrackUris : [];

  const trackUidByUri = new Map<string, string>();
  for (const item of items) {
    const uri = String(item?.uri ?? '');
    const isTrack =
      item?.kind === 'track' || (item?.kind == null && uri.startsWith('spotify:track:'));
    if (isTrack && item?.uid && !trackUidByUri.has(uri)) {
      trackUidByUri.set(uri, String(item.uid));
    }
  }

  const usedUids = new Set<string>();
  const sequencedUids: string[] = [];
  for (const uri of uris) {
    const uid = trackUidByUri.get(uri);
    if (uid && !usedUids.has(uid)) {
      usedUids.add(uid);
      sequencedUids.push(uid);
    }
  }

  const trailingUids: string[] = [];
  for (const item of items) {
    const uid = String(item?.uid ?? '');
    if (uid && !usedUids.has(uid)) {
      usedUids.add(uid);
      trailingUids.push(uid);
    }
  }

  return {
    targetUids: [...sequencedUids, ...trailingUids],
    sequencedCount: sequencedUids.length,
    trailingUnsequencedCount: trailingUids.length,
  };
}

/**
 * Evaluate the 9 in-place reorder eligibility gates.
 */
export function checkReorderEligibility({
  isPlaylist,
  snapshot,
  setLength = 'all',
  excludeOutliers = false,
  moveCount = 0,
  idbAvailable = true,
}: {
  isPlaylist: boolean;
  snapshot: any;
  setLength?: string;
  excludeOutliers?: boolean;
  moveCount?: number;
  idbAvailable?: boolean;
}): { ok: boolean; reason: string | null } {
  if (!isPlaylist) return { ok: false, reason: 'Only available on a single playlist view' };
  if (!snapshot) return { ok: false, reason: 'Playlist snapshot unavailable' };
  if (!snapshot.canEdit)
    return { ok: false, reason: 'You do not have permission to edit this playlist' };
  if (snapshot.renderedOnly || snapshot.loadedCount !== snapshot.totalLength) {
    return { ok: false, reason: 'Full playlist contents could not be loaded' };
  }
  if (!Array.isArray(snapshot.items) || snapshot.items.some((item) => !item?.uid)) {
    return { ok: false, reason: 'Playlist items are missing unique IDs' };
  }
  if (snapshot.hasDuplicateTrackUris) {
    return { ok: false, reason: 'Playlist contains duplicate tracks' };
  }
  if (setLength !== 'all') {
    return { ok: false, reason: 'Set length must be All to reorder in place' };
  }
  if (excludeOutliers) {
    return { ok: false, reason: 'Disable Exclude outliers to reorder in place' };
  }
  if (moveCount > MAX_INPLACE_MOVES) {
    return {
      ok: false,
      reason: `Requires ${moveCount} moves (max ${MAX_INPLACE_MOVES}); use Save as new playlist`,
    };
  }
  if (!idbAvailable) {
    return { ok: false, reason: 'Local undo storage (IndexedDB) is unavailable' };
  }
  return { ok: true, reason: null };
}

/**
 * Read the newest undoable (`'applied'` or `'interrupted'`) reorder journal entry for a playlist.
 */
export async function getLatestReorderEntry(playlistUri: string) {
  if (!playlistUri) return null;
  const record: any = await idb.getMeta(historyKey(playlistUri));
  const entries = Array.isArray(record?.entries) ? record.entries : [];
  return (
    entries.find((entry) => entry?.status === 'applied' || entry?.status === 'interrupted') ?? null
  );
}

async function updateJournalEntry(
  playlistUri: string,
  entryId: string,
  patch: Record<string, any>,
) {
  const key = historyKey(playlistUri);
  const record: any = await idb.getMeta(key);
  const entries = Array.isArray(record?.entries) ? record.entries : [];
  const updated = entries.map((entry) => (entry?.id === entryId ? { ...entry, ...patch } : entry));
  return idb.setMeta(key, { entries: updated });
}

async function defaultMoveTransport(
  playlistId: string,
  body: {
    range_start: number;
    insert_before: number;
    range_length: number;
    snapshot_id?: string | null;
  },
  nativeMove?: {
    uids: string[];
    location: { before: 'start' } | { after: 'end' } | { before: { uid: string } };
  } | null,
) {
  const spicetify = (globalThis as any).Spicetify;
  const playlistApi = spicetify?.Platform?.PlaylistAPI;
  const playlistUri = `spotify:playlist:${playlistId}`;

  if (nativeMove && typeof playlistApi?.move === 'function') {
    await playlistApi.move(
      playlistUri,
      nativeMove.uids.map((uid) => ({ uid })),
      nativeMove.location,
    );
    return { snapshot_id: body.snapshot_id ?? null };
  }

  const cosmos = spicetify?.CosmosAsync;
  if (typeof cosmos?.put !== 'function') {
    throw new Error('Spicetify.CosmosAsync.put is unavailable');
  }
  const payload: Record<string, any> = {
    range_start: body.range_start,
    insert_before: body.insert_before,
    range_length: body.range_length,
  };
  if (body.snapshot_id != null) {
    payload.snapshot_id = body.snapshot_id;
  }

  const encodedId = encodeURIComponent(playlistId);
  let res: any;
  try {
    res = await cosmos.put(`https://api.spotify.com/v1/playlists/${encodedId}/items`, payload);
  } catch (err: any) {
    if (err?.status === 404) {
      res = await cosmos.put(`https://api.spotify.com/v1/playlists/${encodedId}/tracks`, payload);
    } else {
      throw err;
    }
  }

  try {
    await playlistApi?.resync?.(playlistUri);
  } catch {
    // Best-effort client refresh after Web API move.
  }
  return res;
}

async function executeMoves(
  playlistId: string,
  moves: Array<{
    uids: string[];
    range_start: number;
    range_length: number;
    insert_before: number;
  }>,
  initialSnapshotId: string | null,
  { moveTransport, onProgress, signal, initialUids }: any = {},
) {
  const customTransport = typeof moveTransport === 'function' ? moveTransport : null;
  let currentSnapshotId = initialSnapshotId ?? null;
  let workingUids: string[] | null = Array.isArray(initialUids) ? initialUids.slice() : null;
  let movesExecuted = 0;

  for (let i = 0; i < moves.length; i += 1) {
    throwIfAborted(signal);
    onProgress?.({ done: i, total: moves.length });

    const move = moves[i];
    const nativeMove = workingUids
      ? {
          uids: move.uids,
          location:
            move.insert_before <= 0
              ? ({ before: 'start' } as const)
              : move.insert_before >= workingUids.length
                ? ({ after: 'end' } as const)
                : { before: { uid: workingUids[move.insert_before] } },
        }
      : null;

    let attempt = 0;
    while (true) {
      throwIfAborted(signal);
      try {
        const body = {
          range_start: move.range_start,
          insert_before: move.insert_before,
          range_length: move.range_length,
          snapshot_id: currentSnapshotId,
        };
        const res = customTransport
          ? await customTransport(playlistId, body)
          : await defaultMoveTransport(playlistId, body, nativeMove);
        if (res?.snapshot_id != null) {
          currentSnapshotId = res.snapshot_id;
        }
        break;
      } catch (err: any) {
        if (err?.status === 429 && attempt < MAX_429_RETRIES) {
          attempt += 1;
          const rawRetryAfter =
            err?.headers?.['retry-after'] ?? err?.headers?.['Retry-After'] ?? err?.retryAfter;
          const delayMs = Number(rawRetryAfter) * 1000 || 2000;
          await abortableSleep(delayMs, signal);
          continue;
        }
        throw err;
      }
    }

    if (workingUids) {
      const block = workingUids.slice(move.range_start, move.range_start + move.range_length);
      const rest = [
        ...workingUids.slice(0, move.range_start),
        ...workingUids.slice(move.range_start + move.range_length),
      ];
      const dest =
        move.insert_before > move.range_start
          ? move.insert_before - move.range_length
          : move.insert_before;
      rest.splice(dest, 0, ...block);
      workingUids = rest;
    }

    movesExecuted += 1;
  }

  onProgress?.({ done: moves.length, total: moves.length });
  return { movesExecuted, finalSnapshotId: currentSnapshotId };
}

/**
 * Reorder a playlist in place, persisting a pre-move undo journal entry in IndexedDB.
 */
export async function reorderPlaylistInPlace(
  playlistUri: string,
  orderedSequencedUids: string[],
  { moveTransport, onProgress, signal, loadSnapshotFn = loadPlaylistRawSnapshot }: any = {},
) {
  throwIfAborted(signal);
  const playlistId = parsePlaylistId(playlistUri);

  const snapshot = await loadSnapshotFn(playlistUri, { signal });
  throwIfAborted(signal);

  const idbAvailable = await idb.isAvailable();
  const baseCheck = checkReorderEligibility({
    isPlaylist: true,
    snapshot,
    idbAvailable,
  });
  if (!baseCheck.ok) {
    throw new Error(baseCheck.reason || 'Playlist is not eligible for in-place reorder');
  }

  const currentUids: string[] = snapshot.items.map((item) => item.uid);
  const currentUidSet = new Set(currentUids);
  if (currentUidSet.size !== currentUids.length) {
    throw new Error('Playlist contains duplicate item UIDs');
  }

  const usedUids = new Set<string>();
  const targetUids: string[] = [];
  for (const uid of orderedSequencedUids ?? []) {
    if (currentUidSet.has(uid) && !usedUids.has(uid)) {
      usedUids.add(uid);
      targetUids.push(uid);
    }
  }
  for (const uid of currentUids) {
    if (!usedUids.has(uid)) {
      usedUids.add(uid);
      targetUids.push(uid);
    }
  }

  const moves = computeMinimalMoves(currentUids, targetUids);
  if (moves.length > MAX_INPLACE_MOVES) {
    throw new Error(
      `Requires ${moves.length} moves (max ${MAX_INPLACE_MOVES}); use Save as new playlist`,
    );
  }

  if (moves.length === 0) {
    return {
      status: 'applied',
      entryId: null,
      movesExecuted: 0,
      totalMoves: 0,
      finalSnapshotId: snapshot.snapshotId ?? null,
    };
  }

  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    status: 'in-progress',
    originalItems: snapshot.items.map(({ uid, uri }) => ({ uid, uri })),
    initialSnapshotId: snapshot.snapshotId ?? null,
    finalSnapshotId: null as string | null,
    at: Date.now(),
  };

  const key = historyKey(playlistUri);
  const existing: any = await idb.getMeta(key);
  const prevEntries = Array.isArray(existing?.entries) ? existing.entries : [];
  const nextEntries = [entry, ...prevEntries].slice(0, MAX_HISTORY_ENTRIES);
  const persisted = await idb.setMeta(key, { entries: nextEntries });
  if (!persisted) {
    throw new Error('Failed to persist reorder undo journal');
  }

  try {
    const { movesExecuted, finalSnapshotId } = await executeMoves(
      playlistId,
      moves,
      snapshot.snapshotId ?? null,
      { moveTransport, onProgress, signal, initialUids: currentUids },
    );
    await updateJournalEntry(playlistUri, entry.id, {
      status: 'applied',
      finalSnapshotId,
    });
    clearContextCache();
    return {
      status: 'applied',
      entryId: entry.id,
      movesExecuted,
      totalMoves: moves.length,
      finalSnapshotId,
    };
  } catch (err) {
    try {
      await updateJournalEntry(playlistUri, entry.id, { status: 'interrupted' });
    } catch {
      // Preserve the original failure when best-effort journal update fails.
    }
    clearContextCache();
    throw err;
  }
}

/**
 * Undo the latest `'applied'` or `'interrupted'` reorder by re-diffing the live playlist
 * snapshot back to the saved original order. Aborts without mutating if external edits changed
 * item membership.
 */
export async function undoPlaylistReorder(
  playlistUri: string,
  { moveTransport, onProgress, signal, loadSnapshotFn = loadPlaylistRawSnapshot }: any = {},
) {
  throwIfAborted(signal);
  const playlistId = parsePlaylistId(playlistUri);

  const entry = await getLatestReorderEntry(playlistUri);
  if (!entry) {
    return { status: 'none' };
  }

  const snapshot = await loadSnapshotFn(playlistUri, { signal });
  throwIfAborted(signal);
  if (!snapshot) {
    throw new Error('Playlist snapshot unavailable');
  }
  if (!snapshot.canEdit) {
    throw new Error('You do not have permission to edit this playlist');
  }
  if (snapshot.renderedOnly || snapshot.loadedCount !== snapshot.totalLength) {
    throw new Error('Full playlist contents could not be loaded');
  }

  const currentUids: string[] = snapshot.items.map((item) => item.uid);
  const originalUids: string[] = entry.originalItems.map((item) => item.uid);
  const currentSet = new Set(currentUids);
  const originalSet = new Set(originalUids);

  const sameMembership =
    currentUids.length === originalUids.length &&
    currentSet.size === originalSet.size &&
    originalUids.every((uid) => currentSet.has(uid));

  if (!sameMembership) {
    return {
      status: 'conflict',
      originalUris: entry.originalItems.map((item) => item.uri),
    };
  }

  const moves = computeMinimalMoves(currentUids, originalUids);

  try {
    const { movesExecuted, finalSnapshotId } = await executeMoves(
      playlistId,
      moves,
      snapshot.snapshotId ?? null,
      { moveTransport, onProgress, signal, initialUids: currentUids },
    );
    await updateJournalEntry(playlistUri, entry.id, {
      status: 'undone',
      finalSnapshotId,
    });
    clearContextCache();
    return {
      status: 'undone',
      movesExecuted,
      totalMoves: moves.length,
      finalSnapshotId,
    };
  } catch (err) {
    try {
      await updateJournalEntry(playlistUri, entry.id, { status: 'interrupted' });
    } catch {
      // Preserve the original failure.
    }
    clearContextCache();
    throw err;
  }
}
