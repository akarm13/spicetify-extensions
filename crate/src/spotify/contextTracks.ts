/**
 * The whole list you are looking at, not just the rows that happen to be rendered.
 *
 * The tracklist is virtualized: at any moment the DOM holds a few dozen rows of what may be a
 * thousand-track playlist. Anything that ranks or summarises "this list" asks the client for the
 * full paginated contents, then fills in key/BPM through the coalesced batch path so it shares the
 * cache.
 */

import { getTrackInfoBatch } from './metadata.ts';
import { hasActiveNegativeMiss, onCacheCleared, trackDb } from '../data/trackCache.ts';

const CHUNK = 100;
const PAGE_SIZE = 200;
const MAX_PAGES = 100;
// Leading tracks compared to tell a repeated first page from a track that merely recurs.
const HEAD_SAMPLE = 5;

/**
 * The most tracks loaded from a source other than the page: its 2,000 most recently added. Key data
 * is fetched for every one of them, a hundred to a request, so an uncapped library of tens of
 * thousands would be hundreds of requests for suggestions nobody scrolls to.
 */
export const SOURCE_TRACK_CAP = 2000;
/** The URI Liked Songs goes by as a source. */
export const LIKED_SONGS_URI = 'spotify:collection:tracks';
// Loaded sources kept for reuse. Each is up to SOURCE_TRACK_CAP tracks, so only the last few.
const MAX_CACHED_SOURCES = 3;

let cache = null; // { key, tracks }
const sourceCache = new Map(); // uri -> tracks

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw signal.reason ?? new DOMException('Aborted', 'AbortError');
  }
}

function normalise(item, fallbackAlbum: any = '') {
  const track = item?.track ?? item;
  const uri = track?.uri;
  if (typeof uri !== 'string' || !uri.startsWith('spotify:track:')) return null;

  const artists = Array.isArray(track.artists)
    ? track.artists
        .map((artist) => artist?.name)
        .filter(Boolean)
        .join(', ')
    : track.artist || '';

  const durationMs =
    track.duration?.milliseconds ?? (Number.isFinite(track.duration_ms) ? track.duration_ms : null);

  return {
    uri,
    id: uri.split(':')[2],
    title: track.name ?? track.title ?? '',
    artist: artists,
    album: track.album?.name ?? fallbackAlbum ?? '',
    duration_ms: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : null,
  };
}

/**
 * Paginate any Spotify Platform list API (`getContents`, `getPlaylist`, `getTracks`) beyond its
 * default 50-item window, guarding against APIs that ignore `offset`.
 *
 * `max` caps how many items come back, and the returned array's `total` says how many the list
 * holds, so a caller can tell when the cap applied. With `fromEnd` the cap keeps the end of the
 * list, not the start, for lists whose newest tracks are last.
 */
async function paginate(fetchPage, { signal, max = Infinity, fromEnd = false }: any = {}) {
  let all = [];
  let offset = 0;
  let firstPage = null; // { length, head, items }
  let known = null;
  let skippedAhead = false;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    throwIfAborted(signal);
    const result = await fetchPage(offset, PAGE_SIZE);
    throwIfAborted(signal);

    const items = result?.items ?? [];
    if (!Array.isArray(items) || items.length === 0) break;

    // One matching track proves nothing: a playlist may hold the same track at 0 and at 200. An API
    // that ignored `offset` returns the first page whole, so its length and several leading tracks
    // must all match.
    const head = items.slice(0, HEAD_SAMPLE).map((item) => (item?.track ?? item)?.uri ?? null);
    if (page === 0) {
      firstPage = { length: items.length, head, items };
    } else if (
      items.length === firstPage.length &&
      head.some(Boolean) &&
      head.every((uri, index) => uri === firstPage.head[index])
    ) {
      // Underlying API ignored `offset` and returned page 0 again; stop rather than looping. If
      // that was the answer to skipping ahead, the first page is all this API will ever give.
      if (skippedAhead && all.length === 0) all = firstPage.items.slice();
      break;
    }

    const total = Number.isFinite(result?.totalLength)
      ? result.totalLength
      : Number.isFinite(result?.total)
        ? result.total
        : null;
    if (total != null) known = total;

    // The newest tracks of a long list are at its end: learn the length from the first page, then
    // start again from where the last `max` begin.
    if (page === 0 && fromEnd && total != null && total > max) {
      offset = total - max;
      skippedAhead = true;
      continue;
    }

    all.push(...items);
    offset += items.length;
    if (all.length >= max) break;

    if (total != null) {
      if (offset >= total) break;
    } else if (items.length < PAGE_SIZE) {
      break;
    }
  }

  const out: any = all.length > max ? all.slice(0, max) : all;
  out.total = Math.max(known ?? 0, out.length);
  return out;
}

/** Carry `total` (how many the source holds) and whether the cap cut it, onto the mapped list. */
function withTotal(tracks, items) {
  Object.defineProperty(tracks, 'total', { value: items.total });
  Object.defineProperty(tracks, 'capped', { value: items.total > items.length });
  return tracks;
}

/** A playlist's tracks, whichever listing call this client has; null when it has neither. */
async function playlistTracks(uri, options: any = {}) {
  const api = Spicetify?.Platform?.PlaylistAPI;
  let fetchPage = null;
  if (typeof api?.getContents === 'function') {
    fetchPage = async (offset, limit) => {
      const res = await api.getContents(uri, { offset, limit });
      return {
        items: res?.items ?? [],
        totalLength: res?.totalLength ?? res?.total,
      };
    };
  } else if (typeof api?.getPlaylist === 'function') {
    fetchPage = async (offset, limit) => {
      const playlist = await api.getPlaylist(uri, { offset, limit });
      const contents = playlist?.contents ?? playlist;
      return {
        items: contents?.items ?? [],
        totalLength: contents?.totalLength ?? contents?.total,
      };
    };
  }
  if (!fetchPage) return null;
  const items = await paginate(fetchPage, options);
  return withTotal(items.map((item) => normalise(item)).filter(Boolean), items);
}

/** Liked Songs, newest first as the client lists them; null when this client cannot list them. */
async function likedTracks(options: any = {}) {
  const platform = Spicetify?.Platform;
  const api = platform?.LibraryAPI ?? platform?.CollectionAPI;
  if (typeof api?.getTracks !== 'function') return null;
  const items = await paginate(async (offset, limit) => {
    const result = await api.getTracks({ offset, limit });
    if (Array.isArray(result)) return { items: result, totalLength: result.length };
    return {
      items: result?.items ?? [],
      totalLength: result?.totalLength ?? result?.total,
    };
  }, options);
  return withTotal(items.map((item) => normalise(item)).filter(Boolean), items);
}

/** Tracks straight from the client for the page we are on, or [] when the page is unsupported. */
async function fromClient(pathname, { signal }: any = {}) {
  const platform = Spicetify.Platform;
  const [, kind, id] = pathname.split('/');

  if (kind === 'playlist' && id) {
    const tracks = await playlistTracks(`spotify:playlist:${id}`, { signal });
    if (tracks) return tracks;
  }

  if (kind === 'album' && id && platform.AlbumAPI?.getAlbum) {
    throwIfAborted(signal);
    const album = await platform.AlbumAPI.getAlbum(`spotify:album:${id}`);
    throwIfAborted(signal);
    const albumName = album?.name ?? '';
    const items =
      album?.tracks?.items ?? album?.discs?.flatMap((disc) => disc.tracks?.items ?? []) ?? [];
    return items.map((item) => normalise(item, albumName)).filter(Boolean);
  }

  if (pathname === '/collection/tracks') {
    const tracks = await likedTracks({ signal });
    if (tracks) return tracks;
  }

  return [];
}

/** Last resort: whatever the virtualization has rendered. */
function fromDom() {
  if (typeof document === 'undefined') return [];
  const seen = new Set();
  const out = [];
  for (const row of document.querySelectorAll<HTMLElement>('[data-crate-uri]')) {
    const uri = row.dataset.crateUri;
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    const link = row.querySelector('a[href*="/track/"]');
    out.push({
      uri,
      id: uri.split(':')[2],
      title: link?.textContent?.trim() || uri,
      artist: '',
      album: '',
      duration_ms: null,
    });
  }
  return out;
}

/**
 * Everything on the current page, each track carrying its key/tempo record as `info`, or `null`
 * when Spotify has none. The array's `renderedOnly` is true when the page could not be listed and
 * the result is just the rows on screen. Every track is returned, analysed or not, so a caller can say how many it
 * had to leave out. Results are cached per pathname so reopening the set builder is instant.
 *
 * The records are held on the tracks themselves, not read back from `trackDb`: that cache is a
 * bounded LRU, and on a list longer than it holds the first tracks would be evicted, and silently
 * dropped, while the last ones were still loading.
 */
export async function loadContextTracks({ onProgress, signal }: any = {}) {
  throwIfAborted(signal);
  const pathname = Spicetify.Platform.History.location.pathname;
  if (cache?.key === pathname) return cache.tracks;

  let tracks = [];
  try {
    tracks = await fromClient(pathname, { signal });
  } catch (error) {
    if (error?.name === 'AbortError' || signal?.aborted) throw error;
    console.warn('Diaton: could not read the full list, using rendered rows', error);
  }
  throwIfAborted(signal);

  // The client could not list this page, so all there is to go on is what it has rendered.
  const renderedOnly = tracks.length === 0;
  if (renderedOnly) tracks = fromDom();

  const { enriched, settled } = await withTrackInfo(tracks, { onProgress, signal });
  // Said outright, so a caller that needs the whole list (a count, say) never has to guess from the
  // shape of the tracks whether it got one. Not enumerable: the array still spreads and maps as-is.
  Object.defineProperty(enriched, 'renderedOnly', { value: renderedOnly });

  if (settled) cache = { key: pathname, tracks: enriched };
  return enriched;
}

/**
 * De-duplicate a track list and give each track its key/tempo record as `info` (null when Spotify
 * has none), fetching what the cache lacks in batches. `settled` is false when a batch failed or a
 * track came back with neither a record nor a "Spotify has nothing" marker: caching the list then
 * would keep it missing until the page changes, so only a settled list should be kept.
 */
async function withTrackInfo(list, { onProgress, signal }: any = {}) {
  // De-duplicate: the same track can appear twice in a playlist.
  const seen = new Set();
  const tracks = list.filter((track) => (seen.has(track.uri) ? false : seen.add(track.uri)));

  const infoById = new Map();
  for (const track of tracks) {
    const info = trackDb[track.id];
    if (info) infoById.set(track.id, info);
  }

  const missing = tracks.map((track) => track.id).filter((id) => !infoById.has(id));
  let hadBatchError = false;

  for (let i = 0; i < missing.length; i += CHUNK) {
    throwIfAborted(signal);
    onProgress?.({ done: i, total: missing.length });
    const chunk = missing.slice(i, i + CHUNK);
    try {
      const infos = await getTrackInfoBatch(chunk, { signal });
      chunk.forEach((id, index) => {
        if (infos[index]) infoById.set(id, infos[index]);
      });
    } catch (error) {
      if (error?.name === 'AbortError' || signal?.aborted) throw error;
      hadBatchError = true;
      console.warn('Diaton: metadata batch failed', error);
    }
  }
  throwIfAborted(signal);
  onProgress?.({ done: missing.length, total: missing.length });

  const enriched: any = tracks.map((track) => ({ ...track, info: infoById.get(track.id) ?? null }));
  const settled =
    !hadBatchError &&
    infoById.size > 0 &&
    enriched.every((track) => track.info || hasActiveNegativeMiss(track.id));
  return { enriched, settled };
}

/** Playlists out of the rootlist tree, folders opened up, in the order the sidebar shows them. */
function flattenRootlist(items, out = [], depth = 0) {
  if (!Array.isArray(items) || depth > 8) return out;
  for (const item of items) {
    if (Array.isArray(item?.items)) {
      flattenRootlist(item.items, out, depth + 1);
    } else if (typeof item?.uri === 'string' && item.uri.startsWith('spotify:playlist:')) {
      out.push({ uri: item.uri, name: String(item.name || 'Untitled playlist') });
    }
  }
  return out;
}

/**
 * The places other than the page that tracks can be loaded from: Liked Songs and the user's
 * playlists. Never throws. `liked` and `playlists` say whether this client can list each at all,
 * so the caller can tell "you have no playlists" from "this client cannot say".
 */
export async function listTrackSources({ signal }: any = {}) {
  const platform = (globalThis as any).Spicetify?.Platform;
  const liked = typeof (platform?.LibraryAPI ?? platform?.CollectionAPI)?.getTracks === 'function';
  const canLoadPlaylists =
    typeof platform?.PlaylistAPI?.getContents === 'function' ||
    typeof platform?.PlaylistAPI?.getPlaylist === 'function';

  const sources = [];
  if (liked) sources.push({ uri: LIKED_SONGS_URI, name: 'Liked Songs' });

  let playlists = false;
  if (canLoadPlaylists && typeof platform?.RootlistAPI?.getContents === 'function') {
    try {
      const root = await platform.RootlistAPI.getContents();
      if (!signal?.aborted) {
        const seen = new Set();
        for (const playlist of flattenRootlist(root?.items ?? root)) {
          if (seen.has(playlist.uri)) continue;
          seen.add(playlist.uri);
          sources.push(playlist);
        }
        playlists = true;
      }
    } catch (error) {
      console.warn('Diaton: could not list playlists', error);
    }
  }
  return { sources, liked, playlists };
}

/**
 * Every track of one source, by URI: Liked Songs (`LIKED_SONGS_URI`) or a playlist, each track
 * carrying its key/tempo record as `info` like `loadContextTracks`. At most `cap` tracks are
 * loaded, the most recently added ones; the array's `total` is how many the source holds and
 * `capped` is true when that is more than came back.
 *
 * Throws when the client has no API for the source (say so and stay on the current list), and an
 * AbortError when `signal` aborts, between any two requests. A settled result is cached per source,
 * so going back to it is instant.
 */
export async function loadSourceTracks(
  uri,
  { onProgress, signal, cap = SOURCE_TRACK_CAP }: any = {},
) {
  throwIfAborted(signal);
  const cached = sourceCache.get(uri);
  if (cached) return cached;

  let tracks = null;
  if (uri === LIKED_SONGS_URI) {
    tracks = await likedTracks({ signal, max: cap });
  } else if (typeof uri === 'string' && uri.startsWith('spotify:playlist:')) {
    // A playlist is listed oldest first unless the user re-sorted it, so the newest are its end.
    tracks = await playlistTracks(uri, { signal, max: cap, fromEnd: true });
  }
  if (!tracks) throw new Error('This Spotify client cannot list that source');
  throwIfAborted(signal);

  const { enriched, settled } = await withTrackInfo(tracks, { onProgress, signal });
  Object.defineProperty(enriched, 'total', { value: tracks.total });
  Object.defineProperty(enriched, 'capped', { value: tracks.capped });

  if (settled) {
    sourceCache.set(uri, enriched);
    // Oldest out first: a Map keeps insertion order.
    while (sourceCache.size > MAX_CACHED_SOURCES) {
      sourceCache.delete(sourceCache.keys().next().value);
    }
  }
  return enriched;
}

/** Called when the page changes, cache is cleared, or the user asks for fresh data. */
export function clearContextCache() {
  cache = null;
  sourceCache.clear();
}

function classifyPlaylistItemKind(uri: string): 'track' | 'episode' | 'local' | 'other' {
  if (uri.startsWith('spotify:track:')) return 'track';
  if (uri.startsWith('spotify:episode:')) return 'episode';
  if (uri.startsWith('spotify:local:')) return 'local';
  return 'other';
}

/**
 * Raw, un-deduplicated snapshot of a Spotify playlist with per-row `uid`, `uri`, `kind`,
 * editability flags, and `snapshotId`. Never falls back to rendered DOM rows.
 */
export async function loadPlaylistRawSnapshot(playlistUri, { signal }: any = {}) {
  throwIfAborted(signal);
  if (typeof playlistUri !== 'string' || !playlistUri.startsWith('spotify:playlist:')) {
    return null;
  }

  const api = (globalThis as any).Spicetify?.Platform?.PlaylistAPI;
  const hasGetContents = typeof api?.getContents === 'function';
  const hasGetPlaylist = typeof api?.getPlaylist === 'function';
  if (!hasGetContents && !hasGetPlaylist) return null;

  let meta: any = null;
  let contentsSnapshotId: string | null = null;
  let reportedTotal: number | null = null;

  if (typeof api.getMetadata === 'function') {
    throwIfAborted(signal);
    meta = await api.getMetadata(playlistUri);
    throwIfAborted(signal);
  }

  let fetchPage = null;
  if (hasGetContents) {
    fetchPage = async (offset, limit) => {
      const res = await api.getContents(playlistUri, { offset, limit });
      if (contentsSnapshotId == null && res?.snapshotId != null) {
        contentsSnapshotId = res.snapshotId;
      }
      const totalLength = res?.totalLength ?? res?.total;
      if (Number.isFinite(totalLength)) reportedTotal = totalLength;
      return {
        items: res?.items ?? [],
        totalLength,
      };
    };
  } else if (hasGetPlaylist) {
    fetchPage = async (offset, limit) => {
      const playlist = await api.getPlaylist(playlistUri, { offset, limit });
      if (meta == null) meta = playlist?.metadata ?? playlist ?? null;
      const contents = playlist?.contents ?? playlist;
      if (contentsSnapshotId == null) {
        contentsSnapshotId = contents?.snapshotId ?? playlist?.snapshotId ?? null;
      }
      const totalLength = contents?.totalLength ?? contents?.total;
      if (Number.isFinite(totalLength)) reportedTotal = totalLength;
      return {
        items: contents?.items ?? [],
        totalLength,
      };
    };
  }

  if (meta == null && hasGetContents && hasGetPlaylist) {
    throwIfAborted(signal);
    const playlist = await api.getPlaylist(playlistUri, { offset: 0, limit: 1 });
    throwIfAborted(signal);
    meta = playlist?.metadata ?? playlist ?? null;
    if (contentsSnapshotId == null) {
      contentsSnapshotId = playlist?.contents?.snapshotId ?? playlist?.snapshotId ?? null;
    }
  }

  const rawItems = await paginate(fetchPage, { signal });
  throwIfAborted(signal);

  const seenTrackUris = new Set<string>();
  let hasDuplicateTrackUris = false;
  const items = rawItems.map((item, index) => {
    const uri = String((item?.track ?? item)?.uri ?? item?.uri ?? '');
    const kind = classifyPlaylistItemKind(uri);
    if (kind === 'track') {
      if (seenTrackUris.has(uri)) hasDuplicateTrackUris = true;
      else seenTrackUris.add(uri);
    }
    return {
      index,
      uid: String(item?.uid ?? ''),
      uri,
      kind,
    };
  });

  const totalLength = Math.max(
    rawItems.total,
    Number.isFinite(reportedTotal) ? reportedTotal : 0,
    Number.isFinite(meta?.totalLength) ? meta.totalLength : 0,
  );
  const isCollaborative = Boolean(
    meta?.collaborative ||
    meta?.isCollaborative ||
    meta?.permissions?.canCancelMembership ||
    (meta?.collaborators?.count ?? 0) > 1 ||
    ((meta?.collaborators?.count ?? 0) > 0 && !meta?.isOwnedBySelf),
  );
  const canEdit =
    typeof meta?.canEditItems === 'boolean'
      ? Boolean(meta.canEditItems && (meta?.canAdd ?? true) && (meta?.canRemove ?? true))
      : Boolean(
          (meta?.canAdd ?? true) &&
          (meta?.canRemove ?? true) &&
          (meta?.isOwnedBySelf || isCollaborative),
        );
  const snapshotId = meta?.snapshotId ?? contentsSnapshotId ?? null;

  return {
    name: String(meta?.name ?? ''),
    items,
    totalLength,
    loadedCount: items.length,
    renderedOnly: false,
    canEdit,
    collaborative: isCollaborative,
    snapshotId,
    hasDuplicateTrackUris,
  };
}

onCacheCleared(clearContextCache);
