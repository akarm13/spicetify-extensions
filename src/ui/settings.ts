import { CONFIG } from '../config.ts';
import { clearAllCache } from '../data/trackCache.ts';
import { formatBpm, formatKeyLabel, formatMetaStats } from '../music/format.ts';
import { camelotFromKey } from '../music/theory.ts';
import { el } from '../utils/dom.ts';
import { VERSION } from '../version.ts';
import { createChip, keyIsUncertain } from './chip.ts';
import { actionRow, choiceRow, section, toggleRow, widthRow } from './settings/controls.ts';
import { downloadsArea } from './settings/downloads.ts';
import { healthBlock, resetRow } from './settings/status.ts';

/**
 * Tabbed settings dialog (`Display & Fields` | `Downloads` | `Status & Reset`).
 *
 * Rows follow Spotify's native settings pattern and apply immediately via `crate-config-changed`
 * without requiring a client reload.
 */

const SAMPLE_PREVIEW_TRACK = {
  key: 6, // F♯ minor = 11A
  mode: 0,
  altKey: 1, // Disagrees with C♯m so the "?" toggle is immediately visible in preview
  altMode: 0,
  tempo: 128,
  energy: 82,
  popularity: 74,
  release_date: '2025',
  loudness: -6.4,
  time_signature: 4,
  danceability: 79,
  acousticness: 4,
  instrumentalness: 68,
  liveness: 12,
  speechiness: 5,
  valence: 61,
};

function livePreviewStrip() {
  const card = el('div', 'crate-preview');
  const track = el('div', 'crate-preview__track');
  track.append(
    el('span', 'crate-preview__title', 'Live preview'),
    el('span', 'crate-preview__artist', 'Tracklist cell appearance'),
  );
  const cell = el('div', 'crate-preview__cell');

  const update = () => {
    cell.textContent = '';
    const top = el('div', 'crate-top');
    if (CONFIG.key || CONFIG.camelot) {
      const camelot = camelotFromKey(SAMPLE_PREVIEW_TRACK.key, SAMPLE_PREVIEW_TRACK.mode);
      const label = formatKeyLabel(SAMPLE_PREVIEW_TRACK.key, SAMPLE_PREVIEW_TRACK.mode, {
        showKey: CONFIG.key,
        showCamelot: CONFIG.camelot,
      });
      const uncertain = Boolean(camelot) && keyIsUncertain(SAMPLE_PREVIEW_TRACK);
      top.appendChild(
        createChip(CONFIG.camelot && camelot ? camelot : '', label, {
          interactive: false,
          uncertain,
        }),
      );
    }
    if (CONFIG.bpm) {
      const bpmText = formatBpm(SAMPLE_PREVIEW_TRACK.tempo);
      if (bpmText) top.appendChild(el('span', 'crate-bpm', bpmText));
    }
    if (top.childElementCount > 0) cell.appendChild(top);

    const stats = formatMetaStats(SAMPLE_PREVIEW_TRACK, CONFIG);
    if (stats.length > 0) {
      const meta = el('div', 'crate-meta');
      stats.forEach((stat, index) => {
        meta.appendChild(el('span', 'crate-meta__item', stat));
        if (index < stats.length - 1) meta.appendChild(el('span', 'crate-meta__sep', '·'));
      });
      cell.appendChild(meta);
    }
    if (cell.childElementCount === 0) {
      cell.appendChild(el('span', 'crate-row__hint', 'No fields selected'));
    }
  };

  update();
  card.append(track, cell);
  return { card, update };
}

export function openSettings({ section: focus = null }: any = {}) {
  const container = el('div');
  container.style.paddingBottom = 'var(--crate-s3)';

  const health = healthBlock();
  const lines = health.getLines();
  const worstHealth = lines.some((l) => l.level === 'err')
    ? 'err'
    : lines.some((l) => l.level === 'warn')
      ? 'warn'
      : 'ok';

  const tabDefs = [
    { id: 'display', label: 'Display & Fields' },
    { id: 'downloads', label: 'Downloads' },
    { id: 'status', label: 'Status & Reset', badge: worstHealth !== 'ok' ? worstHealth : null },
  ];

  const initialTab =
    focus === 'downloads' ? 'downloads' : focus === 'status' ? 'status' : 'display';

  const tabBar = el('div', 'crate-tabs');
  tabBar.setAttribute('role', 'tablist');
  tabBar.setAttribute('aria-label', 'Diaton settings sections');

  const panels: Record<string, HTMLElement> = {};
  const tabButtons: Record<string, HTMLButtonElement> = {};

  const selectTab = (id: string, moveFocus = false) => {
    for (const def of tabDefs) {
      const active = def.id === id;
      const btn = tabButtons[def.id];
      const panel = panels[def.id];
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
      panel.hidden = !active;
    }
    if (id === 'status') health.refresh();
    if (moveFocus) tabButtons[id]?.focus();
  };

  tabDefs.forEach((def, index) => {
    const btn = el('button', 'crate-tab');
    btn.type = 'button';
    btn.id = `crate-tab-${def.id}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-controls', `crate-panel-${def.id}`);
    btn.setAttribute('aria-selected', String(def.id === initialTab));
    btn.tabIndex = def.id === initialTab ? 0 : -1;
    btn.appendChild(el('span', '', def.label));
    if (def.badge) {
      const dot = el('span', `crate-tab__dot${def.badge === 'err' ? ' crate-tab__dot--err' : ''}`);
      dot.setAttribute('aria-hidden', 'true');
      btn.appendChild(dot);
    }
    btn.addEventListener('click', () => selectTab(def.id));
    btn.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        selectTab(tabDefs[(index + 1) % tabDefs.length].id, true);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        selectTab(tabDefs[(index - 1 + tabDefs.length) % tabDefs.length].id, true);
      }
    });
    tabButtons[def.id] = btn;
    tabBar.appendChild(btn);

    const panel = el('div', 'crate-tab-panel');
    panel.id = `crate-panel-${def.id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', btn.id);
    panel.hidden = def.id !== initialTab;
    panels[def.id] = panel;
  });

  container.appendChild(tabBar);

  if (worstHealth !== 'ok') {
    const issue = lines.find((l) => l.level === worstHealth);
    if (issue) {
      const banner = el('div', 'crate-health-banner');
      banner.appendChild(
        el('span', worstHealth === 'err' ? 'crate-status--err' : 'crate-status--warn', issue.text),
      );
      const inspectBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Details');
      inspectBtn.type = 'button';
      inspectBtn.addEventListener('click', () => selectTab('status', true));
      banner.appendChild(inspectBtn);
      container.appendChild(banner);
    }
  }

  const preview = livePreviewStrip();
  const refreshPreview = () => preview.update();

  const separateColRow = toggleRow(
    'Give Diaton its own column',
    'Off docks the info at the end of the row instead.',
    'separateColumn',
    () => syncDependents(),
  );
  const colWidthRow = widthRow();
  const nowPlayingLeftRow = toggleRow(
    'Now Playing on the left',
    'Places the info before the track details.',
    'nowPlayingLeft',
  );

  const syncDependents = () => {
    separateColRow.classList.toggle('crate-row--disabled', !CONFIG.playlist);
    colWidthRow.classList.toggle('crate-row--disabled', !CONFIG.playlist || !CONFIG.separateColumn);
    nowPlayingLeftRow.classList.toggle('crate-row--disabled', !CONFIG.nowPlaying);
  };
  syncDependents();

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
    moreDetails.appendChild(toggleRow(label, hint, field, refreshPreview));
  }

  panels.display.append(
    preview.card,
    section('Key & Tempo'),
    toggleRow(
      'Key',
      'Written musical key (e.g. F♯m). Combine with Camelot notation below.',
      'key',
      refreshPreview,
    ),
    toggleRow(
      'Camelot notation',
      'Show the wheel code (12B) and colour the badge.',
      'camelot',
      refreshPreview,
    ),
    choiceRow(
      'Key badge style',
      'How much colour the key badge carries.',
      'chipStyle',
      [
        { value: 'filled', label: 'Filled' },
        { value: 'tinted', label: 'Tinted' },
        { value: 'dot', label: 'Dot' },
      ],
      refreshPreview,
    ),
    toggleRow(
      'Mark uncertain keys',
      "Add a ? to a key badge when Spotify's two analyses disagree about the key.",
      'keyConfidence',
      refreshPreview,
    ),
    toggleRow('BPM', 'Tempo in beats per minute.', 'bpm', refreshPreview),
    choiceRow(
      'BPM filter window',
      'Default pitch tolerance when clicking a key badge (Shift+click always filters key only).',
      'pitchWindow',
      [
        { value: 3, label: '±3%' },
        { value: 6, label: '±6%' },
        { value: 8, label: '±8%' },
        { value: 0, label: 'Key only' },
      ],
    ),
    section('Layout & Surfaces'),
    toggleRow(
      'Show Diaton in playlists',
      'Adds a column with key, BPM and the fields below.',
      'playlist',
      () => syncDependents(),
    ),
    separateColRow,
    colWidthRow,
    toggleRow(
      'Hide when Spotify shows its own BPM and Key',
      "Spotify's mixing view adds native BPM/Key columns. Diaton steps aside while they are visible.",
      'hideWithMixing',
    ),
    toggleRow(
      'Show in Now Playing',
      'Key, BPM, and Next Up fit beside the current track.',
      'nowPlaying',
      () => syncDependents(),
    ),
    nowPlayingLeftRow,
    toggleRow('Show in recommendations', 'Rows at the bottom of a playlist.', 'recommendations'),
    toggleRow(
      'Scale popover',
      'Hover or focus a key badge to see its scale, relative key and harmonic neighbours.',
      'keyPopover',
    ),
    section('Extra Row Fields'),
    toggleRow('Energy', 'Not available on every track anymore.', 'energy', refreshPreview),
    toggleRow('Popularity', 'Spotify popularity score.', 'popularity', refreshPreview),
    toggleRow('Year', 'Release year.', 'year', refreshPreview),
    toggleRow('Loudness', 'Average loudness in dB.', 'loudness', refreshPreview),
    toggleRow(
      'Time signature',
      'Beats per bar, when Spotify reports it.',
      'timeSignature',
      refreshPreview,
    ),
    moreDetails,
  );

  panels.downloads.append(downloadsArea());

  panels.status.append(
    section('Status'),
    health.block,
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

  container.append(panels.display, panels.downloads, panels.status);

  Spicetify.PopupModal.display({ title: `Diaton v${VERSION}`, content: container });
}
