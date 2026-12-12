import { CONFIG, resetConfig } from '../../config.ts';
import { diagnosticsText, healthLines, healthSnapshot } from '../../data/health.ts';
import { knownHelper } from '../../spotify/bridge.ts';
import { GridCoordinator } from '../../tracklist/grid.ts';
import { el } from '../../utils/dom.ts';
import { VERSION } from '../../version.ts';
import { rowShell } from './controls.ts';

const HEALTH_MARKS = { ok: '✓', info: '•', warn: '!', err: '!' };
const HEALTH_REFRESH_MS = 1000;

/**
 * Diagnostics status block: row recognition and Spotify data sources, with Copy diagnostics.
 * Only polls on a 1 Hz timer while a rate-limit countdown is actively running.
 */
export function healthBlock() {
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
  let lastSnap = null;
  const draw = () => {
    lastSnap = snapshot();
    const current = healthLines(lastSnap);
    const signature = current.map((line) => `${line.level}\u0000${line.text}`).join('\n');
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

  const refreshBtn = el('button', 'crate-btn crate-btn--ghost', 'Refresh');
  refreshBtn.type = 'button';
  refreshBtn.addEventListener('click', () => draw());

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
      copy.textContent = 'Select and copy';
      fallback.textContent = text;
      fallback.hidden = false;
    }
  });
  actions.append(refreshBtn, copy);

  block.append(lines, actions, fallback);
  draw();

  const hasCountdown = () => {
    const now = Date.now();
    const ext = lastSnap?.extendedMetadata;
    const af = lastSnap?.audioFeatures;
    return Boolean(
      (ext?.until && Number.isFinite(ext.until) && ext.until > now) ||
      (af?.until && Number.isFinite(af.until) && af.until > now),
    );
  };

  if (hasCountdown()) {
    let shown = false;
    let waited = 0;
    const timer = setInterval(() => {
      if (block.isConnected) {
        shown = true;
        draw();
        if (!hasCountdown()) clearInterval(timer);
      } else if (shown || (waited += 1) > 10) {
        clearInterval(timer);
      }
    }, HEALTH_REFRESH_MS);
  }

  return { block, refresh: draw, getLines: () => healthLines(lastSnap ?? snapshot()) };
}

export function resetRow() {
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
