/**
 * "Order this list as a set" — actionable Set Planner in the slide-over drawer.
 *
 * Non-destructive by design: Diaton never reorders or mutates an existing playlist. It sequences
 * either the selected tracks or the full paginated playlist under one of three DJ arc presets,
 * highlights transition seams, and lets you preview, queue, save as a brand-new playlist, export
 * (M3U8 / Rekordbox XML / CSV / text), or download the set.
 *
 * The order is editable. A row can be moved by hand, locked where it is, or pinned as the start or
 * the end of the set. The rule that keeps this coherent: a locked or pinned track never moves
 * unless the user moves or releases it, and once anything has been moved by hand the order on
 * screen is kept until the user asks for it to be sequenced again with "Re-order".
 */

import { isBridgeConfigured } from '../config.ts';
import { trackDb } from '../data/trackCache.ts';
import { downloadTracks } from '../download/menu.ts';
import { formatBpm } from '../music/format.ts';
import { transitionWord } from '../music/mixing.ts';
import { tempoReadings } from '../music/theory.ts';
import { loadContextTracks } from '../spotify/contextTracks.ts';
import { getTrackInfoBatch } from '../spotify/metadata.ts';
import { keyChip } from '../ui/chip.ts';
import { el } from '../utils/dom.ts';
import { openDrawer } from './drawer.ts';
import { countLinked, exportCSV, exportM3U8, exportRekordboxXML } from './export.ts';
import { downloadedFilesByTrack } from '../spotify/bridge.ts';
import { fixedSlots, orderSet, scoreSeams, toCandidate } from './sequencer.ts';

const MAX_ROWS = 250;

export const ARC_PRESETS = [
  { id: 'smooth', label: 'Smooth' },
  { id: 'warmup-peak', label: 'Warm-up → Peak' },
  { id: 'peak-cooldown', label: 'Peak → Cooldown' },
];

function notify(message, isError: any = false) {
  if (typeof Spicetify !== 'undefined' && Spicetify?.showNotification) {
    Spicetify.showNotification(message, isError);
  }
}

/** Intentionally start playback on a track for auditioning. */
const PLAY_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M4 2.6v10.8a.6.6 0 0 0 .9.5l8.6-5.4a.6.6 0 0 0 0-1L4.9 2.1a.6.6 0 0 0-.9.5Z"/></svg>';

// Row tools in the set planner. Drawn here, like the play icon, so each stays next to its one use.
const START_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M2 2h1.5v12H2zM5.5 2.9v10.2a.5.5 0 0 0 .78.42l7.6-5.1a.5.5 0 0 0 0-.84l-7.6-5.1a.5.5 0 0 0-.78.42Z"/></svg>';
const END_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M12.5 2H14v12h-1.5zM2 2.9v10.2a.5.5 0 0 0 .78.42l7.6-5.1a.5.5 0 0 0 0-.84l-7.6-5.1A.5.5 0 0 0 2 2.9Z"/></svg>';
const LOCK_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path fill-rule="evenodd" d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h.5ZM6 7h4V5a2 2 0 0 0-4 0v2Z"/></svg>';

// How far the pointer travels before a press on a row becomes a drag and stops being a click.
const DRAG_THRESHOLD = 4;

/**
 * A play-icon Preview button. Icon-only so a drawer row keeps its width for the track name;
 * still named "Preview" for screen readers and on hover.
 */
export function previewButton(uri) {
  const button = el('button', 'crate-btn crate-btn--ghost crate-btn--icon');
  button.type = 'button';
  button.dataset.crateFocus = `preview:${uri}`;
  button.innerHTML = PLAY_ICON;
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

/**
 * Take tracks back out of Spotify's playback queue, for undoing an add. Fails soft: an older client
 * without the API leaves the queue as it is and says so.
 */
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

/**
 * Create a brand-new Spotify playlist with `uris`. Never mutates an existing playlist.
 */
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
  // The live record when it is still in memory, else the one the list was loaded with: on a long
  // list the memory cache has already evicted the first tracks by the time the last ones arrive.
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

/**
 * Pure stateful Set Planner session: the order as shown, and everything that can change it.
 *
 * Two kinds of order. A computed one, which follows the arc: switching arc, excluding outliers or
 * pinning a start re-sequences it straight away. And a manual one, from the first time a track is
 * moved by hand: from then on nothing re-sequences it except `reorder()`, so switching arc cannot
 * throw the user's work away. In both, a locked track keeps its position and a pinned track stays
 * first or last, through hand moves and through every re-sequencing; they are never excluded as
 * outliers either, since the user placed them on purpose.
 */
export function createPlannerSession(candidates, { startUri = null, arc = 'smooth' }: any = {}) {
  const pool = Array.isArray(candidates) ? candidates.slice() : [];
  let currentArc = ARC_PRESETS.some((p) => p.id === arc) ? arc : 'smooth';
  let excludeOutliers = false;
  let excludedUris = new Set();
  let pinnedStart = startUri && pool.some((t) => t.uri === startUri) ? startUri : null;
  let pinnedEnd = null;
  const locked = new Set();
  let manual = false;
  let order = [];
  let state;

  const activeTracks = () =>
    excludeOutliers ? pool.filter((t) => !excludedUris.has(t.uri)) : pool;
  const isHeld = (uri) => uri === pinnedStart || uri === pinnedEnd || locked.has(uri);
  // A locked track is fixed at the position it has in the order on screen right now.
  const constraints = () => ({
    startUri: pinnedStart,
    endUri: pinnedEnd,
    fixed: order
      .map((track, index) => ({ uri: track.uri, index }))
      .filter((entry) => locked.has(entry.uri)),
  });

  /** Sequence the unheld tracks afresh under the current arc. */
  const sequence = () => {
    order = orderSet(activeTracks(), { arc: currentArc, constraints: constraints() });
    manual = false;
  };

  /** Keep `freeSequence` in the order given, laid out around the held tracks. */
  const layOut = (freeSequence) => {
    const slots = fixedSlots(activeTracks(), constraints());
    let next = 0;
    order = slots.map((held) => held ?? freeSequence[next++]).filter(Boolean);
  };

  /** The tracks "Exclude outliers" would take out: never a held one, never down to under two. */
  const excludable = (analysis) => {
    const targets =
      analysis.outlierIndices.length > 0 ? analysis.outlierIndices : analysis.roughIndices;
    const uris = [];
    for (const index of targets) {
      const uri = order[index]?.uri;
      if (!uri || isHeld(uri)) continue;
      if (pool.length - uris.length <= 2) break;
      uris.push(uri);
    }
    return uris;
  };

  const snapshot = () => {
    const analysis = scoreSeams(order);
    const excludableUris = excludeOutliers ? [] : excludable(analysis);
    state = {
      ordered: order,
      analysis,
      arc: currentArc,
      excludeOutliers,
      excludedCount: excludeOutliers ? excludedUris.size : 0,
      excludableUris,
      excludableCount: excludableUris.length,
      manual,
      startUri: pinnedStart,
      endUri: pinnedEnd,
      lockedUris: new Set(locked),
    };
    return state;
  };

  /** The positions hand moves may use, in order: every one not held by a lock or a pin. */
  const freePositions = () => {
    const positions = [];
    order.forEach((track, index) => {
      if (!isHeld(track.uri)) positions.push(index);
    });
    return positions;
  };

  const moveToRank = (uri, pickRank) => {
    if (isHeld(uri)) return state;
    const positions = freePositions();
    const rank = positions.indexOf(order.findIndex((track) => track.uri === uri));
    if (rank < 0) return state;
    const target = Math.max(0, Math.min(positions.length - 1, pickRank(rank, positions)));
    if (target === rank) return state;

    const freeSequence = positions.map((index) => order[index]);
    const [moved] = freeSequence.splice(rank, 1);
    freeSequence.splice(target, 0, moved);
    layOut(freeSequence);
    manual = true;
    return snapshot();
  };

  const pin = (uri, which) => {
    if (!uri || !order.some((track) => track.uri === uri)) return state;
    const current = which === 'start' ? pinnedStart : pinnedEnd;
    if (current === uri) {
      // Pressing the pin again releases it. The track stays where it is, free to move.
      if (which === 'start') pinnedStart = null;
      else pinnedEnd = null;
      return snapshot();
    }
    // One track cannot open and close the set, and a pin replaces a lock.
    if (which === 'start') {
      if (pinnedEnd === uri) pinnedEnd = null;
      pinnedStart = uri;
    } else {
      if (pinnedStart === uri) pinnedStart = null;
      pinnedEnd = uri;
    }
    locked.delete(uri);
    // A computed order is sequenced again from the new pin; a manual one only has the pinned track
    // carried to its end of the list, everything else as it was.
    if (manual) layOut(order.filter((track) => !isHeld(track.uri)));
    else sequence();
    return snapshot();
  };

  sequence();
  snapshot();

  return {
    getState() {
      return state;
    },
    /** Select an arc. A computed order follows it at once; a manual one waits for `reorder()`. */
    setArc(nextArc) {
      if (!ARC_PRESETS.some((p) => p.id === nextArc)) return state;
      currentArc = nextArc;
      if (!manual) sequence();
      return snapshot();
    },
    /** Sequence again under the selected arc, around locked and pinned tracks. Ends manual order. */
    reorder() {
      sequence();
      return snapshot();
    },
    /**
     * Move a track by hand to `toIndex` (or the nearest position not held by a lock or a pin).
     * Held tracks stay exactly where they are, so a move steps over them.
     */
    move(uri, toIndex) {
      return moveToRank(uri, (_rank, positions) => {
        let nearest = 0;
        for (let i = 1; i < positions.length; i += 1) {
          if (Math.abs(positions[i] - toIndex) < Math.abs(positions[nearest] - toIndex))
            nearest = i;
        }
        return nearest;
      });
    },
    /** Move a track up (`-1`) or down (`+1`) to the next position that is not held. */
    moveBy(uri, delta) {
      return moveToRank(uri, (rank) => rank + delta);
    },
    /** Where `moveBy` would put the track, or -1 when it cannot move that way. */
    moveTarget(uri, delta) {
      if (isHeld(uri)) return -1;
      const positions = freePositions();
      const rank = positions.indexOf(order.findIndex((track) => track.uri === uri));
      const target = rank + delta;
      return rank >= 0 && target >= 0 && target < positions.length ? positions[target] : -1;
    },
    /** Lock a track at the position it is in, or release it. A pinned track is already held. */
    toggleLock(uri) {
      if (uri === pinnedStart || uri === pinnedEnd) return state;
      if (!order.some((track) => track.uri === uri)) return state;
      if (locked.has(uri)) locked.delete(uri);
      else locked.add(uri);
      return snapshot();
    },
    /** Pin a track as the first of the set; the same track again releases the pin. */
    setStart(uri) {
      return pin(uri, 'start');
    },
    /** Pin a track as the last of the set; the same track again releases the pin. */
    setEnd(uri) {
      return pin(uri, 'end');
    },
    toggleExcludeOutliers() {
      if (excludeOutliers) {
        const restored = pool.filter((track) => excludedUris.has(track.uri));
        const kept = order.filter((track) => !isHeld(track.uri));
        excludeOutliers = false;
        excludedUris = new Set();
        // Back into a manual order they go at the end, where they disturb nothing.
        if (manual) layOut([...kept, ...restored]);
        else sequence();
        return snapshot();
      }

      if (state.excludableUris.length === 0) return state;
      excludeOutliers = true;
      excludedUris = new Set(state.excludableUris);
      if (manual) layOut(order.filter((t) => !isHeld(t.uri) && !excludedUris.has(t.uri)));
      else sequence();
      return snapshot();
    },
  };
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

/**
 * Resolve either multi-selected tracks directly (`uris.length > 1`) or the full paginated context.
 */
/** The tracks that cannot be ordered because Spotify has no key or BPM for them. */
export function tracksLeftOut(tracks, candidates) {
  const kept = new Set((candidates || []).map((candidate) => candidate.uri));
  return (tracks || []).filter((track) => track?.uri && !kept.has(track.uri));
}

function leftOutNotice(leftOut) {
  const count = leftOut.length;
  const details = el('details', 'crate-drawer__leftout');
  const summary = el(
    'summary',
    'crate-drawer__leftout-summary',
    `${count} track${count === 1 ? ' is' : 's are'} left out: Spotify has no key or BPM for ${count === 1 ? 'it' : 'them'}`,
  );
  summary.dataset.crateFocus = 'leftout';
  details.appendChild(summary);
  const list = el('ul', 'crate-drawer__leftout-list');
  for (const track of leftOut) {
    list.appendChild(
      el('li', '', track.artist ? `${track.artist} — ${track.title}` : track.title || track.uri),
    );
  }
  details.appendChild(list);
  return details;
}

export async function resolvePlannerTracks(uris, { signal, onProgress }: any = {}) {
  const uniqueSelected = Array.from(
    new Set(
      (Array.isArray(uris) ? uris : []).filter(
        (u) => typeof u === 'string' && u.startsWith('spotify:track:'),
      ),
    ),
  );

  if (uniqueSelected.length > 1) {
    const ids = uniqueSelected.map((uri) => uri.split(':')[2]).filter(Boolean);
    const missingIds = ids.filter((id) => !trackDb[id]);
    if (missingIds.length > 0) {
      onProgress?.({ done: 0, total: missingIds.length });
      await getTrackInfoBatch(missingIds, { signal });
      onProgress?.({ done: missingIds.length, total: missingIds.length });
    }
    if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError');

    return uniqueSelected.map((uri) => {
      const dom = readDomTrackDetails(uri);
      const id = uri.split(':')[2];
      return {
        uri,
        id,
        // Never a raw Spotify ID: it would end up in the drawer and the saved playlist's name.
        title: dom?.title || 'Unknown track',
        artist: dom?.artist || '',
        album: dom?.album || '',
        duration_ms: trackDb[id]?.duration_ms ?? null,
      };
    });
  }

  return loadContextTracks({ signal, onProgress });
}

/**
 * File name for an exported set: the set's own name, so "Diaton Set (Smooth)" saves as
 * `diaton-set-smooth.m3u8` and two exports do not overwrite each other.
 */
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

/**
 * What an export that points at audio files can honestly claim. Rekordbox and most players load
 * audio from disk, so a track that was never downloaded travels as name, key and BPM only, and the
 * user should hear that from Diaton, not find out from a list of missing files.
 */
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

/** M3U8, Rekordbox XML, CSV and Copy text, the same in the set builder and the set planner. */
export function buildExportButtons(getOrder, playlistName) {
  const actions = el('div', 'crate-drawer__actions');

  // Looks up downloaded files first, so the export can point at them. The lookup never throws and
  // comes back empty without the local helper; the export then links nothing and says so.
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

  const m3uBtn = el('button', 'crate-btn crate-btn--ghost', 'M3U8');
  m3uBtn.type = 'button';
  m3uBtn.dataset.crateFocus = 'export:m3u8';
  exportWithFiles(
    m3uBtn,
    'm3u8',
    (order, locations) => exportM3U8(order, { title: playlistName, locations }),
    'audio/x-mpegurl;charset=utf-8',
  );

  const xmlBtn = el('button', 'crate-btn crate-btn--ghost', 'Rekordbox XML');
  xmlBtn.type = 'button';
  xmlBtn.dataset.crateFocus = 'export:xml';
  exportWithFiles(
    xmlBtn,
    'xml',
    (order, locations) => exportRekordboxXML(order, { playlistName, locations }),
    'application/xml;charset=utf-8',
  );

  const csvBtn = el('button', 'crate-btn crate-btn--ghost', 'CSV');
  csvBtn.type = 'button';
  csvBtn.dataset.crateFocus = 'export:csv';
  csvBtn.addEventListener('click', () => {
    triggerFileDownload(
      exportCSV(getOrder()),
      setFileName(playlistName, 'csv'),
      'text/csv;charset=utf-8',
    );
  });

  const copyBtn = el('button', 'crate-btn crate-btn--ghost', 'Copy text');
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

/** Put keyboard focus on a track's row in the planner list. */
function focusRow(container, uri) {
  for (const node of container?.querySelectorAll?.('[data-crate-focus]') ?? []) {
    if (node.dataset?.crateFocus === `row:${uri}`) {
      node.focus?.();
      return;
    }
  }
}

/**
 * Where a row dragged from `from` lands when the pointer is at height `y`: above the middle of a
 * row means before it, below the middle of the last row means the end. Returned as the index the
 * dragged row itself ends up at.
 */
export function dropIndex(rects, from, y) {
  let slot = rects.length;
  for (let i = 0; i < rects.length; i += 1) {
    if (y < rects[i].top + rects[i].height / 2) {
      slot = i;
      break;
    }
  }
  // Taking the row out first shifts every later slot up by one.
  return Math.max(0, Math.min(rects.length - 1, slot > from ? slot - 1 : slot));
}

/**
 * Pointer drag for one planner row. A press that travels becomes a drag: the row is marked, the
 * row it would land beside shows a line, and letting go reports the landing index to `onDrop`.
 * A press that does not travel stays an ordinary click.
 */
function attachRowDrag(row, index, rows, { onDrop }: any) {
  let drag = null; // { y, active, target }

  const mark = (target) => {
    for (const node of rows)
      node.classList.remove('crate-plan__row--drop-before', 'crate-plan__row--drop-after');
    if (target === null || target === index) return;
    rows[target]?.classList.add(
      target < index ? 'crate-plan__row--drop-before' : 'crate-plan__row--drop-after',
    );
  };
  const finish = () => {
    row.classList.remove('crate-plan__row--dragging');
    mark(null);
    drag = null;
  };

  row.addEventListener('pointerdown', (event) => {
    // Primary button only, and never from one of the row's own buttons.
    if (event.button > 0 || event.target?.closest?.('button')) return;
    drag = { y: event.clientY, active: false, target: index };
    try {
      row.setPointerCapture?.(event.pointerId);
    } catch {
      // Without capture the drag still works while the pointer stays over the list.
    }
  });
  row.addEventListener('pointermove', (event) => {
    if (!drag) return;
    if (!drag.active) {
      if (Math.abs(event.clientY - drag.y) < DRAG_THRESHOLD) return;
      drag.active = true;
      row.classList.add('crate-plan__row--dragging');
    }
    event.preventDefault?.();
    drag.target = dropIndex(
      rows.map((node) => node.getBoundingClientRect()),
      index,
      event.clientY,
    );
    mark(drag.target);
  });
  row.addEventListener('pointerup', () => {
    if (!drag) return;
    const { active, target } = drag;
    finish();
    if (active) onDrop(target);
  });
  row.addEventListener('pointercancel', finish);
}

export async function openSetPlanner(uris) {
  const selected = Array.isArray(uris) ? uris : uris ? [uris] : [];
  const startUri = selected.length === 1 ? selected[0] : null;
  const isSelectionMode = selected.length > 1;

  const drawer = openDrawer({
    title: 'Order as a set',
    subtitle: isSelectionMode ? `${selected.length} selected tracks` : 'Reading the list…',
    body: el('p', 'crate-drawer__empty', 'Reading track list…'),
  });

  let tracks;
  try {
    tracks = await resolvePlannerTracks(selected, {
      signal: drawer.signal,
      onProgress: ({ done, total }: any) => {
        if (drawer.signal.aborted) return;
        if (total > 0) {
          // The count goes in the subtitle, the drawer's live status line, so it is announced.
          drawer.setSubtitle(`Loading track details… ${done} / ${total}`);
          drawer.setBody(el('p', 'crate-drawer__empty', 'Loading track details…'));
        }
      },
    });
  } catch (error) {
    if (error?.name === 'AbortError' || drawer.signal.aborted) return;
    drawer.close();
    notify(`Could not read the list: ${error.message}`, true);
    return;
  }

  if (drawer.signal.aborted) return;

  const candidates = tracks.map(hydrateCandidate).filter(Boolean);
  const leftOut = tracksLeftOut(tracks, candidates);
  if (candidates.length < 2) {
    drawer.setSubtitle('Not enough analysed tracks');
    drawer.setBody(
      el('p', 'crate-drawer__empty', 'Not enough tracks with key and BPM data to order a set.'),
    );
    return;
  }

  const session = createPlannerSession(candidates, { startUri });
  let downloadStatus = '';
  let downloading = false;
  let activeDlBtn = null;
  // What the last edit did, for the status line; shown by the next render and then dropped.
  let announcement = '';
  let dragJustEnded = false;

  const render = () => {
    activeDlBtn = null;
    const state = session.getState();
    const { ordered, analysis, arc, excludeOutliers, excludedCount, manual } = state;
    const roughCount = analysis.roughIndices.length;
    const arcLabel = ARC_PRESETS.find((p) => p.id === arc)?.label || 'Smooth';
    // A set ordered by hand is not the arc's order, so it is not saved under the arc's name.
    const setName = `Diaton Set (${manual ? 'Custom' : arcLabel})`;

    // The subtitle is the drawer's live status line, so what a move or a lock just did is said
    // there, once, after the counts it changed.
    drawer.setSubtitle(
      [
        `${ordered.length} tracks`,
        leftOut.length > 0 ? `${leftOut.length} left out` : '',
        roughCount === 0
          ? 'every transition mixes'
          : `${roughCount} clash${roughCount === 1 ? '' : 'es'}`,
        manual ? 'your order' : '',
        announcement,
      ]
        .filter(Boolean)
        .join(' · '),
    );
    announcement = '';

    const bodyFrag = el('div');

    // Say which tracks are missing from the set, and why, before anything is saved or exported.
    if (leftOut.length > 0) bodyFrag.appendChild(leftOutNotice(leftOut));

    // Arc preset selector.
    const arcSection = el('div', 'crate-drawer__section');
    const pills = el('div', 'crate-drawer__pills');
    for (const preset of ARC_PRESETS) {
      const pill = el(
        'button',
        `crate-drawer__pill${preset.id === arc ? ' crate-drawer__pill--active' : ''}`,
        preset.label,
      );
      pill.type = 'button';
      pill.dataset.crateFocus = `arc:${preset.id}`;
      pill.setAttribute('aria-pressed', String(preset.id === arc));
      pill.addEventListener('click', () => {
        session.setArc(preset.id);
        render();
      });
      pills.appendChild(pill);
    }
    arcSection.appendChild(pills);

    // Once a track has been moved by hand the arc no longer reorders on its own: say so, and offer
    // the one action that does.
    if (manual) {
      const notice = el('div', 'crate-plan__notice');
      notice.appendChild(
        el(
          'span',
          '',
          `You moved tracks by hand, so this order is kept. Re-order sequences it again as ${arcLabel}; locked and pinned tracks stay where they are.`,
        ),
      );
      const reorderBtn = el('button', 'crate-btn crate-btn--small', 'Re-order');
      reorderBtn.type = 'button';
      reorderBtn.dataset.crateFocus = 'reorder';
      reorderBtn.addEventListener('click', () => {
        session.reorder();
        announcement = `re-ordered as ${arcLabel}`;
        render();
      });
      notice.appendChild(reorderBtn);
      arcSection.appendChild(notice);
    }

    if (state.excludableCount > 0 || excludedCount > 0) {
      const controls = el('div', 'crate-drawer__actions');
      const outlierCount = state.excludableCount;
      const outlierLabel = excludeOutliers
        ? `Restore ${excludedCount} excluded`
        : `Exclude ${outlierCount} outlier${outlierCount === 1 ? '' : 's'}`;
      const outlierBtn = el('button', 'crate-btn crate-btn--ghost', outlierLabel);
      outlierBtn.type = 'button';
      outlierBtn.dataset.crateFocus = 'outliers';
      outlierBtn.addEventListener('click', () => {
        session.toggleExcludeOutliers();
        render();
      });
      controls.appendChild(outlierBtn);
      arcSection.appendChild(controls);
    }
    bodyFrag.appendChild(arcSection);

    // Ordered track list with inline transition seams.
    const list = el('div', 'crate-drawer__list');
    const visible = ordered.slice(0, MAX_ROWS);
    const rowNodes = [];

    list.appendChild(
      el(
        'p',
        'crate-picker__hint',
        'Drag a track to move it, or focus it and press Alt+↑ or Alt+↓. Lock a track to keep it where it is when the set is re-ordered.',
      ),
    );

    const place = (uri) => session.getState().ordered.findIndex((t) => t.uri === uri) + 1;
    const afterEdit = (uri, text) => {
      announcement = text;
      render();
      // The row was rebuilt; keyboard focus goes back to the control it was on, and after a drag,
      // where nothing in the list had it, to the moved row.
      if (!drawer.bodyEl.contains?.(document.activeElement)) focusRow(drawer.bodyEl, uri);
    };
    const moveByKey = (track, delta) => {
      const target = session.moveTarget(track.uri, delta);
      // Only rows on screen can be edited; a move may not carry one past the last of them.
      if (target < 0 || target >= visible.length) return;
      session.moveBy(track.uri, delta);
      afterEdit(track.uri, `${track.title} moved to ${place(track.uri)} of ${ordered.length}`);
    };

    for (let i = 0; i < visible.length; i += 1) {
      if (i > 0) {
        const seam = analysis.seams[i - 1];
        if (seam) {
          const seamEl = el(
            'div',
            `crate-drawer__seam${seam.level === 'clash' ? ' crate-drawer__seam--rough' : ''}`,
            // A clash says what clashes, in Next Up's words; a clean seam just shows the move (and
            // the meter to check, which the summary carries itself).
            seam.level === 'clash' ? `${transitionWord(seam)} · ${seam.summary}` : seam.summary,
          );
          list.appendChild(seamEl);
        }
      }

      const track = visible[i];
      const isStart = state.startUri === track.uri;
      const isEnd = state.endUri === track.uri;
      const isLocked = state.lockedUris.has(track.uri);
      const held = isStart || isEnd || isLocked;

      const row = el(
        'div',
        `crate-drawer__row crate-plan__row${held ? ' crate-plan__row--held' : ''}`,
      );
      // A group, not a button: it holds buttons of its own. Its name is the whole line, with what
      // holds it in place, so a screen reader hears the same thing the row shows.
      row.setAttribute('role', 'group');
      row.setAttribute(
        'aria-label',
        [
          `${i + 1}. ${track.artist ? `${track.title} — ${track.artist}` : track.title}`,
          track.camelot,
          formatBpm(track.tempo),
          isStart ? 'start of the set' : isEnd ? 'end of the set' : isLocked ? 'locked' : '',
        ]
          .filter(Boolean)
          .join(', '),
      );
      row.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
      row.tabIndex = 0;
      row.dataset.crateFocus = `row:${track.uri}`;
      row.title = held
        ? 'Click to preview. Unlock or unpin to move.'
        : 'Click to preview. Drag, or press Alt+↑ or Alt+↓, to move.';

      const indexNode = el('span', 'crate-picker__index', String(i + 1));
      const titleWrap = el('span', 'crate-picker__title');
      titleWrap.append(
        keyChip(track.camelot),
        el('span', null, track.artist ? `${track.title} — ${track.artist}` : track.title),
      );
      const meta = el('span', 'crate-picker__meta', formatBpm(track.tempo));

      // What holds the row, shown whether or not its tools are (they appear on hover and focus).
      const flag = el('span', 'crate-plan__flag');
      if (isStart) flag.textContent = 'Start';
      else if (isEnd) flag.textContent = 'End';
      else if (isLocked) flag.innerHTML = LOCK_ICON;

      const tool = (key, icon, label, pressed, onPress) => {
        const button = el('button', 'crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool');
        button.type = 'button';
        button.dataset.crateFocus = `${key}:${track.uri}`;
        button.innerHTML = icon;
        button.title = label;
        button.setAttribute('aria-label', `${label}: ${track.title}`);
        button.setAttribute('aria-pressed', String(pressed));
        button.addEventListener('click', (event) => {
          // The row itself previews on click; a tool is not a click on the row.
          event.stopPropagation();
          onPress();
        });
        return button;
      };
      const tools = el('span', 'crate-drawer__actions crate-plan__tools');
      const lockBtn = tool(
        'lock',
        LOCK_ICON,
        isLocked ? 'Unlock' : 'Lock in place',
        isLocked,
        () => {
          session.toggleLock(track.uri);
          afterEdit(track.uri, `${track.title} ${isLocked ? 'unlocked' : `locked at ${i + 1}`}`);
        },
      );
      // A pin already holds the track; the lock has nothing to add until the pin is released.
      lockBtn.disabled = isStart || isEnd;
      tools.append(
        tool('start', START_ICON, isStart ? 'Unpin from the start' : 'Start here', isStart, () => {
          session.setStart(track.uri);
          afterEdit(track.uri, `${track.title} ${isStart ? 'unpinned' : 'starts the set'}`);
        }),
        tool('end', END_ICON, isEnd ? 'Unpin from the end' : 'End here', isEnd, () => {
          session.setEnd(track.uri);
          afterEdit(track.uri, `${track.title} ${isEnd ? 'unpinned' : 'ends the set'}`);
        }),
        lockBtn,
      );

      row.append(indexNode, titleWrap, flag, meta, tools);

      const handlePreview = () => previewTrack(track.uri);
      row.addEventListener('click', () => {
        // The click that ends a drag is the drop, not a request to play the track.
        if (dragJustEnded) return;
        handlePreview();
      });
      row.addEventListener('keydown', (event) => {
        // Keys pressed on one of the row's own buttons are that button's.
        if (event.target !== row) return;
        if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
          event.preventDefault();
          event.stopPropagation();
          moveByKey(track, event.key === 'ArrowUp' ? -1 : 1);
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handlePreview();
        }
      });

      if (!held) {
        attachRowDrag(row, i, rowNodes, {
          onDrop: (toIndex) => {
            dragJustEnded = true;
            setTimeout(() => {
              dragJustEnded = false;
            }, 0);
            if (toIndex === i) return;
            session.move(track.uri, toIndex);
            // Dropped where only held tracks are, it has nowhere to go and stays put.
            if (place(track.uri) === i + 1) return;
            afterEdit(
              track.uri,
              `${track.title} moved to ${place(track.uri)} of ${ordered.length}`,
            );
            focusRow(drawer.bodyEl, track.uri);
          },
        });
      }

      rowNodes.push(row);
      list.appendChild(row);
    }

    if (ordered.length > MAX_ROWS) {
      list.appendChild(
        el(
          'p',
          'crate-picker__hint',
          `Showing the first ${MAX_ROWS}; only these can be moved, locked or pinned. Queue, Save, and Export include all ${ordered.length} tracks.`,
        ),
      );
    }
    bodyFrag.appendChild(list);
    drawer.setBody(bodyFrag);

    // Footer actions (non-destructive outputs).
    const footFrag = el('div');
    const primaryActions = el('div', 'crate-drawer__actions');

    const queueBtn = el('button', 'crate-btn crate-btn--primary', 'Queue in Spotify');
    queueBtn.type = 'button';
    queueBtn.dataset.crateFocus = 'queue';
    queueBtn.addEventListener('click', async () => {
      const ok = await queueTracks(ordered.map((t) => t.uri));
      if (ok) notify(`Queued ${ordered.length} tracks in Spotify`);
    });

    const saveBtn = el('button', 'crate-btn', 'Save as new playlist');
    saveBtn.type = 'button';
    saveBtn.dataset.crateFocus = 'save';
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      await saveAsNewPlaylist(
        setName,
        ordered.map((t) => t.uri),
      );
      saveBtn.disabled = false;
    });

    primaryActions.append(queueBtn, saveBtn);

    if (isBridgeConfigured()) {
      const dlBtn = el(
        'button',
        'crate-btn',
        downloading ? `Downloading ${downloadStatus}` : 'Download set',
      );
      dlBtn.type = 'button';
      dlBtn.dataset.crateFocus = 'download';
      dlBtn.disabled = downloading;
      activeDlBtn = dlBtn;
      dlBtn.addEventListener('click', async () => {
        downloading = true;
        downloadStatus = `0 / ${ordered.length}`;
        render();
        await downloadTracks(
          ordered.map((t) => t.uri),
          {
            trackMetaMap: buildTrackMetaMap(ordered),
            onProgress: ({ done, total }: any) => {
              downloadStatus = `${done} / ${total}`;
              if (activeDlBtn) activeDlBtn.textContent = `Downloading ${downloadStatus}`;
            },
          },
        );
        downloading = false;
        downloadStatus = '';
        if (!drawer.signal.aborted) render();
      });
      primaryActions.appendChild(dlBtn);
    }

    footFrag.append(
      primaryActions,
      buildExportButtons(() => session.getState().ordered, setName),
    );
    drawer.setFooter(footFrag);
  };

  render();
}

export function registerSetlistMenu() {
  const item = new Spicetify.ContextMenu.Item(
    'Order this list as a set',
    (uris) => openSetPlanner(uris),
    (uris) =>
      Array.isArray(uris) &&
      uris.length > 0 &&
      uris.every((uri) => uri.startsWith('spotify:track:')),
    Spicetify.SVGIcons?.queue,
  );
  item.register();

  return () => {
    item.deregister?.();
  };
}
