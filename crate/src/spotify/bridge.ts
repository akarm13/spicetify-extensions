import { CONFIG, DOWNLOAD_FORMAT_BY_ID } from '../config.ts';
import { VERSION } from '../version.ts';
import { buildRequestSignal } from './client.ts';

/**
 * Client for the download helper: create a job, then poll it until it finishes.
 *
 * By default that is the local helper (`diaton-helper`) on 127.0.0.1, which needs no token and saves
 * files straight into a folder. A URL and token in settings point at a remote bridge instead.
 */

export const LOCAL_HELPER_URL = 'http://127.0.0.1:8787';
export const HELPER_GUIDE_URL = 'https://github.com/akarm13/diaton/blob/main/crate/docs/HELPER.md';
export const BRIDGE_UPDATE_GUIDE_URL =
  'https://github.com/akarm13/diaton/blob/main/crate/docs/BRIDGE.md#updating';
// The helper and the extension are released together under one version, and a release is tagged
// `v<version>`. Installing from that tag, not from `main`, gives this copy of Diaton the helper it
// was released with, whichever of the two the user happens to update first.
const HELPER_SOURCE = `git+https://github.com/akarm13/diaton@v${VERSION}#subdirectory=crate/bridge`;
export const HELPER_INSTALL_COMMAND = `uv tool install --python 3.13 "${HELPER_SOURCE}"`;
/** The same install, replacing whatever version is there. Also what repairs a broken install. */
export const HELPER_UPDATE_COMMAND = `uv tool install --reinstall --python 3.13 "${HELPER_SOURCE}"`;
export const HELPER_SETUP_COMMAND = 'diaton-helper setup';
/** Installing replaces the files, not the helper already running from them. */
export const HELPER_RESTART_COMMAND = 'diaton-helper restart';
/**
 * The oldest helper that has every download fix this version of Diaton relies on. Raise it in a
 * release that changes the helper in a way the extension depends on; it can never be newer than
 * `VERSION`, since that is the helper the commands above install.
 */
export const MIN_HELPER_VERSION = '1.2.0';
export const UV_INSTALL_URL = 'https://docs.astral.sh/uv/getting-started/installation/';
export const FFMPEG_URL = 'https://ffmpeg.org/download.html';

const POLL_INTERVAL_MS = 2000;
// The helper works through its queue one job at a time and allows a job 300 s to download plus
// 180 s to transcode. It stamps a job only when its status changes, so "no progress" is measured
// per status: how long it may sit in the queue, and how long it may run. The cap bounds both.
const POLL_QUEUED_TIMEOUT_MS = 15 * 60 * 1000;
const POLL_RUNNING_TIMEOUT_MS = 10 * 60 * 1000;
const POLL_TIMEOUT_MS = 20 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15_000;
// A 24-bit FLAC over a slow tailnet link takes minutes; the transfer is not the place to give up.
const FILE_FETCH_TIMEOUT_MS = 10 * 60 * 1000;
const HEALTH_TIMEOUT_MS = 8_000;
const DEFAULT_MAX_TRANSIENT_ERRORS = 3;

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const WINDOWS_RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

/** `[major, minor, patch]` from "1.0.3", "v1.2" or "1.0.3-rc1"; null when it is not a version. */
export function parseVersion(raw): [number, number, number] | null {
  if (typeof raw !== 'string') return null;
  // Up to three numbers, then at most a pre-release or build tag ("-rc1", "+local", ".dev2").
  const match =
    /^v?(\d{1,6})(?:\.(\d{1,6}))?(?:\.(\d{1,6}))?(?:[-+][0-9A-Za-z.+-]*|\.[A-Za-z][0-9A-Za-z.+-]*)?$/.exec(
      raw.trim(),
    );
  if (!match) return null;
  return [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)];
}

/** Negative, zero or positive as `a` is older than, the same as or newer than `b`; null if either is unreadable. */
export function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return null;
  for (let i = 0; i < 3; i += 1) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return 0;
}

/**
 * Whether a helper reporting `version` is new enough. A version that is missing or cannot be read
 * counts as out of date: every helper that has the fixes also says which version it is.
 */
export function helperVersionState(version, minimum: any = MIN_HELPER_VERSION) {
  const order = compareVersions(version, minimum);
  const reported = typeof version === 'string' ? version.trim() : '';
  if (order === null) {
    return { state: 'unknown', ok: false, installed: null, reported, needed: minimum };
  }
  return {
    state: order < 0 ? 'outdated' : 'current',
    ok: order >= 0,
    installed: reported.replace(/^v/, ''),
    reported,
    needed: minimum,
  };
}

/**
 * The sentences for a helper that is not new enough: what is installed, what is needed, and that
 * nothing is broken. `short` is the one-line form for a notification, which also says where to go.
 */
export function helperVersionMessage(version, { local = true, short = false }: any = {}) {
  const check = version?.state ? version : helperVersionState(version);
  if (check.ok) return '';
  const noun = local ? 'helper' : 'bridge';
  const where = local
    ? 'To update it: Diaton settings → Downloads.'
    : 'To update it, see "Updating" in docs/BRIDGE.md.';

  if (short) {
    const which =
      check.state === 'unknown'
        ? `its version could not be read; Diaton needs ${check.needed}`
        : `${check.installed}; Diaton needs ${check.needed}`;
    return `The download ${noun} is out of date (${which}). Downloads still work. ${where}`;
  }

  const found =
    check.state === 'unknown'
      ? `The ${noun}'s version could not be read, so Diaton is treating it as older than the ${check.needed} it needs.`
      : `The ${noun} is version ${check.installed}; this version of Diaton needs ${check.needed} or newer.`;
  return `${found} Downloads still work, but fixes in this version of Diaton need the newer ${noun}.`;
}

/** The configured remote bridge, or the local helper when no URL is set. */
export function helperEndpoint(endpoint: any = CONFIG.endpoint) {
  const trimmed = String(endpoint || '')
    .trim()
    .replace(/\/+$/, '');
  return trimmed || LOCAL_HELPER_URL;
}

/** True when downloads go to the helper on this machine rather than a remote bridge. */
export function isLocalHelper(endpoint: any = CONFIG.endpoint) {
  try {
    return LOOPBACK_HOSTS.has(new URL(helperEndpoint(endpoint)).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** What to call the download host in messages: people with the local helper never set up a bridge. */
export function hostNoun(endpoint: any = CONFIG.endpoint) {
  return isLocalHelper(endpoint) ? 'the helper' : 'the bridge';
}

function HostNoun(endpoint: any = CONFIG.endpoint) {
  return isLocalHelper(endpoint) ? 'The helper' : 'The bridge';
}

function hostReplied(status) {
  return `${HostNoun()} replied ${status}`;
}

function headers({ endpoint = CONFIG.endpoint, token = CONFIG.token, json = true }: any = {}) {
  const out: Record<string, string> = {};
  // With no URL set this is the local helper, which checks Host and Origin instead. A token left
  // in settings from an earlier remote bridge is not its business, nor that of whatever else
  // might be listening on that port. A URL that was typed in gets the token, loopback or not:
  // it may be a tunnel to a bridge that wants it.
  const forDefaultHelper = !String(endpoint || '').trim();
  const bearer = String(token || '').trim();
  if (bearer && !forDefaultHelper) out.Authorization = `Bearer ${bearer}`;
  if (json) out['Content-Type'] = 'application/json';
  return out;
}

function minutes(ms) {
  const count = Math.round(ms / 60_000);
  return `${count} minute${count === 1 ? '' : 's'}`;
}

function abortableSleep(ms, signal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

function isTransientError(error, callerSignal) {
  if (callerSignal?.aborted) return false;
  if (!error) return false;
  if (error.status != null) {
    return error.status >= 500 || error.status === 408 || error.status === 429;
  }
  // Network failure or per-request timeout.
  return true;
}

/** True when a configured non-empty endpoint sends the bearer token over non-HTTPS non-loopback HTTP. */
export function isInsecureEndpoint(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return false;
    if (parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

export function spotifyTrackUrl(uri) {
  const id = String(uri || '').split(':')[2];
  if (!id) throw new Error(`Invalid Spotify track URI: ${uri}`);
  return `https://open.spotify.com/track/${id}`;
}

export function tidalTrackUrl(id) {
  return `https://tidal.com/track/${id}`;
}

/** Sanitize a filename so it is safe on macOS, Linux, and Windows (File System Access API). */
export function sanitizeFileName(rawName, fallbackExt: any = 'flac') {
  const base = String(rawName || '')
    .split(/[\\/]/)
    .pop();

  let cleaned = String(base || '')
    // Strip ASCII control characters and DEL.
    .replace(/[\x00-\x1f\x7f]/g, '')
    // Replace path/OS illegal characters.
    .replace(/[<>:"/\\|?*]/g, '_')
    // Collapse traversal sequences.
    .replace(/\.\.+/g, '.')
    // Strip leading/trailing dots and whitespace (disallowed on Windows).
    .replace(/^[\s.]+|[\s.]+$/g, '')
    // Collapse excess whitespace.
    .replace(/\s+/g, ' ');

  if (!cleaned) cleaned = `download.${fallbackExt}`;
  if (WINDOWS_RESERVED_NAME.test(cleaned)) cleaned = `_${cleaned}`;
  return cleaned;
}

/** Queue a download for a full Spotify or Tidal track URL, optionally with metadata and format. */
export async function createJob(url, { metadata, format, signal }: any = {}) {
  const body: any = { url };
  if (metadata && typeof metadata === 'object') body.metadata = metadata;
  const resolvedFormat = format ?? CONFIG.downloadFormat;
  if (resolvedFormat) body.format = resolvedFormat;

  const { signal: reqSignal, cleanup } = buildRequestSignal(signal, REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${helperEndpoint()}/jobs`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
      signal: reqSignal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error: any = new Error(payload.error || hostReplied(response.status));
      error.status = response.status;
      throw error;
    }
    return payload;
  } finally {
    cleanup();
  }
}

async function fetchJob(id, { signal }: any = {}) {
  const { signal: reqSignal, cleanup } = buildRequestSignal(signal, REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${helperEndpoint()}/jobs/${encodeURIComponent(id)}`, {
      headers: headers(),
      signal: reqSignal,
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 404) {
      const error: any = new Error(`${hostNoun()} forgot this job (restarted?)`);
      error.status = 404;
      throw error;
    }
    if (!response.ok) {
      const error: any = new Error(payload.error || hostReplied(response.status));
      error.status = response.status;
      throw error;
    }
    return payload;
  } finally {
    cleanup();
  }
}

/**
 * Poll a job to completion. Tolerates up to `maxTransientErrors` consecutive transient network or
 * 5xx glitches before failing. Resolves with the final job payload.
 *
 * It gives up for lack of progress, not for total time: the clock restarts whenever the job's
 * status or `updated` stamp changes, so time spent queued behind other downloads does not count
 * against the download itself. `timeoutMs` caps the whole wait all the same.
 */
export async function waitForJob(
  id,
  {
    onUpdate,
    signal,
    pollIntervalMs = POLL_INTERVAL_MS,
    timeoutMs = POLL_TIMEOUT_MS,
    queuedTimeoutMs = POLL_QUEUED_TIMEOUT_MS,
    runningTimeoutMs = POLL_RUNNING_TIMEOUT_MS,
    maxTransientErrors = DEFAULT_MAX_TRANSIENT_ERRORS,
  }: any = {},
) {
  const started = Date.now();
  let progressAt = started;
  let lastStamp = null;
  let lastStatus = null;
  let consecutiveErrors = 0;

  while (true) {
    if (signal?.aborted) {
      throw signal.reason ?? new DOMException('Aborted', 'AbortError');
    }

    try {
      const job = await fetchJob(id, { signal });
      consecutiveErrors = 0;
      const stamp = `${job.status}@${job.updated ?? ''}`;
      if (stamp !== lastStamp) {
        lastStamp = stamp;
        progressAt = Date.now();
      }
      if (job.status !== lastStatus) {
        lastStatus = job.status;
        if (onUpdate) onUpdate(job);
      }
      if (job.status !== 'queued' && job.status !== 'running') return job;
    } catch (error) {
      if (!isTransientError(error, signal)) throw error;
      consecutiveErrors += 1;
      if (consecutiveErrors > maxTransientErrors) throw error;
    }

    const now = Date.now();
    if (now - started >= timeoutMs) {
      throw new Error(`still not finished after ${minutes(timeoutMs)}; check ${hostNoun()}`);
    }
    const running = lastStatus === 'running';
    const allowance = running ? runningTimeoutMs : queuedTimeoutMs;
    if (now - progressAt >= allowance) {
      throw new Error(
        `still ${running ? 'downloading' : 'queued'} after ${minutes(allowance)}; check ${hostNoun()}`,
      );
    }

    await abortableSleep(pollIntervalMs, signal);
  }
}

/** Re-queue a failed job on the bridge (`POST /jobs/<id>/retry`). */
export async function retryJob(id, { signal }: any = {}) {
  const { signal: reqSignal, cleanup } = buildRequestSignal(signal, REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${helperEndpoint()}/jobs/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
      headers: headers(),
      signal: reqSignal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error: any = new Error(payload.error || hostReplied(response.status));
      error.status = response.status;
      throw error;
    }
    return payload;
  } finally {
    cleanup();
  }
}

/** Delete a job from the bridge (`DELETE /jobs/<id>`), optionally removing its downloaded file. */
export async function deleteJob(id, { deleteFile = false, signal }: any = {}) {
  const query = deleteFile ? '?delete_file=1' : '';
  const { signal: reqSignal, cleanup } = buildRequestSignal(signal, REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${helperEndpoint()}/jobs/${encodeURIComponent(id)}${query}`, {
      method: 'DELETE',
      headers: headers(),
      signal: reqSignal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error: any = new Error(payload.error || hostReplied(response.status));
      error.status = response.status;
      throw error;
    }
    return payload;
  } finally {
    cleanup();
  }
}

/** Check bridge health and backend downloader availability (`music_py_exists || tiddl_available`). */
export async function testBridge({
  endpoint = CONFIG.endpoint,
  token = CONFIG.token,
  signal,
  timeoutMs = HEALTH_TIMEOUT_MS,
}: any = {}) {
  const cleanEndpoint = helperEndpoint(endpoint);
  const cleanToken = String(token || '').trim();

  if (!isLocalHelper(cleanEndpoint) && !cleanToken) {
    return { ok: false, error: 'A remote bridge needs its token.', payload: null };
  }

  const { signal: reqSignal, cleanup } = buildRequestSignal(signal, timeoutMs);
  try {
    const response = await fetch(`${cleanEndpoint}/health`, {
      headers: headers({ endpoint, token: cleanToken, json: false }),
      signal: reqSignal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        status: response.status,
        error: `Bridge replied ${response.status}: ${payload.error || 'no detail'}`,
        payload,
      };
    }

    const reportsBackend = 'music_py_exists' in payload || 'tiddl_available' in payload;
    if (reportsBackend && !(payload.music_py_exists || payload.tiddl_available)) {
      return {
        ok: false,
        status: response.status,
        error: 'Bridge is reachable, but neither music.py nor tiddl is available on the host.',
        payload,
      };
    }

    return {
      ok: true,
      status: response.status,
      insecure: isInsecureEndpoint(cleanEndpoint),
      payload,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error?.name === 'AbortError' || error?.name === 'TimeoutError'
          ? `${HostNoun(cleanEndpoint)} did not answer in time.`
          : `Could not reach ${hostNoun(cleanEndpoint)}: ${error.message}`,
      payload: null,
    };
  } finally {
    cleanup();
  }
}

/** Sanitized basename of the file the bridge saved, e.g. "Just A Little Bit More [556277704].flac". */
export function fileNameFor(job) {
  const ext = DOWNLOAD_FORMAT_BY_ID[job?.format]?.ext ?? 'flac';
  const saved = String(job?.file || '')
    .split(/[\\/]/)
    .pop();
  if (saved) return sanitizeFileName(saved, ext);
  const title = job?.track?.title || 'download';
  return sanitizeFileName(`${title}.${ext}`, ext);
}

/** Recent jobs, newest first, for the downloads list in settings. */
export async function listJobs({ signal, limit }: any = {}) {
  const { signal: reqSignal, cleanup } = buildRequestSignal(signal, REQUEST_TIMEOUT_MS);
  try {
    const query = limit ? `jobs?limit=${encodeURIComponent(limit)}` : '';
    const response = await fetch(`${helperEndpoint()}/${query}`, {
      headers: headers(),
      signal: reqSignal,
    });
    if (!response.ok) throw new Error(hostReplied(response.status));
    const payload = await response.json();
    return payload.jobs ?? [];
  } finally {
    cleanup();
  }
}

const FINISHED_STATUSES = new Set(['downloaded', 'exists']);

/**
 * Where the local helper saved each downloaded track, as `track id -> absolute path`, for exports
 * that can point at real files. Empty with a remote bridge (its paths are on another machine) and
 * whenever the helper cannot be reached: an export still works without it, it just links nothing.
 */
export async function downloadedFilesByTrack({ signal }: any = {}) {
  const files = new Map<string, string>();
  if (!isLocalHelper()) return files;

  let jobs = [];
  try {
    jobs = await listJobs({ signal, limit: 1000 });
  } catch {
    return files;
  }

  // Newest first, so the first file seen for a track is the latest download of it.
  for (const job of jobs) {
    if (!job?.saved_locally || !job.file || !FINISHED_STATUSES.has(job.status)) continue;
    const id = /\/track\/([A-Za-z0-9]+)/.exec(String(job.url || ''))?.[1];
    if (id && !files.has(id)) files.set(id, String(job.file));
  }
  return files;
}

/**
 * A link that works without the token: the bridge mints a short-lived signature for it.
 * Falls back to null when the bridge has no public URL configured.
 */
export function signedUrl(job) {
  // This is opened in the system browser and copied to the clipboard, so it is taken only as what
  // it should be: an absolute web link. Anything else the bridge might send (javascript:, file:,
  // a relative path) counts as no link.
  const raw = job?.download_url;
  if (typeof raw !== 'string') return null;
  try {
    const { protocol } = new URL(raw);
    return protocol === 'http:' || protocol === 'https:' ? raw : null;
  } catch {
    return null;
  }
}

/** Fetch the finished audio file from the bridge as a blob, for saving on this machine. */
export async function fetchFile(job, { signal }: any = {}) {
  const { signal: reqSignal, cleanup } = buildRequestSignal(signal, FILE_FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(`${helperEndpoint()}/files/${encodeURIComponent(job.id)}`, {
      // Range isn't needed for a whole-file fetch, but ask for identity to avoid surprises.
      headers: headers({ json: false }),
      signal: reqSignal,
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      throw new Error(detail.error || hostReplied(response.status));
    }
    return { blob: await response.blob(), name: fileNameFor(job) };
  } finally {
    cleanup();
  }
}

let lastHelper: { version: string | null; kind: 'helper' | 'bridge' } | null = null;

/** The helper or bridge that last answered a status check, for the diagnostics; null before one has. */
export function knownHelper() {
  return lastHelper;
}

/**
 * What downloads still need, in order, for the setup checklist and for routing a right-click
 * Download to it. Each step says whether it is done; `ready` is true when every required one is.
 */
export async function helperStatus({
  format = CONFIG.downloadFormat,
  check = testBridge,
}: any = {}) {
  const local = isLocalHelper();
  const result = await check();
  const payload = result.payload || {};
  const reachable = Boolean(result.payload && result.payload.ok);

  const steps: any[] = [
    {
      id: 'helper',
      ok: reachable,
      label: local ? 'Download helper running' : 'Bridge reachable',
      detail: reachable ? `Version ${payload.version || 'unknown'}` : result.error || '',
    },
  ];
  const version = reachable ? helperVersionState(payload.version) : null;
  if (reachable) lastHelper = { version: version.installed, kind: local ? 'helper' : 'bridge' };
  if (version && !version.ok) {
    // Advisory: it is shown as something to do, and never stops a download.
    steps.push({
      id: 'version',
      ok: false,
      advisory: true,
      label: local ? 'Helper up to date' : 'Bridge up to date',
      detail: helperVersionMessage(version, { local }),
    });
  }
  if (reachable) {
    steps.push({
      id: 'tiddl',
      ok: Boolean(payload.tiddl_available || payload.music_py_exists),
      label: 'tiddl installed',
    });
    steps.push({
      id: 'tidal',
      // Older bridges do not report it; assume yes rather than nag.
      ok: payload.tidal_signed_in !== false,
      label: 'Signed in to Tidal',
    });
    const fmtSpec = DOWNLOAD_FORMAT_BY_ID[format];
    if (fmtSpec?.needsFfmpeg) {
      steps.push({
        id: 'ffmpeg',
        ok: Boolean(payload.ffmpeg_available),
        label: `ffmpeg for ${fmtSpec.shortLabel}`,
      });
    }
  }

  const ready = steps.every((step) => step.ok || step.advisory);
  return {
    local,
    reachable,
    ready,
    steps,
    version,
    outdated: Boolean(version && !version.ok),
    folder: payload.download_root || null,
    savesLocally: local || payload.mode === 'local',
    payload,
    error: result.ok ? null : result.error,
  };
}

/** Start Tidal's device sign-in on the helper; resolves with `{status, url?}`. */
export async function startTidalLogin({ signal }: any = {}) {
  const { signal: reqSignal, cleanup } = buildRequestSignal(signal, 30_000);
  try {
    const response = await fetch(`${helperEndpoint()}/auth/login`, {
      method: 'POST',
      headers: headers(),
      signal: reqSignal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || hostReplied(response.status));
    return payload;
  } finally {
    cleanup();
  }
}

/** Ask the local helper to show a finished file in Finder or Explorer. */
export async function revealJob(id, { signal }: any = {}) {
  const { signal: reqSignal, cleanup } = buildRequestSignal(signal, REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${helperEndpoint()}/jobs/${encodeURIComponent(id)}/reveal`, {
      method: 'POST',
      headers: headers(),
      signal: reqSignal,
    });
    return response.ok;
  } finally {
    cleanup();
  }
}
