import { CONFIG, isBridgeConfigured } from '../config.ts';
import { trackDb } from '../data/trackCache.ts';
import { downloadTracks } from '../download/menu.ts';
import { formatBpm, formatKeyLabel } from '../music/format.ts';
import { assessTransition, describeMove, pitchPercent, suggestScore } from '../music/mixing.ts';
import { tempoFactorTag } from '../music/theory.ts';
import { loadContextTracks } from '../spotify/contextTracks.ts';
import { keyChip } from '../ui/chip.ts';
import { el } from '../utils/dom.ts';
import { openDrawer } from './drawer.ts';
import {
  buildTrackMetaMap,
  hydrateCandidate,
  queueTracks,
  buildExportButtons,
  previewButton,
  readDomTrackDetails,
  saveAsNewPlaylist,
} from './setlist.ts';

/**
 * Stateful queue-first Set Builder rendered in the on-demand slide-over drawer.
 *
 * Pick a seed track, audition candidates without losing the playlist behind the drawer, and press
 * `+ Add` to append to the session trail AND queue in Spotify (keeping current playback running).
 * Already-picked tracks are excluded so A -> B -> A ping-pong loops cannot occur, and Undo lets
 * you backtrack cleanly.
 */

const MAX_SUGGESTIONS = 12;

export const BIAS_OPTIONS = [
  { id: 'steady', label: 'Steady' },
  { id: 'build', label: 'Build' },
  { id: 'cooldown', label: 'Cool down' },
];

export function formatPitchDelta(fromTempo, toTempo) {
  const pct = pitchPercent(fromTempo, toTempo);
  if (pct == null) return '';
  const rounded = Math.round(pct * 10) / 10 || 0;
  const sign = rounded > 0 ? '+' : '';
  const assessment = assessTransition({ tempo: fromTempo }, { tempo: toTempo });
  return `${sign}${rounded}%${tempoFactorTag(assessment.tempoFactor)}`;
}

/**
 * Pure stateful Set Builder session: tracks picked trail, excludes visited URIs, supports Undo,
 * and re-ranks candidates under `steady | build | cooldown` bias.
 */
export function createBuilderSession(
  anchor,
  allCandidates,
  { maxSuggestions = MAX_SUGGESTIONS }: any = {},
) {
  const pool = Array.isArray(allCandidates) ? allCandidates.slice() : [];
  const picked = anchor ? [anchor] : [];
  let bias = 'steady';

  const visitedSet = () => new Set(picked.map((track) => track.uri));

  return {
    getPicked() {
      return picked.slice();
    },
    currentAnchor() {
      return picked[picked.length - 1] ?? null;
    },
    getBias() {
      return bias;
    },
    setBias(nextBias) {
      if (BIAS_OPTIONS.some((opt) => opt.id === nextBias)) {
        bias = nextBias;
      }
      return bias;
    },
    canUndo() {
      return picked.length > 1;
    },
    pick(track) {
      if (!track?.uri || visitedSet().has(track.uri)) return false;
      picked.push(track);
      return true;
    },
    undo() {
      if (picked.length <= 1) return null;
      return picked.pop();
    },
    suggestions() {
      const current = picked[picked.length - 1];
      if (!current) return [];
      const visited = visitedSet();

      return pool
        .filter((candidate) => candidate?.uri && !visited.has(candidate.uri))
        .map((candidate) => ({
          ...candidate,
          score: suggestScore(current, candidate, { bias }),
          move: describeMove(current.camelot, candidate.camelot),
          pitch: formatPitchDelta(current.tempo, candidate.tempo),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, maxSuggestions);
    },
  };
}

function anchorFor(uri, candidates) {
  return candidates.find((candidate) => candidate.uri === uri) ?? null;
}

function notify(message, isError: any = false) {
  if (typeof Spicetify !== 'undefined' && Spicetify?.showNotification) {
    Spicetify.showNotification(message, isError);
  }
}

export async function openSetBuilder(anchorUri) {
  if (!anchorUri) return;

  const drawer = openDrawer({
    title: 'Build a set',
    subtitle: 'Reading the list…',
    body: el('p', 'crate-drawer__empty', 'Reading track list…'),
  });

  let tracks;
  try {
    tracks = await loadContextTracks({
      signal: drawer.signal,
      onProgress: ({ done, total }: any) => {
        if (drawer.signal.aborted) return;
        if (total > 0) {
          drawer.setBody(
            el('p', 'crate-drawer__empty', `Loading track details… ${done} / ${total}`),
          );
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

  const all = tracks.map(hydrateCandidate).filter(Boolean);
  let anchor = anchorFor(anchorUri, all);

  // If the anchor came from outside the loaded context rows, synthesize it from trackDb if possible.
  if (!anchor) {
    const id = String(anchorUri).split(':')[2];
    const info = id ? trackDb[id] : null;
    if (info) {
      const details = readDomTrackDetails(anchorUri);
      anchor = hydrateCandidate({
        uri: anchorUri,
        id,
        title: details?.title || 'This track',
        artist: details?.artist || '',
      });
    }
  }

  if (!anchor) {
    drawer.setSubtitle('No key data yet');
    drawer.setBody(el('p', 'crate-drawer__empty', 'No key or BPM data for that track yet.'));
    return;
  }

  const session = createBuilderSession(anchor, all);
  let downloading = false;
  let downloadStatus = '';
  let activeDlBtn = null;

  const render = () => {
    activeDlBtn = null;
    const current = session.currentAnchor();
    const trail = session.getPicked();
    const suggestions = session.suggestions();
    const bias = session.getBias();

    const keyLabel = formatKeyLabel(current.key, current.mode, {
      // The same rule as the row badges below: with both off, the code alone (see compactKeyLabel).
      showKey: CONFIG.key,
      showCamelot: CONFIG.camelot || !CONFIG.key,
    });
    const bpmLabel = formatBpm(current.tempo);
    drawer.setSubtitle(
      `From ${current.title}${keyLabel ? ` · ${keyLabel}` : ''}${bpmLabel ? ` · ${bpmLabel}` : ''}`,
    );

    const bodyFrag = el('div');

    // 1. Session picked trail + Undo.
    const trailSection = el('div', 'crate-drawer__section');
    const trailHead = el('div', 'crate-drawer__actions');
    trailHead.appendChild(
      el(
        'span',
        'crate-picker__meta',
        `Set trail (${trail.length} track${trail.length === 1 ? '' : 's'})`,
      ),
    );

    const undoBtn = el('button', 'crate-btn crate-btn--ghost', 'Undo');
    undoBtn.type = 'button';
    undoBtn.disabled = !session.canUndo();
    undoBtn.addEventListener('click', () => {
      if (session.undo()) render();
    });
    trailHead.appendChild(undoBtn);
    trailSection.appendChild(trailHead);

    const trailList = el('div', 'crate-drawer__trail');
    trail.forEach((track, idx) => {
      const isCurrent = idx === trail.length - 1;
      const item = el('div', `crate-drawer__row${isCurrent ? ' crate-drawer__row--active' : ''}`);
      const titleWrap = el('span', 'crate-picker__title');
      titleWrap.append(
        el('span', 'crate-picker__index', String(idx + 1)),
        keyChip(track.camelot),
        el('span', null, track.artist ? `${track.title} — ${track.artist}` : track.title),
      );
      const previewBtn = previewButton(track.uri);

      item.append(titleWrap, previewBtn);
      trailList.appendChild(item);
    });
    trailSection.appendChild(trailList);
    bodyFrag.appendChild(trailSection);

    // 2. Energy bias selector.
    const biasSection = el('div', 'crate-drawer__section');
    const pills = el('div', 'crate-drawer__pills');
    for (const option of BIAS_OPTIONS) {
      const pill = el(
        'button',
        `crate-drawer__pill${option.id === bias ? ' crate-drawer__pill--active' : ''}`,
        option.label,
      );
      pill.type = 'button';
      pill.setAttribute('aria-pressed', String(option.id === bias));
      pill.addEventListener('click', () => {
        session.setBias(option.id);
        render();
      });
      pills.appendChild(pill);
    }
    biasSection.appendChild(pills);
    bodyFrag.appendChild(biasSection);

    // 3. Ranked next-track suggestions.
    if (suggestions.length === 0) {
      bodyFrag.appendChild(
        el('p', 'crate-drawer__empty', 'No remaining unpicked tracks with key data in this list.'),
      );
    } else {
      const list = el('div', 'crate-drawer__list');
      for (const candidate of suggestions) {
        const row = el('div', 'crate-drawer__row');

        const infoWrap = el('div', 'crate-picker__title');
        infoWrap.appendChild(keyChip(candidate.camelot));

        const textWrap = el('div');
        const label = candidate.artist
          ? `${candidate.title} — ${candidate.artist}`
          : candidate.title;
        textWrap.appendChild(el('div', null, label));
        const metaParts = [formatBpm(candidate.tempo), candidate.pitch, candidate.move].filter(
          Boolean,
        );
        textWrap.appendChild(el('div', 'crate-picker__meta', metaParts.join(' · ')));
        infoWrap.appendChild(textWrap);

        const actions = el('div', 'crate-drawer__actions');

        const previewBtn = previewButton(candidate.uri);

        const addBtn = el('button', 'crate-btn crate-btn--primary', '+ Add');
        addBtn.type = 'button';
        addBtn.addEventListener('click', async () => {
          if (!session.pick(candidate)) return;
          render();
          await queueTracks([candidate.uri]);
        });

        actions.append(previewBtn, addBtn);
        row.append(infoWrap, actions);
        list.appendChild(row);
      }
      bodyFrag.appendChild(list);
    }

    drawer.setBody(bodyFrag);

    // 4. Footer outputs for the built trail. Saved playlist and exported files share one name.
    const setName = `Diaton Set (${trail[0]?.title || 'Mix'})`;
    const footFrag = el('div');
    const primaryActions = el('div', 'crate-drawer__actions');

    const saveBtn = el('button', 'crate-btn crate-btn--primary', 'Save as new playlist');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      await saveAsNewPlaylist(
        setName,
        trail.map((t) => t.uri),
      );
      saveBtn.disabled = false;
    });
    primaryActions.appendChild(saveBtn);

    if (isBridgeConfigured()) {
      const dlBtn = el(
        'button',
        'crate-btn',
        downloading ? `Downloading ${downloadStatus}` : 'Download set',
      );
      dlBtn.type = 'button';
      dlBtn.disabled = downloading;
      activeDlBtn = dlBtn;
      dlBtn.addEventListener('click', async () => {
        downloading = true;
        downloadStatus = `0 / ${trail.length}`;
        render();
        await downloadTracks(
          trail.map((t) => t.uri),
          {
            trackMetaMap: buildTrackMetaMap(trail),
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

    const exportActions = buildExportButtons(() => trail, setName);
    footFrag.append(primaryActions, exportActions);
    drawer.setFooter(footFrag);
  };

  render();
}

let activeOpenListener = null;

export function registerSetBuilderMenu() {
  const item = new Spicetify.ContextMenu.Item(
    'Build a set from this track',
    (uris) => {
      if (uris?.length) openSetBuilder(uris[0]);
    },
    (uris) =>
      Array.isArray(uris) &&
      uris.length > 0 &&
      uris.every((uri) => uri.startsWith('spotify:track:')),
    Spicetify.SVGIcons?.list,
  );
  item.register();

  if (typeof document !== 'undefined') {
    if (activeOpenListener) {
      document.removeEventListener('crate-open-setbuilder', activeOpenListener);
    }
    activeOpenListener = (event) => {
      const uri = event?.detail?.uri;
      if (typeof uri === 'string' && uri.startsWith('spotify:track:')) {
        openSetBuilder(uri);
      }
    };
    document.addEventListener('crate-open-setbuilder', activeOpenListener);
  }

  return () => {
    item.deregister?.();
    if (typeof document !== 'undefined' && activeOpenListener) {
      document.removeEventListener('crate-open-setbuilder', activeOpenListener);
      activeOpenListener = null;
    }
  };
}
