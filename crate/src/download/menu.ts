import { CONFIG, DOWNLOAD_FORMATS, DOWNLOAD_FORMAT_BY_ID, isBridgeConfigured } from '../config.ts';
import { trackDb } from '../data/trackCache.ts';
import { camelotFromKey, keyName } from '../music/theory.ts';
import {
  createJob,
  deleteJob,
  fetchFile,
  fileNameFor,
  helperStatus,
  helperVersionMessage,
  isLocalHelper,
  signedUrl,
  spotifyTrackUrl,
  tidalTrackUrl,
  waitForJob,
} from '../spotify/bridge.ts';
import { openSettings } from '../ui/settings.ts';
import { el } from '../utils/dom.ts';
import { ensureWritable, hasFileInFolder, loadFolder, writeIntoFolder } from './folder.ts';
import { enqueueDownloadBatch } from './progress.ts';

/**
 * Right-click a track (or download a whole set) -> fetch the matched lossless copy via the bridge.
 *
 * The work happens in the download helper (it owns the Tidal session). With the local helper the
 * file is written straight into the user's folder, so this module only reports where it went. With
 * a remote bridge it also pulls the file down. Either way it never clobbers the clipboard or
 * overlaps modals.
 */

/** How long a passing helper check is trusted before a Download checks again. */
const HELPER_READY_TTL_MS = 60_000;

let lastReadyByNeed: Record<string, number> = {};
let warnedOutdated = false;

/**
 * True when the helper answers and has everything it needs. A failure opens the setup checklist in
 * settings, so a right-click Download always leads somewhere useful. A pass is remembered briefly,
 * so a batch does not re-check before every track.
 *
 * A helper older than this version of Diaton needs still downloads, so it passes; the user is told
 * once per session that it is out of date and where to update it.
 */
export async function ensureHelperReady({
  format = CONFIG.downloadFormat,
  statusFn = helperStatus,
  openSettingsFn = openSettings,
  notifyFn = notify,
  now = Date.now,
}: any = {}) {
  const needKey = DOWNLOAD_FORMAT_BY_ID[format]?.needsFfmpeg ? 'ffmpeg' : 'native';
  if (now() - (lastReadyByNeed[needKey] || 0) < HELPER_READY_TTL_MS) return true;
  const status = await statusFn({ format });
  if (status.ready) {
    lastReadyByNeed[needKey] = now();
    if (needKey === 'ffmpeg') lastReadyByNeed.native = now();
    if (status.outdated && !warnedOutdated) {
      warnedOutdated = true;
      notifyFn(helperVersionMessage(status.version, { local: status.local, short: true }), true);
    }
    return true;
  }
  const missing = status.steps.find((step) => !step.ok && !step.advisory);
  notifyFn(
    status.reachable
      ? `Downloads need one more step: ${missing?.label ?? 'setup'}`
      : status.local
        ? 'Downloads need the Diaton helper. Setup is in Diaton settings.'
        : `The bridge did not answer: ${status.error || 'check its URL and token'}`,
    true,
  );
  openSettingsFn({ section: 'downloads' });
  return false;
}

export function forgetHelperReady() {
  lastReadyByNeed = {};
}

/** Let the out-of-date notice show again. For tests: a session shows it once. */
export function forgetHelperVersionNotice() {
  warnedOutdated = false;
}

function notify(message, isError: any = false) {
  if (typeof Spicetify !== 'undefined' && Spicetify?.showNotification) {
    Spicetify.showNotification(message, isError, isError ? 6000 : 4000);
  }
}

function formatSampleRate(hz) {
  if (typeof hz !== 'number' || !Number.isFinite(hz) || hz <= 0) return '';
  const khz = Math.round((hz / 1000) * 10) / 10;
  return Number.isInteger(khz) ? `${khz} kHz` : `${khz.toFixed(1)} kHz`;
}

export function describeAudio(audio) {
  if (!audio) return '';
  const codec = audio.codec ? String(audio.codec).toUpperCase() : '';
  const bits = audio.bit_depth ?? audio.bits_per_sample;
  const depth = bits ? `${bits}-bit` : '';
  const rawBitrate = audio.bitrate;
  const kbps =
    !depth && typeof rawBitrate === 'number' && Number.isFinite(rawBitrate) && rawBitrate > 0
      ? `${Math.round(rawBitrate / 1000)} kbps`
      : '';
  const rate = formatSampleRate(audio.sample_rate_hz ?? audio.sample_rate);
  const spec = [depth || kbps, rate].filter(Boolean).join('/');
  return [codec, spec].filter(Boolean).join(' ');
}

/** Title first, as Spotify and the set drawers show a track. Text meant for other tools (Copy text,
 * M3U) uses the tracklist order, artist first, instead. */
function describeTrack(track) {
  if (!track) return 'track';
  const artist = track.artist || (Array.isArray(track.artists) ? track.artists.join(', ') : '');
  if (!track.title) return artist || 'track';
  return artist ? `${track.title} — ${artist}` : track.title;
}

function formatDuration(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return '';
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function formatDurationDelta(candidateSeconds, expectedDurationMs) {
  if (
    typeof candidateSeconds !== 'number' ||
    !Number.isFinite(candidateSeconds) ||
    typeof expectedDurationMs !== 'number' ||
    !Number.isFinite(expectedDurationMs) ||
    expectedDurationMs <= 0
  ) {
    return null;
  }
  const delta = Math.round(candidateSeconds - expectedDurationMs / 1000);
  const label = delta === 0 ? '±0s' : `${delta > 0 ? '+' : ''}${delta}s`;
  return { delta, label, rough: Math.abs(delta) > 5 };
}

function readDomTrackMeta(uri) {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null;
  const rows = document.querySelectorAll?.('[data-crate-uri]') ?? [];
  for (const row of rows) {
    if (row?.dataset?.crateUri !== uri) continue;
    const title = row.querySelector?.('a[href*="/track/"]')?.textContent?.trim() || '';
    const artistLinks = Array.from(row.querySelectorAll?.('a[href*="/artist/"]') ?? [])
      .map((node: any) => node.textContent?.trim())
      .filter(Boolean);
    const album = row.querySelector?.('a[href*="/album/"]')?.textContent?.trim() || '';
    return { title, artist: artistLinks.join(', '), album };
  }
  return null;
}

function lookupMetaHint(trackMetaMap, uri, id) {
  if (!trackMetaMap) return null;
  if (typeof trackMetaMap.get === 'function') {
    return trackMetaMap.get(uri) ?? trackMetaMap.get(id) ?? null;
  }
  if (typeof trackMetaMap === 'object') {
    return trackMetaMap[uri] ?? trackMetaMap[id] ?? null;
  }
  return null;
}

/**
 * Assemble Spotify track + DJ analysis metadata to send to the bridge for ISRC/duration matching
 * and lossless DJ tagging.
 */
export function buildTrackMetadata(uri, trackMetaMap: any = null) {
  const id = String(uri || '').split(':')[2] || '';
  const info = id ? trackDb[id] : null;
  const hint = lookupMetaHint(trackMetaMap, uri, id);
  const domMeta = !hint?.title || !hint?.artist ? readDomTrackMeta(uri) : null;

  const meta: any = {};
  const title = hint?.title || domMeta?.title || '';
  const artist = hint?.artist || domMeta?.artist || '';
  const album = hint?.album || domMeta?.album || '';
  const isrc = hint?.isrc ?? info?.isrc ?? null;
  const durationMs =
    Number.isFinite(hint?.duration_ms) && hint.duration_ms > 0
      ? hint.duration_ms
      : Number.isFinite(info?.duration_ms) && info.duration_ms > 0
        ? info.duration_ms
        : null;
  const bpm =
    Number.isFinite(info?.tempo) && info.tempo > 0
      ? info.tempo
      : Number.isFinite(hint?.tempo) && hint.tempo > 0
        ? hint.tempo
        : null;
  const camelot = (info ? camelotFromKey(info.key, info.mode) : null) || hint?.camelot || null;
  const writtenKey =
    info && Number.isInteger(info.key) && info.key >= 0 && (info.mode === 0 || info.mode === 1)
      ? keyName(info.key, info.mode)
      : hint?.name || hint?.key || null;
  const energy = Number.isFinite(info?.energy)
    ? info.energy
    : Number.isFinite(hint?.energy)
      ? hint.energy
      : null;
  const year = info?.release_date || hint?.year || hint?.release_date || '';

  if (title) meta.title = title;
  if (artist) meta.artist = artist;
  if (album) meta.album = album;
  if (isrc) meta.isrc = isrc;
  if (durationMs != null) meta.duration_ms = durationMs;
  if (bpm != null) meta.bpm = bpm;
  if (writtenKey) meta.key = writtenKey;
  if (camelot) meta.camelot = camelot;
  if (energy != null) meta.energy = energy;
  if (year) meta.year = String(year);

  return Object.keys(meta).length > 0 ? meta : undefined;
}

/** Hand a blob to the renderer so it lands in the normal downloads folder. */
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = el('a');
  anchor.href = url;
  anchor.download = name;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}

/**
 * Get the finished file to the user:
 * chosen folder (skipping if already present) -> system browser (signed link) -> blob fallback.
 *
 * Never touches `navigator.clipboard` and never claims a file landed unless it was actually written
 * to a chosen folder.
 */
export async function deliver(
  job,
  {
    folder,
    openInBrowser = CONFIG.openInBrowser,
    signal,
    quiet = false,
    loadFolderFn = loadFolder,
    ensureWritableFn = ensureWritable,
    hasFileInFolderFn = hasFileInFolder,
    writeIntoFolderFn = writeIntoFolder,
    fetchFileFn = fetchFile,
    saveBlobFn = saveBlob,
    openUrlFn = (url) =>
      typeof window !== 'undefined' ? window.open?.(url, '_blank', 'noopener') : null,
    notifyFn = notify,
  }: any = {},
) {
  const name = fileNameFor(job);

  // 1. Chosen folder beats everything else: verify permission, skip if already present, else write.
  const targetFolder = folder !== undefined ? folder : await loadFolderFn();
  if (targetFolder && (await ensureWritableFn(targetFolder))) {
    if (await hasFileInFolderFn(targetFolder, name)) {
      if (!quiet) notifyFn(`Skipped ${name} — already in ${targetFolder.name}.`);
      return { method: 'skipped', name, folder: targetFolder.name };
    }
    try {
      const { blob } = await fetchFileFn(job, { signal });
      await writeIntoFolderFn(targetFolder, name, blob);
      if (!quiet) notifyFn(`Saved ${name} to ${targetFolder.name}.`);
      return { method: 'folder', name, folder: targetFolder.name };
    } catch (error) {
      if (error?.name === 'AbortError' || signal?.aborted) throw error;
      console.warn('Diaton: writing to the chosen folder failed, falling back', error);
    }
  }

  // 2. System browser via short-lived signed URL.
  if (openInBrowser) {
    const link = signedUrl(job);
    if (link) {
      const opened = openUrlFn(link);
      if (opened) {
        if (!quiet) {
          notifyFn(`Opened in your browser — ${name} will land in its downloads folder.`);
        }
        return { method: 'browser', name };
      }
    }
  }

  // 3. Embedded browser blob fallback.
  try {
    const { blob, name: saved } = await fetchFileFn(job, { signal });
    saveBlobFn(blob, saved);
    if (!quiet) {
      notifyFn(
        `Sent ${saved} to the browser. If nothing appeared, Settings → Downloads has a link.`,
      );
    }
    return { method: 'blob', name: saved };
  } catch (error) {
    if (error?.name === 'AbortError' || signal?.aborted) throw error;
    notifyFn(`Kept on the bridge only: ${error.message}`, true);
    return { method: 'bridge-only', name, error };
  }
}

/**
 * `needs_selection` means several Tidal versions matched (remix, live, remaster, or multiple
 * catalogue entries). Resolves with the chosen Tidal ID, or `null` if cancelled.
 */
export function chooseCandidate(job, { expectedDurationMs = null, signal = null }: any = {}) {
  if (signal?.aborted) return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;

    const onAbort = () => finish(null);

    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (typeof document !== 'undefined') {
        document.removeEventListener('keydown', onKeyDown, true);
      }
      signal?.removeEventListener?.('abort', onAbort);
      Spicetify?.PopupModal?.hide?.();
      resolve(value);
    };

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finish(null);
      }
    };

    const container = el('div', 'crate-picker');
    const expectedText =
      Number.isFinite(expectedDurationMs) && expectedDurationMs > 0
        ? ` Spotify length: ${formatDuration(expectedDurationMs / 1000)}.`
        : '';
    container.appendChild(
      el(
        'p',
        'crate-picker__hint',
        `Several Tidal versions match. Pick the one to download:${expectedText}`,
      ),
    );

    for (const candidate of job.candidates || []) {
      const row = el('div', 'crate-picker__item');
      row.setAttribute('role', 'button');
      row.tabIndex = 0;

      const left = el('div', 'crate-picker__title');
      const titleLine = el(
        'span',
        null,
        candidate.version ? `${candidate.title} · ${candidate.version}` : candidate.title,
      );
      const subParts = [candidate.artist, candidate.album, candidate.year].filter(Boolean);
      left.appendChild(titleLine);
      if (subParts.length > 0) {
        left.appendChild(el('span', 'crate-picker__meta', ` — ${subParts.join(' · ')}`));
      }
      row.appendChild(left);

      const right = el('div', 'crate-drawer__actions');
      const durSeconds = candidate.duration_seconds ?? candidate.duration_s;
      const durText = formatDuration(durSeconds);
      const delta = formatDurationDelta(durSeconds, expectedDurationMs);
      const audioText = describeAudio(candidate);

      const metaParts = [];
      if (durText) {
        metaParts.push(delta ? `${durText} (${delta.label}${delta.rough ? ' ⚠' : ''})` : durText);
      }
      if (audioText) metaParts.push(audioText);
      // Spelled out: elsewhere "E 72" is energy.
      if (candidate.explicit) metaParts.push('Explicit');
      if (metaParts.length > 0) {
        right.appendChild(el('span', 'crate-picker__meta', metaParts.join(' · ')));
      }

      const tidalHref = candidate.url || (candidate.id != null ? tidalTrackUrl(candidate.id) : '');
      if (tidalHref) {
        const link = el('a', 'crate-btn crate-btn--ghost', 'Open on Tidal');
        link.href = tidalHref;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.addEventListener('click', (event) => {
          event.stopPropagation();
        });
        right.appendChild(link);
      }

      row.appendChild(right);

      const pick = () => finish(candidate.id);
      row.addEventListener('click', pick);
      row.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          pick();
        }
      });
      container.appendChild(row);
    }

    const footer = el('div', 'crate-drawer__actions');
    const cancel = el('button', 'crate-btn crate-btn--ghost', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', () => finish(null));
    footer.appendChild(cancel);
    container.appendChild(footer);

    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', onKeyDown, true);
    }
    signal?.addEventListener?.('abort', onAbort, { once: true });
    Spicetify.PopupModal.display({ title: 'Choose a version', content: container });
  });
}

async function runJob(
  url,
  { folder, metadata, format, signal, deliverOpts, quiet = false, onStage }: any = {},
) {
  const queued = await createJob(url, {
    metadata,
    format: format ?? CONFIG.downloadFormat,
    signal,
  });
  const jobId = queued?.id;
  onStage?.('Queued');
  if (!quiet) notify(`Queued download (${String(jobId || '').slice(0, 6)})…`);

  let job;
  try {
    job = await waitForJob(jobId, {
      signal,
      onUpdate: (update) => {
        if (update?.status === 'queued') onStage?.('Queued');
        else if (update?.status === 'running') onStage?.('Downloading');
        else if (update?.status === 'needs_selection') onStage?.('Waiting for version choice');
      },
    });
  } catch (error) {
    if ((error?.name === 'AbortError' || signal?.aborted) && jobId) {
      deleteJob(jobId, { deleteFile: false }).catch(() => {});
    }
    throw error;
  }

  if (job.status === 'downloaded' || job.status === 'exists') {
    const quality = describeAudio(job.audio);
    const name = fileNameFor(job);

    if (Array.isArray(job.warnings) && job.warnings.length > 0) {
      notify(`Warning: ${job.warnings[0]}`, true);
    }

    // The local helper already wrote the file into the user's folder: nothing to fetch or save.
    if (job.saved_locally) {
      if (!quiet) {
        notify(
          job.status === 'exists'
            ? `Already in your folder: ${name}`
            : `Saved ${name}${quality ? ` (${quality})` : ''}`,
        );
      }
      return {
        outcome: job.status === 'exists' ? 'skipped' : 'saved',
        job,
        delivery: { method: 'local', name },
      };
    }

    if (!quiet) {
      notify(
        `${job.status === 'exists' ? 'Already on bridge' : 'Ready'}: ${describeTrack(job.track)}${quality ? ` (${quality})` : ''}`,
      );
    }

    if (CONFIG.saveToDevice) {
      onStage?.('Saving to folder');
      const delivery = await deliver(job, { folder, signal, quiet, ...deliverOpts });
      return { outcome: delivery.method === 'skipped' ? 'skipped' : 'saved', job, delivery };
    }
    return { outcome: 'saved', job, delivery: { method: 'bridge-only', name: fileNameFor(job) } };
  }

  return { outcome: job.status, job };
}

async function downloadOne(
  uri,
  {
    folder,
    metadata,
    format,
    signal,
    chooseCandidateFn,
    deliverOpts,
    quiet = false,
    onStage,
  }: any = {},
) {
  const result = await runJob(spotifyTrackUrl(uri), {
    folder,
    metadata,
    format,
    signal,
    deliverOpts,
    quiet,
    onStage,
  });
  if (result.outcome === 'saved' || result.outcome === 'skipped') return result.outcome;

  if (result.outcome === 'needs_selection') {
    onStage?.('Waiting for version choice');
    const picker = chooseCandidateFn ?? chooseCandidate;
    const tidalId = await picker(result.job, {
      expectedDurationMs: metadata?.duration_ms ?? null,
      signal,
    });
    if (signal?.aborted) {
      if (result.job?.id) {
        deleteJob(result.job.id, { deleteFile: false }).catch(() => {});
      }
      throw signal.reason ?? new DOMException('Aborted', 'AbortError');
    }
    if (tidalId == null) return 'cancelled';

    const picked = await runJob(tidalTrackUrl(tidalId), {
      folder,
      metadata,
      format,
      signal,
      deliverOpts,
      quiet,
      onStage,
    });
    if (picked.outcome === 'saved' || picked.outcome === 'skipped') return picked.outcome;

    notify(`Download failed: ${picked.job?.error || picked.outcome}`, true);
    return 'failed';
  }

  notify(`Download failed: ${result.job?.error || result.outcome}`, true);
  return 'failed';
}

function dedupeTrackUris(uris) {
  const seen = new Set();
  const out = [];
  for (const uri of uris || []) {
    if (typeof uri !== 'string' || !uri.startsWith('spotify:track:')) continue;
    if (seen.has(uri)) continue;
    seen.add(uri);
    out.push(uri);
  }
  return out;
}

/**
 * Download one or more Spotify track URIs sequentially.
 *
 * Acquires local folder write permission upfront while the user click gesture is still active,
 * deduplicates URIs, serializes overlapping batches so selection modals never clobber each other,
 * and reports per-track progress via `onProgress`.
 */
export async function downloadTracks(
  uris,
  {
    format,
    onProgress,
    trackMetaMap,
    signal,
    loadFolderFn = loadFolder,
    ensureWritableFn = ensureWritable,
    chooseCandidateFn,
    deliverOpts,
    ensureReadyFn = ensureHelperReady,
  }: any = {},
) {
  const resolvedFormat = format || CONFIG.downloadFormat;
  const empty = { saved: 0, skipped: 0, failed: 0, cancelled: 0, total: 0 };
  if (!isBridgeConfigured()) {
    notify('A remote bridge needs its token. Add it in Diaton settings.', true);
    openSettings({ section: 'downloads' });
    return empty;
  }
  if (isLocalHelper() && !(await ensureReadyFn({ format: resolvedFormat }))) return empty;

  const uniqueUris = dedupeTrackUris(uris);
  if (uniqueUris.length === 0) {
    return { saved: 0, skipped: 0, failed: 0, cancelled: 0, total: 0 };
  }

  // Request folder permission upfront BEFORE any network await while the user gesture is active.
  // The local helper saves files itself, so it needs no browser folder at all.
  let authorizedFolder = null;
  if (CONFIG.saveToDevice && !isLocalHelper()) {
    const savedFolder = await loadFolderFn();
    if (savedFolder && (await ensureWritableFn(savedFolder, { request: true }))) {
      authorizedFolder = savedFolder;
    }
  }

  const items = uniqueUris.map((uri) => ({
    uri,
    metadata: buildTrackMetadata(uri, trackMetaMap),
    format: resolvedFormat,
    folder: authorizedFolder,
    chooseCandidateFn,
    deliverOpts,
  }));

  return enqueueDownloadBatch(items, {
    signal,
    onProgress,
    runner: async (item, { signal: itemSignal, getBatchTotal, setStage }) => {
      try {
        return await downloadOne(item.uri, {
          folder: item.folder,
          metadata: item.metadata,
          format: item.format,
          signal: itemSignal,
          chooseCandidateFn: item.chooseCandidateFn,
          deliverOpts: item.deliverOpts,
          quiet: getBatchTotal() > 1,
          onStage: setStage,
        });
      } catch (error) {
        if (error?.name === 'AbortError' || itemSignal?.aborted) throw error;
        notify(`Download failed: ${error.message}`, true);
        return 'failed';
      }
    },
    onSummary: ({ saved, skipped, failed, cancelled, total }) => {
      if (total > 1) {
        const parts = [`${saved} saved`];
        if (skipped > 0) parts.push(`${skipped} skipped`);
        if (cancelled > 0) parts.push(`${cancelled} cancelled`);
        if (failed > 0) parts.push(`${failed} failed`);
        notify(`Downloads: ${parts.join(', ')} (${total} total)`);
      }
    },
  });
}

export function registerDownloadMenu() {
  const trackOnly = (uris) =>
    Array.isArray(uris) && uris.length > 0 && uris.every((uri) => uri.startsWith('spotify:track:'));

  // Nested format picker on right-click ("Download track -> FLAC / AIFF / WAV / MP3 / AAC") so
  // users can pick a quality per track without changing their default in Settings.
  if (typeof Spicetify?.ContextMenu?.SubMenu === 'function') {
    const subItems = DOWNLOAD_FORMATS.map(
      (fmt) =>
        new Spicetify.ContextMenu.Item(
          fmt.label,
          (uris) => {
            downloadTracks(uris, { format: fmt.value });
          },
          trackOnly,
        ),
    );
    const subMenu = new Spicetify.ContextMenu.SubMenu('Download track', subItems, trackOnly);
    subMenu.register();
    return () => {
      subMenu.deregister?.();
    };
  }

  const item = new Spicetify.ContextMenu.Item(
    // Uses the format chosen in Diaton settings; not plain "Download", which is Spotify's own offline item.
    'Download track',
    (uris) => {
      downloadTracks(uris);
    },
    trackOnly,
    Spicetify.SVGIcons?.download,
  );
  item.register();

  return () => {
    item.deregister?.();
  };
}
