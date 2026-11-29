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

let cache = null; // { key, tracks }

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
 */
async function paginate(fetchPage, { signal }: any = {}) {
  const all = [];
  let offset = 0;
  let firstPage = null; // { length, head }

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
      firstPage = { length: items.length, head };
    } else if (
      items.length === firstPage.length &&
      head.some(Boolean) &&
      head.every((uri, index) => uri === firstPage.head[index])
    ) {
      // Underlying API ignored `offset` and returned page 0 again; stop rather than looping.
      break;
    }

    all.push(...items);
    offset += items.length;

    const total = Number.isFinite(result?.totalLength)
      ? result.totalLength
      : Number.isFinite(result?.total)
        ? result.total
        : null;

    if (total != null) {
      if (offset >= total) break;
    } else if (items.length < PAGE_SIZE) {
      break;
    }
  }

  return all;
}

/** Tracks straight from the client for the page we are on, or [] when the page is unsupported. */
async function fromClient(pathname, { signal }: any = {}) {
  const platform = Spicetify.Platform;
  const [, kind, id] = pathname.split('/');

  if (kind === 'playlist' && id) {
    const uri = `spotify:playlist:${id}`;
    if (platform.PlaylistAPI?.getContents) {
      const items = await paginate(
        async (offset, limit) => {
          const res = await platform.PlaylistAPI.getContents(uri, { offset, limit });
          return {
            items: res?.items ?? [],
            totalLength: res?.totalLength ?? res?.total,
          };
        },
        { signal },
      );
      return items.map((item) => normalise(item)).filter(Boolean);
    }

    if (platform.PlaylistAPI?.getPlaylist) {
      const items = await paginate(
        async (offset, limit) => {
          const playlist = await platform.PlaylistAPI.getPlaylist(uri, { offset, limit });
          const contents = playlist?.contents ?? playlist;
          return {
            items: contents?.items ?? [],
            totalLength: contents?.totalLength ?? contents?.total,
          };
        },
        { signal },
      );
      return items.map((item) => normalise(item)).filter(Boolean);
    }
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
    const api = platform.LibraryAPI ?? platform.CollectionAPI;
    if (api?.getTracks) {
      const items = await paginate(
        async (offset, limit) => {
          const result = await api.getTracks({ offset, limit });
          if (Array.isArray(result)) return { items: result, totalLength: result.length };
          return {
            items: result?.items ?? [],
            totalLength: result?.totalLength ?? result?.total,
          };
        },
        { signal },
      );
      return items.map((item) => normalise(item)).filter(Boolean);
    }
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

  // De-duplicate: the same track can appear twice in a playlist.
  const seen = new Set();
  tracks = tracks.filter((track) => (seen.has(track.uri) ? false : seen.add(track.uri)));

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
  // Said outright, so a caller that needs the whole list (a count, say) never has to guess from the
  // shape of the tracks whether it got one. Not enumerable: the array still spreads and maps as-is.
  Object.defineProperty(enriched, 'renderedOnly', { value: renderedOnly });

  // A track with no record and no "Spotify has nothing" marker is one whose request failed. Caching
  // the list then would keep it missing until the page changes, so only a settled list is kept.
  const settled = enriched.every((track) => track.info || hasActiveNegativeMiss(track.id));
  if (!hadBatchError && settled && infoById.size > 0) {
    cache = { key: pathname, tracks: enriched };
  }
  return enriched;
}

/** Called when the page changes, cache is cleared, or the user asks for fresh data. */
export function clearContextCache() {
  cache = null;
}

onCacheCleared(clearContextCache);
