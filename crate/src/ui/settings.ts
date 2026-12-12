import {
  CONFIG,
  DOWNLOAD_FORMATS,
  DOWNLOAD_FORMAT_BY_ID,
  saveConfig,
  resetConfig,
  isBridgeConfigured,
  COLUMN_WIDTH_MIN,
  COLUMN_WIDTH_MAX,
} from '../config.ts';
import { setColumnWidth } from '../tracklist/column.ts';
import { GridCoordinator } from '../tracklist/grid.ts';
import { clearAllCache } from '../data/trackCache.ts';
import { diagnosticsText, healthLines, healthSnapshot } from '../data/health.ts';
import { VERSION } from '../version.ts';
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
  knownHelper,
  listJobs,
  retryJob,
  revealJob,
  signedUrl,
  startTidalLogin,
  UV_INSTALL_URL,
} from '../spotify/bridge.ts';
import * as folderApi from '../download/folder.ts';
import { el } from '../utils/dom.ts';

/**
 * One settings dialog for the whole extension.
 *
 * Rows follow the client's own settings pattern: label and hint on the left, control on the right,
 * a hairline separator, switches for booleans. Changes apply immediately via a config-changed event
 * instead of requiring a window reload.
 */

function announceChange() {
  saveConfig();
  document.dispatchEvent(new CustomEvent('crate-config-changed'));
}

function rowShell(label, hint) {
  const row = el('div', 'crate-row');
  const text = el('div', 'crate-row__text');
  text.appendChild(el('div', 'crate-row__label', label));
  if (hint) text.appendChild(el('div', 'crate-row__hint', hint));
  const control = el('div', 'crate-row__control');
  row.append(text, control);
  return { row, control };
}

function section(title) {
  return el('h3', 'crate-section', title);
}

function toggleRow(label, hint, field, onChange?) {
  const { row, control } = rowShell(label, hint);
  const button = el('button', 'crate-switch');
  button.type = 'button';
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(Boolean(CONFIG[field])));
  button.setAttribute('aria-label', label);
  button.addEventListener('click', () => {
    const next = button.getAttribute('aria-checked') !== 'true';
    button.setAttribute('aria-checked', String(next));
    CONFIG[field] = next;
    announceChange();
    onChange?.(next);
  });
  control.appendChild(button);
  return row;
}

/** Segmented control with roving tabindex and arrow-key navigation. */
function choiceRow(label, hint, field, options, onChange?) {
  const { row, control } = rowShell(label, hint);
  const group = el('div', 'crate-segmented');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);

  const buttons = [];

  const selectIndex = (idx, focus: any = false) => {
    const option = options[idx];
    if (!option) return;
    CONFIG[field] = option.value;
    buttons.forEach((btn, i) => {
      const checked = i === idx;
      btn.setAttribute('aria-checked', String(checked));
      btn.tabIndex = checked ? 0 : -1;
    });
    if (focus) buttons[idx].focus();
    announceChange();
    onChange?.(option.value);
  };

  options.forEach((option, index) => {
    const checked = CONFIG[field] === option.value;
    const button = el('button', 'crate-segmented__item', option.label);
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(checked));
    button.tabIndex = checked ? 0 : -1;
    button.addEventListener('click', () => selectIndex(index));
    button.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        selectIndex((index + 1) % options.length, true);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        selectIndex((index - 1 + options.length) % options.length, true);
      }
    });
    buttons.push(button);
    group.appendChild(button);
  });

  if (!buttons.some((b) => b.tabIndex === 0) && buttons[0]) {
    buttons[0].tabIndex = 0;
  }

  control.appendChild(group);
  return row;
}

/** Native dropdown select matching .crate-field, with optional per-option hint text. */
function selectRow(label, hint, field, options, onChange?) {
  const resolveHint = (value) => {
    const match = options.find((opt) => opt.value === value);
    return match?.hint || hint;
  };
  const { row, control } = rowShell(label, resolveHint(CONFIG[field]));
  const hintEl = row.querySelector('.crate-row__hint');

  const select = el('select', 'crate-field crate-select');
  select.setAttribute('aria-label', label);
  for (const option of options) {
    const opt = el('option', '', option.label);
    opt.value = option.value;
    if (CONFIG[field] === option.value) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => {
    CONFIG[field] = select.value;
    if (hintEl) hintEl.textContent = resolveHint(select.value);
    announceChange();
    onChange?.(select.value);
  });

  control.appendChild(select);
  return row;
}

function widthRow() {
  const { row, control } = rowShell(
    'Column width',
    `Width of the Diaton column, ${COLUMN_WIDTH_MIN}–${COLUMN_WIDTH_MAX} px.`,
  );
  const input = el('input', 'crate-field');
  input.type = 'number';
  input.min = String(COLUMN_WIDTH_MIN);
  input.max = String(COLUMN_WIDTH_MAX);
  input.step = '1';
  input.value = String(CONFIG.columnWidth);
  input.setAttribute('aria-label', 'Column width');
  input.style.width = 'var(--crate-field-w-sm)';
  input.style.textAlign = 'right';

  const commit = () => {
    const applied = setColumnWidth(input.value, { persist: true });
    if (applied != null) {
      input.value = String(applied);
      document.dispatchEvent(new CustomEvent('crate-config-changed'));
    } else {
      input.value = String(CONFIG.columnWidth);
    }
  };
  input.addEventListener('change', commit);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') commit();
  });

  control.appendChild(input);
  return row;
}

function textRow(label, hint, field, { password = false, placeholder = '', onChange }: any = {}) {
  const { row, control } = rowShell(label, hint);
  const input = el('input', 'crate-field');
  input.type = password ? 'password' : 'text';
  input.placeholder = placeholder;
  input.value = CONFIG[field] ?? '';
  input.setAttribute('aria-label', label);
  input.style.width = 'var(--crate-field-w)';
  input.addEventListener('change', () => {
    CONFIG[field] = password ? input.value.trim() : input.value.trim().replace(/\/+$/, '');
    announceChange();
    onChange?.(CONFIG[field]);
  });
  control.appendChild(input);
  return row;
}

function actionRow(label, hint, buttonLabel, onClick) {
  const { row, control } = rowShell(label, hint);
  const button = el('button', 'crate-btn', buttonLabel);
  button.type = 'button';
  button.addEventListener('click', () => onClick(button));
  control.appendChild(button);
  return row;
}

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

/**
 * Recent downloads, with a link that works outside the client plus inline retry and delete.
 */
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

/**
 * The downloads folder row: chosen folder, live permission state, and one-click re-grant.
 */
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

function externalLink(label, href) {
  const link = el('a', 'crate-btn crate-btn--ghost', label);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

/** A command to paste into a terminal, with a Copy button. */
function commandLine(command) {
  const line = el('div', 'crate-setup__command');
  const code = el('code', 'crate-code', command);
  const copy = el('button', 'crate-btn crate-btn--ghost', 'Copy');
  copy.type = 'button';
  copy.setAttribute('aria-label', `Copy ${command}`);
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(command);
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Select and copy';
    }
  });
  line.append(code, copy);
  return line;
}

function setupStep(step, body?) {
  const row = el('div', `crate-setup__step${step.ok ? ' crate-setup__step--ok' : ''}`);
  const head = el('div', 'crate-setup__head');
  const mark = el('span', 'crate-setup__mark', step.ok ? '✓' : '•');
  mark.setAttribute('aria-hidden', 'true');
  head.append(mark, el('span', 'crate-setup__label', step.label));
  // An advisory step is worth doing but holds nothing up, and is said that way.
  const state = step.ok ? 'done' : step.advisory ? 'update available' : 'to do';
  head.setAttribute('aria-label', `${step.label}: ${state}`);
  row.appendChild(head);
  if (!step.ok && body) row.appendChild(body);
  return row;
}

/** What to do when the local helper does not answer: install it, then run its setup. */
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

function tidalHelp(refresh) {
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
      waitForSignIn(refresh);
    } catch (error) {
      note.textContent = `Could not start the sign-in: ${error.message}`;
      note.classList.add('crate-status--err');
      button.disabled = false;
    }
  });
  body.append(note, button);
  return body;
}

/** Poll until the helper reports a Tidal session, for up to the device code's five minutes. */
function waitForSignIn(refresh, { intervalMs = 3000, timeoutMs = 5 * 60 * 1000 } = {}) {
  const started = Date.now();
  const tick = async () => {
    const status = await helperStatus().catch(() => null);
    const tidal = status?.steps.find((step) => step.id === 'tidal');
    if (tidal?.ok) {
      refresh();
      return;
    }
    if (Date.now() - started < timeoutMs) setTimeout(tick, intervalMs);
  };
  setTimeout(tick, intervalMs);
}

/**
 * What to do about a helper older than this version of Diaton needs. Locally that is two commands:
 * install the matching version, then restart the one that is running. A remote bridge is updated on
 * its own machine, so that gets the guide instead.
 */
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

function helpFor(step, status, refresh) {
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
  if (step.id === 'tidal') return tidalHelp(refresh);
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

/**
 * The setup checklist: each thing downloads need, done or not, and what to do about the first ones
 * that are not. Rendered on open and whenever something changes.
 */
async function renderSetup(container, onReady) {
  container.textContent = '';
  container.appendChild(el('p', 'crate-row__hint', 'Checking the download helper…'));
  const refresh = () => renderSetup(container, onReady);
  const status = await helperStatus();

  container.textContent = '';
  const title = el(
    'div',
    `crate-setup__title ${status.ready ? 'crate-status--ok' : ''}`,
    // An out-of-date helper still downloads, so it is ready; the title says there is more to do.
    !status.ready
      ? 'Set up downloads'
      : status.outdated
        ? `Ready to download. ${status.local ? 'The helper' : 'The bridge'} has an update.`
        : 'Ready to download',
  );
  container.appendChild(title);

  for (const step of status.steps) {
    container.appendChild(setupStep(step, helpFor(step, status, refresh)));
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

const HEALTH_MARKS = { ok: '✓', info: '•', warn: '!', err: '!' };
const HEALTH_REFRESH_MS = 1000;

/**
 * Whether the two things Diaton cannot do without are working: recognising the rows on this page,
 * and getting key data from Spotify. Each line is a full sentence with a mark beside it, so nothing
 * depends on colour. It is redrawn while the dialog is open, since a rate limit counts down and a
 * page fills in.
 */
function healthBlock() {
  const block = el('div', 'crate-health');
  const lines = el('div', 'crate-health__lines');
  const actions = el('div', 'crate-health__actions');
  const fallback = el('pre', 'crate-code crate-health__text');
  fallback.hidden = true;

  const snapshot = () => {
    let rows = [];
    try {
      rows = GridCoordinator.getAllTrackRows();
    } catch {}
    return healthSnapshot({ rows, columnOff: !CONFIG.playlist });
  };

  let drawn = '';
  const draw = () => {
    const current = healthLines(snapshot());
    const signature = current.map((line) => `${line.level}\u0000${line.text}`).join('\n');
    // Only when a sentence changes: a redraw every second would restart a screen reader mid-line.
    if (signature === drawn) return;
    drawn = signature;
    lines.textContent = '';
    for (const line of current) {
      const row = el('div', `crate-health__line crate-health__line--${line.level}`);
      const mark = el('span', 'crate-health__mark', HEALTH_MARKS[line.level]);
      mark.setAttribute('aria-hidden', 'true');
      row.append(mark, el('span', 'crate-health__sentence', line.text));
      lines.appendChild(row);
    }
  };

  const copy = el('button', 'crate-btn crate-btn--ghost', 'Copy diagnostics');
  copy.type = 'button';
  copy.setAttribute('aria-label', 'Copy diagnostics: versions and this status, as plain text');
  copy.addEventListener('click', async () => {
    const text = diagnosticsText({
      version: VERSION,
      spotifyVersion: Spicetify?.Platform?.version,
      helper: knownHelper(),
      snapshot: snapshot(),
    });
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Copied';
      fallback.hidden = true;
    } catch {
      // The clipboard can be refused; the text is short, so show it to be selected by hand.
      copy.textContent = 'Select and copy';
      fallback.textContent = text;
      fallback.hidden = false;
    }
  });
  actions.appendChild(copy);

  block.append(lines, actions, fallback);
  draw();

  // The dialog has no close event to hang this on, so the timer stops itself once the block has
  // been on the page and is gone, or if it never gets there.
  let shown = false;
  let waited = 0;
  const timer = setInterval(() => {
    if (block.isConnected) {
      shown = true;
      draw();
    } else if (shown || (waited += 1) > 10) {
      clearInterval(timer);
    }
  }, HEALTH_REFRESH_MS);
  return block;
}

function resetRow() {
  const { row, control } = rowShell(
    'Reset settings',
    'Restore display and field options to defaults. Your download settings are kept unless you choose Reset all.',
  );

  let confirming = false;
  let confirmTimer = null;

  const resetBtn = el('button', 'crate-btn', 'Reset');
  resetBtn.type = 'button';

  const confirmKeepBtn = el('button', 'crate-btn crate-btn--primary', 'Reset display');
  confirmKeepBtn.type = 'button';
  confirmKeepBtn.hidden = true;

  const confirmAllBtn = el('button', 'crate-btn', 'Reset all');
  confirmAllBtn.type = 'button';
  confirmAllBtn.hidden = true;

  const cancelBtn = el('button', 'crate-btn crate-btn--ghost', 'Cancel');
  cancelBtn.type = 'button';
  cancelBtn.hidden = true;

  const setConfirming = (next) => {
    confirming = next;
    clearTimeout(confirmTimer);
    resetBtn.hidden = next;
    confirmKeepBtn.hidden = !next;
    confirmAllBtn.hidden = !next;
    cancelBtn.hidden = !next;
    if (next) {
      confirmTimer = setTimeout(() => setConfirming(false), 8000);
    }
  };

  resetBtn.addEventListener('click', () => {
    if (!confirming) setConfirming(true);
  });

  confirmKeepBtn.addEventListener('click', () => {
    clearTimeout(confirmTimer);
    resetConfig({ keepBridge: true });
    document.dispatchEvent(new CustomEvent('crate-config-changed'));
    Spicetify.PopupModal.hide();
    Spicetify.showNotification('Diaton display settings reset (download settings kept)');
  });

  confirmAllBtn.addEventListener('click', () => {
    clearTimeout(confirmTimer);
    resetConfig({ keepBridge: false });
    document.dispatchEvent(new CustomEvent('crate-config-changed'));
    Spicetify.PopupModal.hide();
    Spicetify.showNotification('All Diaton settings reset');
  });

  cancelBtn.addEventListener('click', () => setConfirming(false));

  control.append(resetBtn, confirmKeepBtn, confirmAllBtn, cancelBtn);
  return row;
}

/**
 * Downloads: the setup checklist, the format, where files go, recent downloads, and the remote
 * bridge under Advanced. Re-renders itself when the bridge URL changes, since local and remote need
 * different rows.
 */
function downloadsArea() {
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

/** The remote bridge, for a NAS or server: tucked away, because most people want the helper. */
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

export function openSettings({ section: focus = null }: any = {}) {
  const container = el('div');
  container.style.paddingBottom = 'var(--crate-s3)';

  // First, because this is what someone with a blank column opens settings to find out.
  container.append(section('Status'), healthBlock());

  container.append(
    section('Display'),
    toggleRow(
      'Show Diaton in playlists',
      'Adds a column with key, BPM and the fields below.',
      'playlist',
    ),
    toggleRow(
      'Give Diaton its own column',
      'Off docks the info at the end of the row instead.',
      'separateColumn',
    ),
    widthRow(),
    toggleRow(
      'Show in Now Playing',
      'Key, BPM, and Next Up fit beside the current track.',
      'nowPlaying',
    ),
    toggleRow(
      'Now Playing on the left',
      'Places the info before the track details.',
      'nowPlayingLeft',
    ),
    toggleRow('Show in recommendations', 'Rows at the bottom of a playlist.', 'recommendations'),
  );

  // Deprecated Echo Nest audio features collapsed behind one disclosure.
  const deprecatedFields = [
    ['Danceability', 'Deprecated by Spotify; omitted when unavailable.', 'danceability'],
    ['Acousticness', 'Deprecated by Spotify; omitted when unavailable.', 'acousticness'],
    ['Instrumentalness', 'Deprecated by Spotify; omitted when unavailable.', 'instrumentalness'],
    ['Liveness', 'Deprecated by Spotify; omitted when unavailable.', 'liveness'],
    ['Speechiness', 'Deprecated by Spotify; omitted when unavailable.', 'speechiness'],
    ['Valence', 'Musical positivity. Deprecated by Spotify; omitted when unavailable.', 'valence'],
  ];

  const moreDetails = el('details', 'crate-details');
  moreDetails.open = deprecatedFields.some(([, , field]: any) => Boolean(CONFIG[field]));
  moreDetails.appendChild(
    el('summary', 'crate-details__summary', 'More audio features (deprecated by Spotify)'),
  );
  for (const [label, hint, field] of deprecatedFields) {
    moreDetails.appendChild(toggleRow(label, hint, field));
  }

  container.append(
    section('Fields'),
    toggleRow('Key', 'Written musical key (e.g. F♯m). Combine with Camelot notation below.', 'key'),
    toggleRow('Camelot notation', 'Show the wheel code (12B) and colour the badge.', 'camelot'),
    toggleRow('BPM', 'Tempo in beats per minute.', 'bpm'),
    toggleRow('Energy', 'Not available on every track anymore.', 'energy'),
    toggleRow('Popularity', 'Spotify popularity score.', 'popularity'),
    toggleRow('Year', 'Release year.', 'year'),
    toggleRow('Loudness', 'Average loudness in dB.', 'loudness'),
    toggleRow('Time signature', 'Beats per bar, when Spotify reports it.', 'timeSignature'),
    moreDetails,
  );

  container.append(
    section('Behaviour'),
    choiceRow('Key badge style', 'How much colour the key badge carries.', 'chipStyle', [
      { value: 'filled', label: 'Filled' },
      { value: 'tinted', label: 'Tinted' },
      { value: 'dot', label: 'Dot' },
    ]),
    toggleRow(
      'Scale popover',
      'Hover or focus a key badge to see its scale, relative key and harmonic neighbours.',
      'keyPopover',
    ),
    toggleRow(
      'Mark uncertain keys',
      "Add a ? to a key badge when Spotify's two analyses disagree about the key.",
      'keyConfidence',
    ),
    toggleRow(
      'Hide when Spotify shows its own BPM and Key',
      "Spotify's mixing view adds native BPM/Key columns. Diaton steps aside while they are visible.",
      'hideWithMixing',
    ),
  );

  const downloadsHeading = section('Downloads');
  container.append(downloadsHeading, downloadsArea());

  container.append(
    section('Maintenance'),
    actionRow(
      'Cached track data',
      'Clears stored key/BPM data so it is fetched again.',
      'Clear',
      async () => {
        await clearAllCache();
        Spicetify.showNotification('Diaton cache cleared');
      },
    ),
    resetRow(),
  );

  Spicetify.PopupModal.display({ title: `Diaton v${VERSION}`, content: container });
  if (focus === 'downloads') {
    setTimeout(() => downloadsHeading.scrollIntoView?.({ block: 'start' }), 0);
  }
}
