/**
 * What Diaton knows about its own two fragile dependencies, so a blank column can be explained.
 *
 * Rows: Spotify has no API for "which track is this row", so `tracklist/rows.ts` reads it from
 * undocumented internals. Data: key and tempo come from two internal endpoints. Either can stop
 * working without an error anyone sees. This module only records what happened and turns it into
 * sentences; it has no DOM, no network and no Spicetify, and whoever calls it passes the clock.
 */

/** How a row's track was found. `none` is a track row nothing could be read from; `other` is a row
 * that is not a track (an episode, a local file, a grid that is not a tracklist) and is not counted. */
export type RowMethod = 'fiber' | 'attribute' | 'link' | 'none' | 'other';

export type SourceId = 'extendedMetadata' | 'audioFeatures';

export type SourceOutcome = 'unknown' | 'ok' | 'failed' | 'rate-limited' | 'off' | 'no-token';

export interface SourceState {
  outcome: SourceOutcome;
  /** When the outcome was recorded, or null if the source has not been asked this session. */
  at: number | null;
  /** When a rate limit or an expired token is due to clear. */
  until: number | null;
  /** The HTTP status, when there was one. Never the message: it can carry a URL. */
  status: number | null;
}

export interface RowSummary {
  seen: number;
  identified: number;
  fiber: number;
  attribute: number;
  link: number;
  unidentified: number;
}

export interface HealthLine {
  level: 'ok' | 'info' | 'warn' | 'err';
  text: string;
}

/** Fewer unrecognised rows than this is a short or odd page, not evidence of a layout change. */
export const LAYOUT_NOTICE_MIN_ROWS = 10;

export const LAYOUT_NOTICE =
  'Diaton could not recognise the tracks on this page. Spotify may have changed its layout: check for a Diaton update. Diaton settings has the details.';

const RATE_LIMIT_FALLBACK_MS = 60_000;

const emptySummary = (): RowSummary => ({
  seen: 0,
  identified: 0,
  fiber: 0,
  attribute: 0,
  link: 0,
  unidentified: 0,
});

const unknownSource = (): SourceState => ({
  outcome: 'unknown',
  at: null,
  until: null,
  status: null,
});

// The latest outcome for each row element. Weak, so rows the client has thrown away cost nothing.
let rowOutcomes = new WeakMap<object, { method: RowMethod; page: string }>();
// A running count for the page being looked at, for the layout notice. It counts row elements, and
// a virtualised list makes new ones as it scrolls, so it is not what settings shows.
let page = { key: '', counts: emptySummary() };
let layoutNoticeClaimed = false;
const sources: Record<SourceId, SourceState> = {
  extendedMetadata: unknownSource(),
  audioFeatures: unknownSource(),
};

function count(summary: RowSummary, method: RowMethod, by: number) {
  if (method === 'other') return;
  summary.seen += by;
  if (method === 'none') {
    summary.unidentified += by;
  } else {
    summary.identified += by;
    summary[method] += by;
  }
}

/** Record how one row's track was found. `pageKey` names the page, so a navigation starts a new count. */
export function recordRow(row: object | null, method: RowMethod, pageKey: string = '') {
  if (!row || typeof row !== 'object') return;
  if (pageKey !== page.key) page = { key: pageKey, counts: emptySummary() };

  const previous = rowOutcomes.get(row);
  // Same row, same page, same method: avoid redundant counter churn on scroll ticks.
  if (previous && previous.page === pageKey && previous.method === method) return;
  // A recycled row is the same element with another track in it: replace its outcome, not add to it.
  if (previous && previous.page === pageKey) count(page.counts, previous.method, -1);
  count(page.counts, method, 1);
  rowOutcomes.set(row, { method, page: pageKey });
}

/**
 * Rows seen and recognised. Given the rows on the page now, it counts exactly those; without, it
 * returns the running count for the current page.
 */
export function rowSummary(rows?: Iterable<object> | null): RowSummary {
  if (!rows) return { ...page.counts };
  const summary = emptySummary();
  for (const row of rows) {
    const outcome = row && typeof row === 'object' ? rowOutcomes.get(row) : null;
    if (outcome) count(summary, outcome.method, 1);
  }
  return summary;
}

/** True when enough rows of a page have been seen and not one could be recognised. */
export function layoutChangeSuspected(summary: RowSummary = page.counts) {
  return summary.seen >= LAYOUT_NOTICE_MIN_ROWS && summary.identified === 0;
}

/** True while the layout notice is due and has not been shown yet this session. */
export function layoutNoticePending() {
  return !layoutNoticeClaimed && layoutChangeSuspected();
}

/**
 * True once per session, when the page named is still the current one and still looks like a layout
 * change. The caller shows the notification; asking again returns false.
 */
export function claimLayoutNotice(pageKey: string = page.key) {
  if (pageKey !== page.key || !layoutNoticePending()) return false;
  layoutNoticeClaimed = true;
  return true;
}

export function layoutNoticeShown() {
  return layoutNoticeClaimed;
}

export function recordSourceOk(source: SourceId, now: number = Date.now()) {
  sources[source] = { outcome: 'ok', at: now, until: null, status: null };
}

/**
 * Record a failed request. `blockedUntil` is the caller's own back-off deadline, when it keeps one:
 * infinite means it has given the endpoint up for the session. Returns the error, so a `catch` can
 * record and rethrow in one line.
 */
export function recordSourceError(
  source: SourceId,
  error: any,
  blockedUntil?: number | null,
  now: number = Date.now(),
) {
  // A request cancelled by navigation, or skipped because a limit is already known, is not news.
  if (error?.name === 'AbortError' || error?.code === 'RATE_LIMITED') return error;

  const status = Number.isInteger(error?.status) ? error.status : null;
  const deadline = typeof blockedUntil === 'number' && blockedUntil > now ? blockedUntil : null;
  const set = (outcome: SourceOutcome, until: number | null = null) => {
    sources[source] = { outcome, at: now, until, status };
  };

  if (error?.code === 'NO_TOKEN') {
    set('no-token');
  } else if (status === 429) {
    const wait = error?.retryAfterMs > 0 ? error.retryAfterMs : RATE_LIMIT_FALLBACK_MS;
    set('rate-limited', deadline !== null && Number.isFinite(deadline) ? deadline : now + wait);
  } else if (deadline === Number.POSITIVE_INFINITY) {
    set('off');
  } else if (status === 401) {
    // The token expired mid-request; the client renews it by itself.
    set('no-token', deadline);
  } else {
    set('failed');
  }
  return error;
}

export function sourceState(source: SourceId): SourceState {
  return { ...sources[source] };
}

/** Forget everything. For tests; a session never needs it. */
export function resetHealth() {
  rowOutcomes = new WeakMap();
  page = { key: '', counts: emptySummary() };
  layoutNoticeClaimed = false;
  sources.extendedMetadata = unknownSource();
  sources.audioFeatures = unknownSource();
}

// --- sentences ------------------------------------------------------------------------------

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "40 seconds", "2 minutes", "3 hours": rounded, because these follow the word "about". */
export function roughSpan(ms: number) {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 60) return `${Math.max(10, Math.ceil(seconds / 10) * 10)} seconds`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return plural(minutes, 'minute');
  return plural(Math.round(minutes / 60), 'hour');
}

function ago(ms: number) {
  return ms < 60_000 ? 'less than a minute ago' : `${roughSpan(ms)} ago`;
}

/** The line about row detection. `columnOff` is the Display setting that removes the column. */
export function describeRows(summary: RowSummary, { columnOff = false }: any = {}): HealthLine {
  const { seen, identified, unidentified } = summary;
  if (seen === 0) {
    if (columnOff) {
      return {
        level: 'info',
        text: 'Track rows: not checked, because the Diaton column is switched off under Display.',
      };
    }
    return {
      level: 'info',
      text: "Track rows: none found on this page. If a tracklist is showing without Diaton's column, Spotify may have changed its layout: check for a Diaton update.",
    };
  }
  if (identified === 0) {
    return {
      level: 'err',
      text:
        seen === 1
          ? 'Diaton could not recognise the track on this page. Spotify may have changed its layout: check for a Diaton update.'
          : `Diaton could not recognise any of the ${seen} tracks on this page. Spotify may have changed its layout: check for a Diaton update.`,
    };
  }
  if (unidentified > 0) {
    return {
      level: 'warn',
      text: `Diaton recognised ${identified} of the ${seen} tracks on this page. The other ${unidentified} ${unidentified === 1 ? 'stays' : 'stay'} blank.`,
    };
  }
  const fallback = summary.attribute + summary.link;
  if (fallback > 0) {
    return {
      level: 'warn',
      text: `Track rows: working, but ${fallback} of ${seen} needed a fallback. Spotify may be changing its layout: check for a Diaton update if rows go blank.`,
    };
  }
  return { level: 'ok', text: 'Track rows: working.' };
}

const SOURCE_WORDS: Record<SourceId, { label: string; thing: string; aside: string }> = {
  extendedMetadata: {
    label: 'Key data',
    thing: "Spotify's key data",
    aside: 'Rows fill in when it responds.',
  },
  audioFeatures: {
    label: 'Energy and the other descriptors',
    thing: "Spotify's audio-features data",
    aside: 'Key and BPM do not depend on it.',
  },
};

/** The line about one data source. */
export function describeSource(source: SourceId, state: SourceState, now: number): HealthLine {
  const { label, thing, aside } = SOURCE_WORDS[source];
  // The key data line is the one people are looking for, so it reads as a bare sentence. The second
  // source would otherwise repeat it word for word, so it names itself first.
  const lead = source === 'extendedMetadata' ? '' : `${label}: `;
  const since = state.at === null ? 0 : now - state.at;

  switch (state.outcome) {
    case 'ok':
      return { level: 'ok', text: `${label}: working.` };
    case 'rate-limited':
      if (state.until !== null && state.until > now) {
        return {
          level: 'warn',
          text: `${lead}Spotify is limiting requests; Diaton will try again in about ${roughSpan(state.until - now)}.`,
        };
      }
      return {
        level: 'info',
        text: `${lead}Spotify was limiting requests. Diaton asks again as rows come into view.`,
      };
    case 'failed':
      return {
        level: 'err',
        text: `${thing} could not be reached (last tried ${ago(since)}). ${aside}`,
      };
    case 'no-token':
      return {
        level: 'warn',
        text: `${lead}Diaton had no valid Spotify sign-in token for its last request (${ago(since)}). Spotify renews it by itself; rows fill in when it does.`,
      };
    case 'off':
      return {
        level: 'info',
        text:
          source === 'audioFeatures'
            ? `${label}: Spotify has switched this source off for the session. ${aside}`
            : `${label}: switched off for this session. Restart Spotify to try again.`,
      };
    default:
      return { level: 'info', text: `${label}: not asked for yet this session.` };
  }
}

export interface HealthSnapshot {
  rows: RowSummary;
  columnOff: boolean;
  extendedMetadata: SourceState;
  audioFeatures: SourceState;
  layoutNoticeShown: boolean;
}

/** Everything settings and the diagnostics need, read at one moment. */
export function healthSnapshot({ rows, columnOff = false }: any = {}): HealthSnapshot {
  return {
    rows: rowSummary(rows),
    columnOff: Boolean(columnOff),
    extendedMetadata: sourceState('extendedMetadata'),
    audioFeatures: sourceState('audioFeatures'),
    layoutNoticeShown: layoutNoticeClaimed,
  };
}

/** The status block, top to bottom: rows first, since without them no data can show at all. */
export function healthLines(snapshot: HealthSnapshot, now: number = Date.now()): HealthLine[] {
  return [
    describeRows(snapshot.rows, { columnOff: snapshot.columnOff }),
    describeSource('extendedMetadata', snapshot.extendedMetadata, now),
    describeSource('audioFeatures', snapshot.audioFeatures, now),
  ];
}

function sourceDiagnostic(state: SourceState, now: number) {
  if (state.outcome === 'unknown') return 'not asked yet';
  const parts: string[] = [
    state.outcome === 'off' ? 'switched off for the session' : state.outcome,
  ];
  if (state.status !== null) parts.push(`HTTP ${state.status}`);
  if (state.at !== null) parts.push(ago(now - state.at));
  if (state.until !== null && state.until > now && Number.isFinite(state.until)) {
    parts.push(`retry in about ${roughSpan(state.until - now)}`);
  }
  return parts.join(', ');
}

// A version is the only free text that reaches the clipboard from outside, so it is cut down to what
// a version can be: no spaces, no slashes, nothing long enough to be anything else.
function versionWord(value: unknown) {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  return /^[\w.+-]{1,40}$/.test(text) ? text : '';
}

/**
 * The plain-text summary behind "Copy diagnostics". It is meant to be pasted into a bug report, so
 * it holds versions, counts and outcomes only: no token, no track, no URL, no error message.
 */
export function diagnosticsText({
  version,
  spotifyVersion,
  helper,
  snapshot,
  now = Date.now(),
}: {
  version: string;
  spotifyVersion?: unknown;
  /** The helper or bridge that last answered, if one has. Left out of the text when null. */
  helper?: { version?: unknown; kind?: 'helper' | 'bridge' } | null;
  snapshot: HealthSnapshot;
  now?: number;
}) {
  const { rows } = snapshot;
  const lines = [
    `Diaton ${versionWord(version) || 'unknown'}`,
    `Spotify client: ${versionWord(spotifyVersion) || 'unknown'}`,
  ];
  if (helper) {
    const name = helper.kind === 'bridge' ? 'Remote bridge' : 'Download helper';
    lines.push(`${name}: ${versionWord(helper.version) || 'version not readable'}`);
  }
  lines.push(
    snapshot.columnOff && rows.seen === 0
      ? 'Track rows: column switched off'
      : `Track rows: ${rows.seen} seen, ${rows.identified} recognised (fiber ${rows.fiber}, attribute ${rows.attribute}, link ${rows.link}), ${rows.unidentified} not recognised`,
    `Key data (extended-metadata): ${sourceDiagnostic(snapshot.extendedMetadata, now)}`,
    `Audio features: ${sourceDiagnostic(snapshot.audioFeatures, now)}`,
    `Layout notice shown this session: ${snapshot.layoutNoticeShown ? 'yes' : 'no'}`,
  );
  return lines.join('\n');
}
