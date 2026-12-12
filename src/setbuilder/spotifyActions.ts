import { trackDb } from '../data/trackCache.ts';
import { tempoReadings } from '../music/theory.ts';
import { downloadedFilesByTrack } from '../spotify/bridge.ts';
import { ICON_PLAY } from '../ui/icons.ts';
import { el } from '../utils/dom.ts';
import { countLinked, exportCSV, exportM3U8, exportRekordboxXML } from './export.ts';
import { toCandidate } from './sequencer.ts';

/**
 * Shared Spotify playback, queue, playlist-creation, hydration, and export helpers used by both
 * Set Builder and Set Planner.
 */

export function notify(message, isError: any = false) {
  if (typeof Spicetify !== 'undefined' && Spicetify?.showNotification) {
    Spicetify.showNotification(message, isError);
  }
}

export function previewButton(uri) {
  const button = el('button', 'crate-btn crate-btn--ghost crate-btn--icon');
  button.type = 'button';
  button.dataset.crateFocus = `preview:${uri}`;
  button.innerHTML = ICON_PLAY;
  button.title = 'Preview';
  button.setAttribute('aria-label', 'Preview');
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    previewTrack(uri);
  });
  return button;
}

export function previewTrack(uri) {
  try {
    if (Spicetify?.Player?.playUri) {
      Spicetify.Player.playUri(uri);
      return true;
    }
    if (Spicetify?.Platform?.PlayerAPI?.play) {
      Spicetify.Platform.PlayerAPI.play({ uri });
      return true;
    }
  } catch (error) {
    notify(`Could not preview: ${error.message}`, true);
  }
  return false;
}

/** Append one or more track URIs to Spotify's playback queue without interrupting playback. */
export async function queueTracks(uris) {
  const list = (Array.isArray(uris) ? uris : [uris]).filter(Boolean);
  if (list.length === 0) return false;
  const payload = list.map((uri) => ({ uri }));
  try {
    if (typeof Spicetify?.Platform?.PlayerAPI?.addToQueue === 'function') {
      await Spicetify.Platform.PlayerAPI.addToQueue(payload);
      return true;
    }
    if (typeof Spicetify?.addToQueue === 'function') {
      await Spicetify.addToQueue(payload);
      return true;
    }
    notify('Queue API is not available in this Spotify client', true);
    return false;
  } catch (error) {
    notify(`Could not queue tracks: ${error.message}`, true);
    return false;
  }
}

/** Take tracks back out of Spotify's playback queue, for undoing an add. */
export async function unqueueTracks(uris) {
  const list = (Array.isArray(uris) ? uris : [uris]).filter(Boolean);
  if (list.length === 0) return false;
  try {
    if (typeof Spicetify?.removeFromQueue === 'function') {
      await Spicetify.removeFromQueue(list.map((uri) => ({ uri })));
      return true;
    }
    notify('This Spotify client cannot remove tracks from the queue; it is still queued', true);
    return false;
  } catch (error) {
    notify(`Could not remove from the queue: ${error.message}`, true);
    return false;
  }
}

/** Create a brand-new Spotify playlist with `uris`. Never mutates an existing playlist. */
export async function saveAsNewPlaylist(name, uris) {
  const list = (Array.isArray(uris) ? uris : []).filter(Boolean);
  if (list.length === 0) return null;

  const platform = Spicetify?.Platform;
  try {
    if (
      typeof platform?.RootlistAPI?.createPlaylist === 'function' &&
      typeof platform?.PlaylistAPI?.add === 'function'
    ) {
      const created = await platform.RootlistAPI.createPlaylist(name, { before: 'start' });
      const playlistUri = typeof created === 'string' ? created : created?.uri;
      if (!playlistUri) throw new Error('Spotify did not return a playlist URI');
      await platform.PlaylistAPI.add(playlistUri, list, { after: 'end' });
      notify(`Saved new playlist "${name}" (${list.length} tracks)`);
      return playlistUri;
    }

    if (typeof Spicetify?.CosmosAsync?.post === 'function') {
      const created = await Spicetify.CosmosAsync.post('https://api.spotify.com/v1/me/playlists', {
        name,
        public: false,
      });
      const playlistId = created?.id;
      const playlistUri = created?.uri || (playlistId ? `spotify:playlist:${playlistId}` : null);
      if (!playlistId) throw new Error('Spotify did not return a playlist ID');

      for (let i = 0; i < list.length; i += 100) {
        await Spicetify.CosmosAsync.post(
          `https://api.spotify.com/v1/playlists/${playlistId}/tracks`,
          { uris: list.slice(i, i + 100) },
        );
      }
      notify(`Saved new playlist "${name}" (${list.length} tracks)`);
      return playlistUri;
    }

    notify('Playlist creation is not available in this Spotify client', true);
    return null;
  } catch (error) {
    notify(`Could not save playlist: ${error.message}`, true);
    return null;
  }
}

/** Trigger a client-side file download for text exports (M3U8, Rekordbox XML, CSV). */
export function triggerFileDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = el('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function buildTrackMetaMap(tracks) {
  const map = new Map();
  for (const track of tracks || []) {
    if (!track?.uri) continue;
    map.set(track.uri, track);
  }
  return map;
}

export function hydrateCandidate(track) {
  const info = (track?.id ? trackDb[track.id] : null) ?? track?.info ?? null;
  const candidate = toCandidate(track, info ?? track);
  if (!candidate) return null;
  return {
    ...candidate,
    album: track.album || '',
    duration_ms: track.duration_ms ?? info?.duration_ms ?? null,
    isrc: track.isrc ?? info?.isrc ?? null,
    year: info?.release_date || track.year || '',
  };
}

function formatLine(index, track) {
  const tempo = tempoReadings(track.tempo);
  return `${index + 1}. ${track.artist ? `${track.artist} — ` : ''}${track.title} · ${track.camelot || '?'} · ${tempo.bpm} BPM`;
}

/** The order as plain text: the thing people actually want to hand to another tool. */
export function setlistText(order) {
  return order.map((track, index) => formatLine(index, track)).join('\n');
}

/** Title, artist and album for a track, from its row on the page or, failing that, the player. */
export function readDomTrackDetails(uri) {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') {
    return null;
  }
  for (const row of document.querySelectorAll<HTMLElement>('[data-crate-uri]')) {
    if (row?.dataset?.crateUri !== uri) continue;
    const title = row.querySelector?.('a[href*="/track/"]')?.textContent?.trim() || '';
    const artists = Array.from(row.querySelectorAll?.('a[href*="/artist/"]') ?? [])
      .map((node) => node.textContent?.trim())
      .filter(Boolean)
      .join(', ');
    const album = row.querySelector?.('a[href*="/album/"]')?.textContent?.trim() || '';
    return { title, artist: artists, album };
  }
  const playing = (globalThis as any).Spicetify?.Player?.data?.item;
  if (playing?.uri === uri && playing?.name) {
    const artist = (playing.artists || [])
      .map((a) => a?.name)
      .filter(Boolean)
      .join(', ');
    return { title: playing.name, artist, album: playing.album?.name || '' };
  }
  return null;
}

/** File name for an exported set: derived from the set's own name. */
export function setFileName(playlistName, ext) {
  const slug = String(playlistName || 'Diaton Set')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'diaton-set'}.${ext}`;
}

export function exportLinkNote(format, linked, total) {
  if (total === 0) return '';
  const app = format === 'xml' ? 'Rekordbox' : 'A player';
  if (linked === total) {
    return `Exported ${total} track${total === 1 ? '' : 's'}, all linked to your downloaded files.`;
  }
  const rest =
    format === 'xml'
      ? 'the rest carry name, key and BPM only'
      : 'the rest are Spotify links, which most players cannot open';
  if (linked === 0) {
    return `None of these ${total} tracks are downloaded. ${app} can only load files on this computer, so ${rest.replace('the rest', 'they')}.`;
  }
  return `Linked ${linked} of ${total} tracks to your downloaded files; ${rest}.`;
}

/** M3U8, Rekordbox XML, CSV and Copy text, shared by Set Builder and Set Planner. */
export function buildExportButtons(getOrder, playlistName) {
  const actions = el('div', 'crate-drawer__actions');

  const exportWithFiles = (button, format, build, mimeType) => {
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;
      try {
        const order = getOrder();
        const locations = await downloadedFilesByTrack();
        triggerFileDownload(build(order, locations), setFileName(playlistName, format), mimeType);
        const note = exportLinkNote(format, countLinked(order, locations), order.length);
        if (note) notify(note);
      } finally {
        button.disabled = false;
      }
    });
  };

  const m3uBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'M3U8');
  m3uBtn.type = 'button';
  m3uBtn.dataset.crateFocus = 'export:m3u8';
  exportWithFiles(
    m3uBtn,
    'm3u8',
    (order, locations) => exportM3U8(order, { title: playlistName, locations }),
    'audio/x-mpegurl;charset=utf-8',
  );

  const xmlBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Rekordbox XML');
  xmlBtn.type = 'button';
  xmlBtn.dataset.crateFocus = 'export:xml';
  exportWithFiles(
    xmlBtn,
    'xml',
    (order, locations) => exportRekordboxXML(order, { playlistName, locations }),
    'application/xml;charset=utf-8',
  );

  const csvBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'CSV');
  csvBtn.type = 'button';
  csvBtn.dataset.crateFocus = 'export:csv';
  csvBtn.addEventListener('click', () => {
    triggerFileDownload(
      exportCSV(getOrder()),
      setFileName(playlistName, 'csv'),
      'text/csv;charset=utf-8',
    );
  });

  const copyBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Copy text');
  copyBtn.type = 'button';
  copyBtn.dataset.crateFocus = 'export:text';
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(setlistText(getOrder()));
      copyBtn.textContent = 'Copied';
      setTimeout(() => {
        copyBtn.textContent = 'Copy text';
      }, 1500);
    } catch {
      copyBtn.textContent = 'Copy failed';
    }
  });

  actions.append(m3uBtn, xmlBtn, csvBtn, copyBtn);
  return actions;
}
