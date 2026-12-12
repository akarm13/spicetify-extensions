import { CONFIG, DOWNLOAD_FORMAT_BY_ID, isBridgeConfigured } from '../config.ts';
import { trackDb } from '../data/trackCache.ts';
import { downloadTracks } from '../download/menu.ts';
import {
  cancelActiveDownloads,
  getDownloadProgress,
  setDownloadDrawerOpen,
  subscribeDownloadProgress,
} from '../download/progress.ts';
import { formatBpm, formatKeyLabel } from '../music/format.ts';
import { assessTransition, describeMove, pitchPercent } from '../music/mixing.ts';
import { tempoFactorTag } from '../music/theory.ts';
import {
  listTrackSources,
  loadContextTracks,
  loadSourceTracks,
  SOURCE_TRACK_CAP,
} from '../spotify/contextTracks.ts';
import { isTrackUri, parseTrackId } from '../spotify/uri.ts';
import { keyChip } from '../ui/chip.ts';
import { ICON_ADD, ICON_FIT_CLASH, ICON_FIT_GOOD, ICON_FIT_OK } from '../ui/icons.ts';
import { el } from '../utils/dom.ts';
import { openDrawer } from './drawer.ts';
import { estimateSetDurationMs, pairScore } from './sequencer.ts';
import {
  buildTrackMetaMap,
  hydrateCandidate,
  openSetPlanner,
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
 *
 * Suggestions come from the list the builder was opened on unless the user picks another source
 * (Liked Songs or one of their playlists) and loads it; whatever the source, a track already in
 * the set is never suggested.
 */

// How many suggestions are shown to begin with, and how many more each "Show more" reveals.
const MAX_SUGGESTIONS = 12;
// The source every session starts on: the list the builder was opened from.
const THIS_LIST = 'this-list';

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
 * and re-ranks candidates under `steady | build | cooldown` bias. The ranking is the mixing score
 * less a penalty for following a track with another by the same artist.
 *
 * `suggestions()` is the top of the ranking; `showMore()` reveals the next `maxSuggestions` of it.
 * Anything that re-ranks (a pick, an undo, a new bias, a new pool) starts again from the top.
 */
export function createBuilderSession(
  anchor,
  allCandidates,
  { maxSuggestions = MAX_SUGGESTIONS }: any = {},
) {
  let pool = Array.isArray(allCandidates) ? allCandidates.slice() : [];
  const picked = anchor ? [anchor] : [];
  let bias = 'steady';
  let shown = maxSuggestions;

  const visitedSet = () => new Set(picked.map((track) => track.uri));
  const unpicked = () => {
    const visited = visitedSet();
    return pool.filter((candidate) => candidate?.uri && !visited.has(candidate.uri));
  };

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
        shown = maxSuggestions;
      }
      return bias;
    },
    /** Rank a different set of candidates, e.g. another playlist. The set so far is untouched. */
    setPool(candidates) {
      pool = Array.isArray(candidates) ? candidates.slice() : [];
      shown = maxSuggestions;
    },
    canUndo() {
      return picked.length > 1;
    },
    pick(track) {
      if (!track?.uri || visitedSet().has(track.uri)) return false;
      picked.push(track);
      shown = maxSuggestions;
      return true;
    },
    undo() {
      if (picked.length <= 1) return null;
      shown = maxSuggestions;
      return picked.pop();
    },
    removeAt(index) {
      if (picked.length <= 1 || index <= 0 || index >= picked.length) return null;
      shown = maxSuggestions;
      const [removed] = picked.splice(index, 1);
      return removed ?? null;
    },
    /** How many candidates could be suggested in all, shown or not. */
    suggestionCount() {
      return picked.length > 0 ? unpicked().length : 0;
    },
    /** How many more "Show more" would reveal: a full step, or whatever is left. */
    moreCount() {
      return Math.max(0, Math.min(maxSuggestions, this.suggestionCount() - shown));
    },
    showMore() {
      if (this.moreCount() > 0) shown += maxSuggestions;
      return shown;
    },
    suggestions() {
      const current = picked[picked.length - 1];
      if (!current) return [];

      // Every candidate is scored, but only the ones shown get their move, level and pitch worked
      // out: a loaded library is a couple of thousand candidates and a dozen rows.
      return unpicked()
        .map((candidate) => ({ candidate, score: pairScore(current, candidate, { bias }) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, shown)
        .map(({ candidate, score }) => ({
          ...candidate,
          score,
          move: describeMove(current.camelot, candidate.camelot),
          level: assessTransition(current, candidate).level,
          pitch: formatPitchDelta(current.tempo, candidate.tempo),
        }));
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

  let unsubscribeDownload = null;
  let renderFooterFn: (() => void) | null = null;
  let dlProgress = getDownloadProgress();

  const drawer = openDrawer({
    title: 'Build a set',
    subtitle: 'Reading the list…',
    body: el('p', 'crate-drawer__empty', 'Reading track list…'),
    onClose: () => {
      unsubscribeDownload?.();
      unsubscribeDownload = null;
      setDownloadDrawerOpen(false);
    },
  });

  setDownloadDrawerOpen(true);
  unsubscribeDownload = subscribeDownloadProgress((snapshot) => {
    dlProgress = snapshot;
    if (!drawer.signal.aborted && renderFooterFn) renderFooterFn();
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
    const id = parseTrackId(anchorUri);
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

  // Where suggestions come from. `activeSource` is the one being ranked; `chosenSource` is what the
  // picker shows, which runs ahead of it while a source waits to be loaded or is loading.
  let listed = { sources: [], liked: true, playlists: true };
  let activeSource = THIS_LIST;
  let chosenSource = THIS_LIST;
  let sourceNote = '';
  let load = null; // { uri, controller, done, total }
  let activeProgress = null;
  // Sources loaded in this session, so going back to one does not ask to load it again.
  const loaded = new Map([[THIS_LIST, { candidates: all, note: '' }]]);

  const count = (n) => Number(n).toLocaleString('en-US');
  const sourceName = (uri) =>
    uri === THIS_LIST
      ? 'this list'
      : listed.sources.find((source) => source.uri === uri)?.name || 'that source';
  const progressText = () =>
    load && load.total > 0
      ? `Loading key and BPM… ${count(load.done)} / ${count(load.total)}`
      : 'Reading the track list…';

  const cancelLoad = () => {
    if (!load) return;
    load.controller.abort(new DOMException('Source load cancelled', 'AbortError'));
    load = null;
  };
  // Closing the drawer stops a load in flight, as it stops everything else the drawer started.
  drawer.signal.addEventListener?.('abort', cancelLoad);

  const useSource = (uri) => {
    const entry = loaded.get(uri);
    if (!entry) return;
    activeSource = uri;
    chosenSource = uri;
    sourceNote = entry.note;
    session.setPool(entry.candidates);
  };

  // Loading a source fetches key data for every track in it, so it only ever starts from the Load
  // button, shows how far it has got, and can be cancelled.
  const loadSource = async (uri) => {
    cancelLoad();
    const controller = new AbortController();
    const mine = { uri, controller, done: 0, total: 0 };
    load = mine;
    sourceNote = '';
    render();

    let sourceTracks;
    try {
      sourceTracks = await loadSourceTracks(uri, {
        signal: controller.signal,
        onProgress: ({ done, total }: any) => {
          if (load !== mine) return;
          mine.done = done;
          mine.total = total;
          if (activeProgress) activeProgress.textContent = progressText();
        },
      });
    } catch (error) {
      // Cancelled, superseded by another pick, or the drawer closed: whoever did that has already
      // put the panel in its next state.
      if (load !== mine || controller.signal.aborted) return;
      load = null;
      chosenSource = activeSource;
      sourceNote = `Could not load ${sourceName(uri)}: ${error?.message || 'unknown error'}. Still suggesting from ${sourceName(activeSource)}.`;
      render();
      return;
    }
    if (load !== mine || controller.signal.aborted) return;
    load = null;

    const candidates = sourceTracks.map(hydrateCandidate).filter(Boolean);
    const parts = [];
    if (sourceTracks.capped) {
      parts.push(
        `Only the ${count(sourceTracks.length)} most recently added of ${count(sourceTracks.total)} tracks are loaded.`,
      );
    }
    const unkeyed = sourceTracks.length - candidates.length;
    if (unkeyed > 0) {
      parts.push(
        `${count(unkeyed)} track${unkeyed === 1 ? ' has' : 's have'} no key or BPM and cannot be suggested.`,
      );
    }
    loaded.set(uri, { candidates, note: parts.join(' ') });
    useSource(uri);
    render();
  };

  const chooseSource = (uri) => {
    cancelLoad();
    chosenSource = uri;
    // A source already loaded (and this list always is) switches at once; a new one waits for Load.
    if (loaded.has(uri)) useSource(uri);
    else sourceNote = '';
    render();
  };

  /** The source picker, and under it whichever of Load, progress with Cancel, or a note applies. */
  const sourceSection = () => {
    const section = el('div', 'crate-drawer__section');
    const label = el('label', 'crate-drawer__label', 'Suggest from');
    const select = el('select', 'crate-source__select');
    select.dataset.crateFocus = 'source';
    select.id = 'crate-source-select';
    label.setAttribute('for', select.id);
    const options = [{ uri: THIS_LIST, name: 'This list' }, ...listed.sources];
    for (const source of options) {
      const option = el('option', '', source.name);
      option.value = source.uri;
      option.selected = source.uri === chosenSource;
      select.appendChild(option);
    }
    select.value = chosenSource;
    select.addEventListener('change', () => chooseSource(select.value));
    section.append(label, select);

    if (load) {
      const line = el('div', 'crate-source__line');
      activeProgress = el('span', 'crate-picker__meta', progressText());
      activeProgress.setAttribute('role', 'status');
      const cancelBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Cancel');
      cancelBtn.type = 'button';
      cancelBtn.dataset.crateFocus = 'source-cancel';
      cancelBtn.addEventListener('click', () => {
        cancelLoad();
        chosenSource = activeSource;
        render();
      });
      line.append(activeProgress, cancelBtn);
      section.appendChild(line);
    } else if (chosenSource !== activeSource) {
      const line = el('div', 'crate-source__line');
      line.appendChild(
        el(
          'span',
          'crate-picker__meta',
          `Loading fetches key and BPM for every track, up to the ${count(SOURCE_TRACK_CAP)} most recently added.`,
        ),
      );
      const loadBtn = el('button', 'crate-btn crate-btn--small', 'Load');
      loadBtn.type = 'button';
      loadBtn.dataset.crateFocus = 'source-load';
      loadBtn.addEventListener('click', () => loadSource(chosenSource));
      line.appendChild(loadBtn);
      section.appendChild(line);
    }

    if (sourceNote) section.appendChild(el('p', 'crate-source__note', sourceNote));

    // Said once, plainly, when the client cannot offer a source at all; "This list" still works.
    const missing = [
      listed.liked ? '' : 'Liked Songs',
      listed.playlists ? '' : 'your playlists',
    ].filter(Boolean);
    if (missing.length > 0) {
      section.appendChild(
        el(
          'p',
          'crate-source__note',
          `This Spotify client cannot list ${missing.join(' or ')}, so ${missing.length === 2 ? 'suggestions come from this list' : 'that source is not offered'}.`,
        ),
      );
    }
    return section;
  };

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

  const removeFromTrail = async (idx) => {
    const removed = session.removeAt(idx);
    if (!removed) return;
    render();
    const queued = queuedByAdd.get(removed.uri);
    queuedByAdd.delete(removed.uri);
    if (queued && (await queued)) await unqueueTracks([removed.uri]);
  };

  const render = () => {
    activeProgress = null;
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

    // 1. The set so far, with runtime and Undo.
    const trailSection = el('div', 'crate-drawer__section');
    const trailHead = el('div', 'crate-drawer__bar');
    const approxMin = Math.max(1, Math.round(estimateSetDurationMs(trail) / 60_000));
    trailHead.appendChild(
      el(
        'span',
        'crate-drawer__label',
        `Your set · ${trail.length} track${trail.length === 1 ? '' : 's'} · ~${approxMin}m`,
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
      if (idx > 0) {
        const seam = assessTransition(trail[idx - 1], track);
        if (seam && seam.summary) {
          trailList.appendChild(
            el(
              'div',
              `crate-drawer__seam${seam.level === 'clash' ? ' crate-drawer__seam--rough' : ''}`,
              seam.summary,
            ),
          );
        }
      }
      const isCurrent = idx === trail.length - 1;
      const item = el('div', `crate-drawer__row${isCurrent ? ' crate-drawer__row--active' : ''}`);
      const titleWrap = el('span', 'crate-picker__title');
      titleWrap.append(
        el('span', 'crate-picker__index', String(idx + 1)),
        keyChip(track.camelot),
        trackText(track.title, track.artist),
      );
      const rowActions = el('div', 'crate-drawer__actions');
      rowActions.appendChild(previewButton(track.uri));
      if (idx > 0) {
        const removeBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--icon', '×');
        removeBtn.type = 'button';
        removeBtn.dataset.crateFocus = `remove:${track.uri}`;
        removeBtn.title = 'Remove from set';
        removeBtn.setAttribute('aria-label', `Remove ${track.title} from set`);
        removeBtn.addEventListener('click', () => removeFromTrail(idx));
        rowActions.appendChild(removeBtn);
      }
      item.append(titleWrap, rowActions);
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

    // 3. Where the suggestions come from.
    bodyFrag.appendChild(sourceSection());

    // 4. Ranked next-track suggestions, a dozen at a time.
    const suggestSection = el('div', 'crate-drawer__section');
    const available = session.suggestionCount();
    suggestSection.appendChild(
      el(
        'span',
        'crate-drawer__label',
        available > suggestions.length
          ? `Suggestions · ${count(suggestions.length)} of ${count(available)}`
          : 'Suggestions',
      ),
    );
    if (suggestions.length === 0) {
      suggestSection.appendChild(
        el(
          'p',
          'crate-drawer__empty',
          `No remaining unpicked tracks with key data in ${sourceName(activeSource)}.`,
        ),
      );
    } else {
      const list = el('div', 'crate-drawer__list');
      for (const candidate of suggestions) list.appendChild(suggestionRow(candidate));
      suggestSection.appendChild(list);

      const more = session.moreCount();
      if (more > 0) {
        const moreBtn = el('button', 'crate-btn crate-btn--ghost', `Show ${more} more`);
        moreBtn.type = 'button';
        moreBtn.dataset.crateFocus = 'more';
        moreBtn.addEventListener('click', () => {
          session.showMore();
          render();
        });
        suggestSection.appendChild(moreBtn);
      }
    }
    bodyFrag.appendChild(suggestSection);

    drawer.setBody(bodyFrag);
    renderFooter();
  };

  const renderFooter = () => {
    const trail = session.getPicked();
    // 5. Footer outputs for the built trail. Saved playlist and exported files share one name.
    const setName = `Diaton Set (${trail[0]?.title || 'Mix'})`;
    const footFrag = el('div', 'crate-plan__foot');

    if (dlProgress?.active) {
      const dlBar = el('div', 'crate-plan__dl-status');
      dlBar.setAttribute('role', 'status');
      dlBar.setAttribute('aria-live', 'polite');
      const dlBody = el('div', 'crate-plan__dl-body');
      const currentIndex = Math.min(dlProgress.done + 1, Math.max(1, dlProgress.total));
      dlBody.appendChild(
        el(
          'span',
          'crate-plan__dl-counts',
          `Downloading ${currentIndex} of ${dlProgress.total} (${dlProgress.remaining} left)`,
        ),
      );
      dlBody.appendChild(
        el(
          'span',
          'crate-plan__dl-detail',
          dlProgress.currentTitle
            ? `${dlProgress.stage} · ${dlProgress.currentTitle}`
            : dlProgress.stage,
        ),
      );
      const cancelDlBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Cancel');
      cancelDlBtn.type = 'button';
      cancelDlBtn.dataset.crateFocus = 'download-cancel';
      cancelDlBtn.addEventListener('click', () => {
        cancelActiveDownloads();
      });
      dlBar.append(dlBody, cancelDlBtn);
      footFrag.appendChild(dlBar);
    }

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

    if (trail.length >= 2) {
      const planBtn = el('button', 'crate-btn crate-btn--ghost', 'Refine in Planner');
      planBtn.type = 'button';
      planBtn.dataset.crateFocus = 'open-planner';
      planBtn.addEventListener('click', () => {
        void openSetPlanner(trail.map((t) => t.uri));
      });
      primaryActions.appendChild(planBtn);
    }

    if (isBridgeConfigured()) {
      const dlActive = Boolean(dlProgress?.active || downloading);
      const fmtShort = DOWNLOAD_FORMAT_BY_ID[CONFIG.downloadFormat]?.shortLabel || 'FLAC';
      const dlBtn = el('button', 'crate-btn', dlActive ? 'Downloading…' : `Download (${fmtShort})`);
      dlBtn.type = 'button';
      dlBtn.dataset.crateFocus = 'download';
      dlBtn.disabled = dlActive;
      dlBtn.addEventListener('click', async () => {
        downloading = true;
        renderFooter();
        try {
          await downloadTracks(
            trail.map((t) => t.uri),
            {
              trackMetaMap: buildTrackMetaMap(trail),
            },
          );
        } finally {
          downloading = false;
          if (!drawer.signal.aborted) renderFooter();
        }
      });
      primaryActions.appendChild(dlBtn);
    }

    const exportActions = buildExportButtons(() => session.getPicked(), setName);
    footFrag.append(primaryActions, exportActions);
    drawer.setFooter(footFrag);
  };

  renderFooterFn = renderFooter;
  render();

  // The user's playlists are listed after the first paint, so the panel never waits on them.
  listTrackSources({ signal: drawer.signal }).then((result) => {
    if (drawer.signal.aborted) return;
    listed = result;
    render();
  });
}

let activeOpenListener = null;

export function registerSetBuilderMenu() {
  const item = new Spicetify.ContextMenu.Item(
    'Build a set from this track',
    (uris) => {
      if (uris?.length) openSetBuilder(uris[0]);
    },
    (uris) => Array.isArray(uris) && uris.length > 0 && uris.every((uri) => isTrackUri(uri)),
    'enhance',
  );
  item.register();

  if (typeof document !== 'undefined') {
    if (activeOpenListener) {
      document.removeEventListener('crate-open-setbuilder', activeOpenListener);
    }
    activeOpenListener = (event) => {
      const uri = event?.detail?.uri;
      if (isTrackUri(uri)) {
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
