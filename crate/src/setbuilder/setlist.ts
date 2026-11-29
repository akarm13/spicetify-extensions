/**
 * "Order this list as a set" — actionable Set Planner in the slide-over drawer.
 *
 * Non-destructive by design: Diaton never reorders or mutates an existing playlist. It sequences
 * either the selected tracks or the full paginated playlist under one of three DJ arc presets,
 * highlights transition seams, and lets you preview, queue, save as a brand-new playlist, export
 * (M3U8 / Rekordbox XML / CSV / text), or download the set.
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
import { orderSet, scoreSeams, toCandidate } from './sequencer.ts';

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
 * Pure stateful Set Planner session: supports arc switching and one-click outlier exclusion.
 */
export function createPlannerSession(candidates, { startUri = null, arc = 'smooth' }: any = {}) {
  const pool = Array.isArray(candidates) ? candidates.slice() : [];
  let currentArc = ARC_PRESETS.some((p) => p.id === arc) ? arc : 'smooth';
  let excludeOutliers = false;
  let excludedUris = new Set();

  const compute = () => {
    const active = excludeOutliers ? pool.filter((t) => !excludedUris.has(t.uri)) : pool;
    const effectiveStart = startUri && active.some((t) => t.uri === startUri) ? startUri : null;
    const ordered = orderSet(active, { startUri: effectiveStart, arc: currentArc });
    const analysis = scoreSeams(ordered);
    return {
      ordered,
      analysis,
      arc: currentArc,
      excludeOutliers,
      excludedCount: excludeOutliers ? excludedUris.size : 0,
    };
  };

  let state = compute();

  return {
    getState() {
      return state;
    },
    setArc(nextArc) {
      if (!ARC_PRESETS.some((p) => p.id === nextArc)) return state;
      currentArc = nextArc;
      state = compute();
      return state;
    },
    toggleExcludeOutliers() {
      if (excludeOutliers) {
        excludeOutliers = false;
        excludedUris = new Set();
        state = compute();
        return state;
      }

      const nextExcluded = new Set();
      const targetIndices =
        state.analysis.outlierIndices.length > 0
          ? state.analysis.outlierIndices
          : state.analysis.roughIndices;

      for (const idx of targetIndices) {
        if (pool.length - nextExcluded.size <= 2) break;
        const track = state.ordered[idx];
        if (track?.uri) nextExcluded.add(track.uri);
      }

      if (nextExcluded.size > 0) {
        excludeOutliers = true;
        excludedUris = nextExcluded;
        state = compute();
      }
      return state;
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

  const render = () => {
    activeDlBtn = null;
    const state = session.getState();
    const { ordered, analysis, arc, excludeOutliers, excludedCount } = state;
    const roughCount = analysis.roughIndices.length;

    drawer.setSubtitle(
      [
        `${ordered.length} tracks`,
        leftOut.length > 0 ? `${leftOut.length} left out` : '',
        roughCount === 0
          ? 'every transition mixes'
          : `${roughCount} clash${roughCount === 1 ? '' : 'es'}`,
      ]
        .filter(Boolean)
        .join(' · '),
    );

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

    if (
      analysis.outlierIndices.length > 0 ||
      analysis.roughIndices.length > 0 ||
      excludedCount > 0
    ) {
      const controls = el('div', 'crate-drawer__actions');
      const outlierCount = analysis.outlierIndices.length || analysis.roughIndices.length;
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

    for (let i = 0; i < visible.length; i += 1) {
      if (i > 0) {
        const seam = analysis.seams[i - 1];
        if (seam) {
          const seamEl = el(
            'div',
            `crate-drawer__seam${seam.level === 'clash' ? ' crate-drawer__seam--rough' : ''}`,
            // A clash says what clashes, in Next Up's words; a clean seam just shows the move.
            seam.level === 'clash' ? `${transitionWord(seam)} · ${seam.summary}` : seam.summary,
          );
          list.appendChild(seamEl);
        }
      }

      const track = visible[i];
      const row = el('div', 'crate-drawer__row');
      row.setAttribute('role', 'button');
      row.tabIndex = 0;
      row.dataset.crateFocus = `row:${track.uri}`;
      row.title = 'Click to preview track';

      const indexNode = el('span', 'crate-picker__index', String(i + 1));
      const titleWrap = el('span', 'crate-picker__title');
      titleWrap.append(
        keyChip(track.camelot),
        el('span', null, track.artist ? `${track.title} — ${track.artist}` : track.title),
      );
      const meta = el('span', 'crate-picker__meta', formatBpm(track.tempo));

      row.append(indexNode, titleWrap, meta);

      const handlePreview = () => previewTrack(track.uri);
      row.addEventListener('click', handlePreview);
      row.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handlePreview();
        }
      });

      list.appendChild(row);
    }

    if (ordered.length > MAX_ROWS) {
      list.appendChild(
        el(
          'p',
          'crate-picker__hint',
          `Showing the first ${MAX_ROWS}. Queue, Save, and Export include all ${ordered.length} tracks.`,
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
      const presetLabel = ARC_PRESETS.find((p) => p.id === arc)?.label || 'Smooth';
      await saveAsNewPlaylist(
        `Diaton Set (${presetLabel})`,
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
      buildExportButtons(
        () => session.getState().ordered,
        `Diaton Set (${ARC_PRESETS.find((p) => p.id === arc)?.label || 'Smooth'})`,
      ),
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
