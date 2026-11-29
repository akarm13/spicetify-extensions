import { CONFIG, isBridgeConfigured } from '../config.ts';
import { trackDb } from '../data/trackCache.ts';
import { downloadTracks } from '../download/menu.ts';
import { formatBpm, formatKeyLabel } from '../music/format.ts';
import { assessTransition, describeMove, pitchPercent, suggestScore } from '../music/mixing.ts';
import { tempoFactorTag } from '../music/theory.ts';
import { loadContextTracks } from '../spotify/contextTracks.ts';
import { keyChip } from '../ui/chip.ts';
import { ICON_ADD, ICON_FIT_CLASH, ICON_FIT_GOOD, ICON_FIT_OK } from '../ui/icons.ts';
import { el } from '../utils/dom.ts';
import { openDrawer } from './drawer.ts';
import {
  buildTrackMetaMap,
  hydrateCandidate,
  queueTracks,
  unqueueTracks,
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
  // A true minus sign, as in the moves ("−1"), not a hyphen.
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  const assessment = assessTransition({ tempo: fromTempo }, { tempo: toTempo });
  return `${sign}${Math.abs(rounded)}%${tempoFactorTag(assessment.tempoFactor)}`;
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
          level: assessTransition(current, candidate).level,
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

/** Title over artist, both truncating cleanly. */
function trackText(title, artist, second?: Node) {
  const text = el('span', 'crate-track');
  text.appendChild(el('span', 'crate-track__title', title));
  const line = el('span', 'crate-track__sub');
  if (second) line.appendChild(second);
  if (artist) line.appendChild(el('span', 'crate-track__artist', artist));
  text.appendChild(line);
  return text;
}

const FIT_ICON = { great: ICON_FIT_GOOD, ok: ICON_FIT_OK, clash: ICON_FIT_CLASH };

let addSuggestion = null;

/**
 * One suggestion: key badge; title, then the fit icon, the move and the artist; BPM and pitch in
 * an aligned column; preview and a quiet add button. The move comes before the artist so it is
 * never the part that truncates.
 */
function suggestionRow(candidate) {
  const row = el('div', 'crate-drawer__row crate-suggest');

  const fit = el('span', `crate-suggest__fit crate-suggest__fit--${candidate.level}`);
  fit.innerHTML = FIT_ICON[candidate.level] || ICON_FIT_OK;
  // "(half-time)" / "(double-time)" belongs with the move, not squeezed into the stats column.
  const pitch = String(candidate.pitch || '');
  const factor = /\((half|double)-time\)$/.exec(pitch);
  const move = el('span', 'crate-suggest__move');
  move.append(
    fit,
    el('span', '', factor ? `${candidate.move} · ${factor[1]}-time` : candidate.move),
  );

  const main = el('div', 'crate-picker__title');
  main.append(keyChip(candidate.camelot), trackText(candidate.title, candidate.artist, move));

  const stats = el('div', 'crate-suggest__stats');
  stats.append(
    el('span', 'crate-suggest__bpm', formatBpm(candidate.tempo)),
    el('span', 'crate-suggest__pitch', factor ? pitch.slice(0, factor.index).trim() : pitch),
  );

  const add = el('button', 'crate-btn crate-btn--ghost crate-btn--icon crate-suggest__add');
  add.type = 'button';
  add.dataset.crateFocus = `add:${candidate.uri}`;
  add.innerHTML = ICON_ADD;
  add.title = 'Add to set';
  add.setAttribute('aria-label', `Add ${candidate.title} to the set`);
  add.addEventListener('click', () => addSuggestion?.(candidate));

  const actions = el('div', 'crate-drawer__actions');
  actions.append(previewButton(candidate.uri), add);
  row.append(main, stats, actions);
  return row;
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

  // What this session's Add put in Spotify's queue, so Undo can take exactly that back out and
  // nothing the user queued themselves. Kept as the pending request: Undo can be pressed before the
  // add has finished.
  const queuedByAdd = new Map();

  addSuggestion = async (candidate) => {
    if (!session.pick(candidate)) return;
    render();
    const queued = queueTracks([candidate.uri]);
    queuedByAdd.set(candidate.uri, queued);
    await queued;
  };

  const undoLast = async () => {
    const removed = session.undo();
    if (!removed) return;
    render();
    const queued = queuedByAdd.get(removed.uri);
    queuedByAdd.delete(removed.uri);
    // Undo used to leave the track queued, so it still played after being taken out of the set.
    if (queued && (await queued)) await unqueueTracks([removed.uri]);
  };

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

    // 1. The set so far, with Undo.
    const trailSection = el('div', 'crate-drawer__section');
    const trailHead = el('div', 'crate-drawer__bar');
    trailHead.appendChild(
      el(
        'span',
        'crate-drawer__label',
        `Your set · ${trail.length} track${trail.length === 1 ? '' : 's'}`,
      ),
    );
    const undoBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Undo');
    undoBtn.type = 'button';
    undoBtn.dataset.crateFocus = 'undo';
    undoBtn.disabled = !session.canUndo();
    undoBtn.addEventListener('click', undoLast);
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
        trackText(track.title, track.artist),
      );
      item.append(titleWrap, previewButton(track.uri));
      trailList.appendChild(item);
    });
    trailSection.appendChild(trailList);
    bodyFrag.appendChild(trailSection);

    // 2. Which way the energy should go next.
    const biasSection = el('div', 'crate-drawer__section');
    biasSection.appendChild(el('span', 'crate-drawer__label', 'Energy'));
    const pills = el('div', 'crate-drawer__pills');
    pills.setAttribute('role', 'group');
    pills.setAttribute('aria-label', 'Energy direction');
    for (const option of BIAS_OPTIONS) {
      const pill = el(
        'button',
        `crate-drawer__pill${option.id === bias ? ' crate-drawer__pill--active' : ''}`,
        option.label,
      );
      pill.type = 'button';
      pill.dataset.crateFocus = `bias:${option.id}`;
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
    const suggestSection = el('div', 'crate-drawer__section');
    suggestSection.appendChild(el('span', 'crate-drawer__label', 'Suggestions'));
    if (suggestions.length === 0) {
      suggestSection.appendChild(
        el('p', 'crate-drawer__empty', 'No remaining unpicked tracks with key data in this list.'),
      );
    } else {
      const list = el('div', 'crate-drawer__list');
      for (const candidate of suggestions) list.appendChild(suggestionRow(candidate));
      suggestSection.appendChild(list);
    }
    bodyFrag.appendChild(suggestSection);

    drawer.setBody(bodyFrag);

    // 4. Footer outputs for the built trail. Saved playlist and exported files share one name.
    const setName = `Diaton Set (${trail[0]?.title || 'Mix'})`;
    const footFrag = el('div');
    const primaryActions = el('div', 'crate-drawer__actions');

    const saveBtn = el('button', 'crate-btn crate-btn--primary', 'Save as new playlist');
    saveBtn.type = 'button';
    saveBtn.dataset.crateFocus = 'save';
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
      dlBtn.dataset.crateFocus = 'download';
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
