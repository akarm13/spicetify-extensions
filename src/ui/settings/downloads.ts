import {
  CONFIG,
  DOWNLOAD_FORMATS,
  DOWNLOAD_FORMAT_BY_ID,
  isBridgeConfigured,
} from '../../config.ts';
import {
  BRIDGE_UPDATE_GUIDE_URL,
  deleteJob,
  FFMPEG_URL,
  fileNameFor,
  HELPER_GUIDE_URL,
  HELPER_INSTALL_COMMAND,
  HELPER_RESTART_COMMAND,
  HELPER_SETUP_COMMAND,
  HELPER_UPDATE_COMMAND,
  helperStatus,
  isInsecureEndpoint,
  isLocalHelper,
  listJobs,
  retryJob,
  revealJob,
  signedUrl,
  startTidalLogin,
  UV_INSTALL_URL,
} from '../../spotify/bridge.ts';
import * as folderApi from '../../download/folder.ts';
import { el } from '../../utils/dom.ts';
import { commandLine, externalLink, rowShell, selectRow, textRow, toggleRow } from './controls.ts';

async function resolveFolderPermission(handle) {
  if (!handle) return 'none';
  if (typeof folderApi.getFolderPermission === 'function') {
    try {
      return await folderApi.getFolderPermission(handle);
    } catch {
      return 'prompt';
    }
  }
  const writable = await folderApi.ensureWritable(handle, { request: false });
  return writable ? 'granted' : 'prompt';
}

async function renderRecentDownloads(container) {
  container.textContent = '';

  if (!isBridgeConfigured()) {
    container.appendChild(el('p', 'crate-row__hint', 'Add the bridge token to see downloads.'));
    return;
  }

  container.appendChild(el('p', 'crate-row__hint', 'Loading…'));
  let jobs;
  try {
    jobs = await listJobs();
  } catch (error) {
    container.textContent = '';
    container.appendChild(
      el('p', 'crate-row__hint crate-status--err', `Could not list downloads: ${error.message}`),
    );
    return;
  }

  container.textContent = '';
  if (jobs.length === 0) {
    container.appendChild(el('p', 'crate-row__hint', 'Nothing downloaded yet.'));
    return;
  }

  for (const job of jobs.slice(0, 8)) {
    const row = el('div', 'crate-download');

    const name = el('span', 'crate-download__name', fileNameFor(job));
    name.title = job.file || name.textContent;
    row.appendChild(name);

    const statusEl = el('span', 'crate-download__status', job.status);
    if (job.status === 'failed' || job.status === 'error') {
      statusEl.classList.add('crate-status--err');
    } else if (job.status === 'downloaded' || job.status === 'exists') {
      statusEl.classList.add('crate-status--ok');
    }
    row.appendChild(statusEl);

    const actions = el('div', 'crate-download__actions');

    if (job.saved_locally && job.file) {
      const show = el('button', 'crate-btn', 'Show');
      show.type = 'button';
      show.setAttribute('aria-label', `Show ${fileNameFor(job)} in its folder`);
      show.addEventListener('click', () => {
        revealJob(job.id).catch(() => {});
      });
      actions.appendChild(show);
    }

    const link = signedUrl(job);
    if (link) {
      const copy = el('button', 'crate-btn', 'Copy link');
      copy.type = 'button';
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(link);
          copy.textContent = 'Copied';
        } catch {
          copy.textContent = 'Copy failed';
        }
      });
      actions.appendChild(copy);
    }

    if (job.status === 'failed' || job.status === 'error') {
      const retry = el('button', 'crate-btn', 'Retry');
      retry.type = 'button';
      retry.addEventListener('click', async () => {
        retry.disabled = true;
        retry.textContent = 'Retrying…';
        try {
          await retryJob(job.id);
          await renderRecentDownloads(container);
        } catch (error) {
          retry.disabled = false;
          retry.textContent = 'Retry';
          Spicetify?.showNotification?.(`Retry failed: ${error.message}`, true);
        }
      });
      actions.appendChild(retry);
    }

    if (job.id) {
      const del = el('button', 'crate-btn crate-btn--ghost', 'Delete');
      del.type = 'button';
      del.setAttribute('aria-label', `Delete job ${fileNameFor(job)}`);
      del.addEventListener('click', async () => {
        del.disabled = true;
        try {
          await deleteJob(job.id);
          await renderRecentDownloads(container);
        } catch (error) {
          del.disabled = false;
          Spicetify?.showNotification?.(`Delete failed: ${error.message}`, true);
        }
      });
      actions.appendChild(del);
    }

    row.appendChild(actions);
    container.appendChild(row);
  }
}

function folderRow() {
  const { row, control } = rowShell(
    'Downloads folder',
    'Where finished files are written. Left empty, they go to the browser instead.',
  );

  const status = el('span', 'crate-row__hint');
  const permBadge = el('span', 'crate-row__hint');
  const grant = el('button', 'crate-btn', 'Grant');
  grant.type = 'button';
  grant.hidden = true;
  const choose = el('button', 'crate-btn', 'Choose');
  choose.type = 'button';
  const clear = el('button', 'crate-btn crate-btn--ghost', 'Clear');
  clear.type = 'button';

  let currentHandle = null;

  const refresh = async () => {
    if (!folderApi.folderPickerSupported()) {
      status.textContent = 'Not supported by this client';
      permBadge.textContent = '';
      choose.disabled = true;
      grant.hidden = true;
      clear.hidden = true;
      return;
    }
    currentHandle = await folderApi.loadFolder();
    choose.textContent = currentHandle ? 'Change' : 'Choose';
    clear.hidden = !currentHandle;

    if (!currentHandle) {
      status.textContent = 'Browser downloads';
      permBadge.textContent = '';
      permBadge.className = 'crate-row__hint';
      grant.hidden = true;
      return;
    }

    status.textContent = currentHandle.name;
    const perm = await resolveFolderPermission(currentHandle);
    if (perm === 'granted') {
      permBadge.textContent = 'Granted';
      permBadge.className = 'crate-row__hint crate-status--ok';
      grant.hidden = true;
    } else {
      permBadge.textContent = 'Needs access';
      permBadge.className = 'crate-row__hint crate-status--warn';
      grant.hidden = false;
    }
  };

  grant.addEventListener('click', async () => {
    if (!currentHandle) return;
    try {
      await folderApi.ensureWritable(currentHandle, { request: true });
      await refresh();
    } catch (error) {
      if (error?.name !== 'AbortError') status.textContent = error.message;
    }
  });

  choose.addEventListener('click', async () => {
    try {
      const handle = await folderApi.chooseFolder();
      await folderApi.ensureWritable(handle, { request: true });
      await refresh();
    } catch (error) {
      if (error?.name !== 'AbortError') status.textContent = error.message;
    }
  });

  clear.addEventListener('click', async () => {
    await folderApi.forgetFolder();
    await refresh();
  });

  control.append(status, permBadge, grant, choose, clear);
  refresh();
  return row;
}

function setupStep(step, body?) {
  const row = el('div', `crate-setup__step${step.ok ? ' crate-setup__step--ok' : ''}`);
  const head = el('div', 'crate-setup__head');
  const mark = el('span', 'crate-setup__mark', step.ok ? '✓' : '•');
  mark.setAttribute('aria-hidden', 'true');
  head.append(mark, el('span', 'crate-setup__label', step.label));
  const state = step.ok ? 'done' : step.advisory ? 'update available' : 'to do';
  head.setAttribute('aria-label', `${step.label}: ${state}`);
  row.appendChild(head);
  if (!step.ok && body) row.appendChild(body);
  return row;
}

function installHelp() {
  const body = el('div', 'crate-setup__body');
  body.append(
    el(
      'p',
      'crate-row__hint',
      'Spotify cannot run programs, so downloads go through a small helper on this computer. It needs uv, the Python tool installer.',
    ),
    el('p', 'crate-setup__n', '1. Install uv'),
    externalLink('Get uv', UV_INSTALL_URL),
    el('p', 'crate-setup__n', '2. Install the helper'),
    commandLine(HELPER_INSTALL_COMMAND),
    el('p', 'crate-setup__n', '3. Sign in to Tidal and start it at login'),
    commandLine(HELPER_SETUP_COMMAND),
  );
  return body;
}

function waitForSignIn(
  refresh,
  { intervalMs = 3000, timeoutMs = 5 * 60 * 1000, container = null }: any = {},
) {
  const started = Date.now();
  const tick = async () => {
    if (container && !container.isConnected) return;
    const status = await helperStatus().catch(() => null);
    if (container && !container.isConnected) return;
    const tidal = status?.steps.find((step) => step.id === 'tidal');
    if (tidal?.ok) {
      refresh();
      return;
    }
    if (Date.now() - started < timeoutMs) setTimeout(tick, intervalMs);
  };
  setTimeout(tick, intervalMs);
}

function tidalHelp(refresh, container) {
  const body = el('div', 'crate-setup__body');
  const note = el('p', 'crate-row__hint', 'Opens Tidal in your browser to approve this helper.');
  const button = el('button', 'crate-btn', 'Sign in to Tidal');
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const outcome = await startTidalLogin();
      if (outcome.status === 'signed_in') {
        refresh();
        return;
      }
      note.textContent = 'Approve the sign-in in your browser. This updates on its own.';
      const link = externalLink('Open the Tidal page', outcome.url);
      note.after(link);
      window.open?.(outcome.url, '_blank', 'noopener');
      waitForSignIn(refresh, { container });
    } catch (error) {
      note.textContent = `Could not start the sign-in: ${error.message}`;
      note.classList.add('crate-status--err');
      button.disabled = false;
    }
  });
  body.append(note, button);
  return body;
}

function updateHelp(step, status) {
  const body = el('div', 'crate-setup__body');
  body.appendChild(el('p', 'crate-row__hint', step.detail));
  if (!status.local) {
    body.append(
      el('p', 'crate-row__hint', 'Update it on the machine it runs on, then restart it.'),
      externalLink('How to update the bridge', BRIDGE_UPDATE_GUIDE_URL),
    );
    return body;
  }
  body.append(
    el('p', 'crate-setup__n', '1. Install the matching helper'),
    commandLine(HELPER_UPDATE_COMMAND),
    el('p', 'crate-setup__n', '2. Restart it, so the new version is the one running'),
    commandLine(HELPER_RESTART_COMMAND),
    el(
      'p',
      'crate-row__hint',
      'On Windows, or if you start the helper yourself, stop it and start it again instead (on Windows, signing out and back in does that). Then choose Check again.',
    ),
  );
  return body;
}

function helpFor(step, status, refresh, container) {
  if (step.id === 'helper') {
    if (status.local) return installHelp();
    return el('p', 'crate-row__hint crate-status--err', step.detail || 'No answer.');
  }
  if (step.id === 'version') return updateHelp(step, status);
  if (step.id === 'tiddl') {
    const body = el('div', 'crate-setup__body');
    body.append(
      el('p', 'crate-row__hint', 'tiddl comes with the helper. Reinstall it:'),
      commandLine(HELPER_UPDATE_COMMAND),
    );
    return body;
  }
  if (step.id === 'tidal') return tidalHelp(refresh, container);
  if (step.id === 'ffmpeg') {
    const body = el('div', 'crate-setup__body');
    const selected = DOWNLOAD_FORMAT_BY_ID[CONFIG.downloadFormat];
    const fmtLabel = selected?.shortLabel || 'AIFF, WAV, and MP3';
    body.append(
      el(
        'p',
        'crate-row__hint',
        `${fmtLabel} is converted from FLAC with ffmpeg. FLAC and AAC (M4A) downloads work without it.`,
      ),
      externalLink('Get ffmpeg', FFMPEG_URL),
    );
    return body;
  }
  return null;
}

async function renderSetup(container, onReady) {
  container.textContent = '';
  container.appendChild(el('p', 'crate-row__hint', 'Checking the download helper…'));
  const refresh = () => renderSetup(container, onReady);
  const status = await helperStatus();

  container.textContent = '';
  const title = el(
    'div',
    `crate-setup__title ${status.ready ? 'crate-status--ok' : ''}`,
    !status.ready
      ? 'Set up downloads'
      : status.outdated
        ? `Ready to download. ${status.local ? 'The helper' : 'The bridge'} has an update.`
        : 'Ready to download',
  );
  container.appendChild(title);

  for (const step of status.steps) {
    container.appendChild(setupStep(step, helpFor(step, status, refresh, container)));
  }

  const actions = el('div', 'crate-setup__actions');
  const again = el('button', 'crate-btn crate-btn--ghost', 'Check again');
  again.type = 'button';
  again.addEventListener('click', refresh);
  actions.append(again, externalLink('Setup guide', HELPER_GUIDE_URL));
  container.appendChild(actions);

  if (status.ready && status.savesLocally && status.folder) {
    container.appendChild(el('p', 'crate-row__hint', `Files are saved to ${status.folder}`));
  }
  if (status.ready) onReady?.();
}

function advancedBridge(rerender) {
  const details = el('details', 'crate-advanced');
  if (CONFIG.endpoint) details.open = true;
  details.appendChild(el('summary', 'crate-advanced__summary', 'Advanced: use a remote bridge'));

  const insecureWarning = el(
    'div',
    'crate-warning',
    'Non-HTTPS bridge URL sends your token in plain text. Use HTTPS or localhost.',
  );
  insecureWarning.hidden = !isInsecureEndpoint(CONFIG.endpoint);

  details.append(
    el(
      'p',
      'crate-row__hint',
      'Leave the URL empty to use the helper on this computer. Set it to run downloads on another machine.',
    ),
    textRow('Bridge URL', 'Where the remote bridge listens.', 'endpoint', {
      placeholder: 'https://host.tailnet.ts.net:8446',
      onChange: rerender,
    }),
    insecureWarning,
    textRow('Token', 'Shared secret from the bridge host.', 'token', {
      password: true,
      onChange: rerender,
    }),
  );
  return details;
}

/** Downloads tab content: helper setup checklist, format selector, folder, recent jobs, remote bridge. */
export function downloadsArea() {
  const area = el('div', 'crate-downloads-area');

  const render = () => {
    area.textContent = '';
    const local = isLocalHelper();
    const setup = el('div', 'crate-setup');
    const recent = el('div', 'crate-downloads');

    area.append(
      setup,
      selectRow(
        'Download format',
        'Choose audio quality and format for downloads.',
        'downloadFormat',
        DOWNLOAD_FORMATS,
        () => renderSetup(setup, () => renderRecentDownloads(recent)),
      ),
    );

    if (local) {
      area.appendChild(
        rowShell(
          'Where files go',
          `The helper writes them straight into a folder on this computer. To change it, run ${HELPER_SETUP_COMMAND} --dir <folder>.`,
        ).row,
      );
    } else {
      area.append(
        toggleRow(
          'Also save to this device',
          'Pull the finished file down instead of leaving it on the bridge only.',
          'saveToDevice',
        ),
        folderRow(),
      );
    }
    area.appendChild(recent);
    area.appendChild(advancedBridge(render));

    renderSetup(setup, () => renderRecentDownloads(recent));
  };

  render();
  return area;
}
