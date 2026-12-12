/**
 * Canonical Spotify URI parser wrapping `Spicetify.URI` (with pure fallback for Node tests).
 *
 * Eliminates repetitive `.startsWith('spotify:track:')` and `.split(':')[2]` calls across the
 * codebase while handling both `spotify:<type>:<id>` URIs and `https://open.spotify.com/...` URLs.
 */

const TRACK_URI_RE = /^spotify:track:([A-Za-z0-9_-]+)$/;
const PLAYLIST_URI_RE = /^spotify:(?:user:[^:]+:)?playlist:([A-Za-z0-9_-]+)$/;
const TRACK_URL_RE = /\/track\/([A-Za-z0-9]{22})/;

function trySpicetifyUri(raw: string): any | null {
  try {
    const uriApi = (globalThis as any).Spicetify?.URI;
    if (typeof uriApi?.fromString === 'function') {
      return uriApi.fromString(raw);
    }
  } catch {
    // Fall back to regex parsing below.
  }
  return null;
}

/** Extracts the base62 track ID from a Spotify track URI or URL, or null if not a track. */
export function parseTrackId(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  const trimmed = value.trim();
  const direct = TRACK_URI_RE.exec(trimmed);
  if (direct) return direct[1];

  const parsed = trySpicetifyUri(trimmed);
  if (parsed && parsed.type === 'track' && typeof parsed.id === 'string' && parsed.id) {
    return parsed.id;
  }

  const fromUrl = TRACK_URL_RE.exec(trimmed);
  return fromUrl ? fromUrl[1] : null;
}

/** True when `value` is a Spotify track URI (`spotify:track:<id>`), never a local file or episode. */
export function isTrackUri(value: unknown): value is string {
  return typeof value === 'string' && TRACK_URI_RE.test(value.trim());
}

/** True when `value` is a Spotify local file URI. */
export function isLocalUri(value: unknown): boolean {
  return typeof value === 'string' && value.trim().startsWith('spotify:local:');
}

/** Extracts the playlist ID from a Spotify playlist URI, or null if invalid. */
export function parsePlaylistId(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  const trimmed = value.trim();
  const direct = PLAYLIST_URI_RE.exec(trimmed);
  if (direct) return direct[1];

  const parsed = trySpicetifyUri(trimmed);
  if (
    parsed &&
    (parsed.type === 'playlist' || parsed.type === 'playlist-v2') &&
    typeof parsed.id === 'string' &&
    parsed.id
  ) {
    return parsed.id;
  }
  return null;
}

/** True when `value` is a Spotify playlist URI. */
export function isPlaylistUri(value: unknown): value is string {
  return parsePlaylistId(value) !== null;
}

/** Canonical `spotify:track:<id>` URI from an ID or track URI/URL. */
export function toTrackUri(idOrUri: string): string | null {
  const id = parseTrackId(idOrUri) ?? (/^[A-Za-z0-9]{22}$/.test(idOrUri) ? idOrUri : null);
  return id ? `spotify:track:${id}` : null;
}
