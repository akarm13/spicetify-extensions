import test from 'node:test';
import assert from 'node:assert/strict';

const health = await import('../src/data/health.ts');
const {
  claimLayoutNotice,
  describeRows,
  describeSource,
  diagnosticsText,
  healthLines,
  healthSnapshot,
  LAYOUT_NOTICE_MIN_ROWS,
  layoutChangeSuspected,
  layoutNoticePending,
  recordRow,
  recordSourceError,
  recordSourceOk,
  resetHealth,
  roughSpan,
  rowSummary,
  sourceState,
} = health;

const NOW = 1_700_000_000_000;
const rows = (n) => Array.from({ length: n }, () => ({}));
const httpError = (status, extra = {}) =>
  Object.assign(new Error(`HTTP ${status}`), { status }, extra);

test.beforeEach(() => resetHealth());

test('rows are counted by how their track was found, and other rows are left out', () => {
  const [a, b, c, d, episode] = rows(5);
  recordRow(a, 'fiber', '/playlist/1');
  recordRow(b, 'fiber', '/playlist/1');
  recordRow(c, 'link', '/playlist/1');
  recordRow(d, 'none', '/playlist/1');
  recordRow(episode, 'other', '/playlist/1');

  const expected = { seen: 4, identified: 3, fiber: 2, attribute: 0, link: 1, unidentified: 1 };
  assert.deepEqual(rowSummary(), expected);
  // Asked about particular rows, it counts those and no others.
  assert.deepEqual(rowSummary([a, b, c, d, episode, {}]), expected);
  assert.deepEqual(rowSummary([d, episode]), {
    ...expected,
    seen: 1,
    identified: 0,
    fiber: 0,
    link: 0,
  });

  // Junk is ignored, not thrown on.
  recordRow(null, 'fiber', '/playlist/1');
  assert.deepEqual(rowSummary(), expected);
});

test('a recycled row replaces its outcome, and a new page starts a new count', () => {
  const [row, other] = rows(2);
  recordRow(row, 'none', '/playlist/1');
  recordRow(row, 'none', '/playlist/1');
  assert.equal(rowSummary().seen, 1, 'the same row asked twice is one row');

  recordRow(row, 'fiber', '/playlist/1');
  assert.deepEqual(
    [rowSummary().seen, rowSummary().identified, rowSummary().unidentified],
    [1, 1, 0],
  );

  recordRow(other, 'attribute', '/album/2');
  assert.deepEqual(rowSummary(), {
    seen: 1,
    identified: 1,
    fiber: 0,
    attribute: 1,
    link: 0,
    unidentified: 0,
  });
  // The row from the old page is still known for what it was, if it is still on screen.
  assert.equal(rowSummary([row, other]).seen, 2);
});

test('a layout change is suspected only from a full page with nothing recognised', () => {
  const page = rows(LAYOUT_NOTICE_MIN_ROWS);
  page.slice(0, -1).forEach((row) => recordRow(row, 'none', '/playlist/1'));
  assert.equal(rowSummary().seen, LAYOUT_NOTICE_MIN_ROWS - 1);
  assert.equal(layoutChangeSuspected(), false, 'nine rows are not enough to say');

  recordRow(page.at(-1), 'none', '/playlist/1');
  assert.equal(layoutChangeSuspected(), true);

  // One recognised row means detection works; the rest are odd rows, not a new layout.
  recordRow(page[0], 'link', '/playlist/1');
  assert.equal(layoutChangeSuspected(), false);

  // Episodes and local files never add up to a layout change.
  resetHealth();
  rows(40).forEach((row) => recordRow(row, 'other', '/show/1'));
  assert.equal(layoutChangeSuspected(), false);
});

test('the layout notice is claimed once per session, and only for the page still showing', () => {
  rows(12).forEach((row) => recordRow(row, 'none', '/playlist/1'));
  assert.equal(layoutNoticePending(), true);
  assert.equal(claimLayoutNotice('/album/9'), false, 'the user has moved on');
  assert.equal(claimLayoutNotice('/playlist/1'), true);
  assert.equal(claimLayoutNotice('/playlist/1'), false);
  assert.equal(layoutNoticePending(), false);

  rows(12).forEach((row) => recordRow(row, 'none', '/playlist/2'));
  assert.equal(layoutChangeSuspected(), true, 'still true of the new page');
  assert.equal(claimLayoutNotice('/playlist/2'), false, 'but said only once');
  assert.equal(healthSnapshot().layoutNoticeShown, true);
});

test('a page that fills in before the check is never claimed', () => {
  const page = rows(12);
  page.forEach((row) => recordRow(row, 'none', '/playlist/1'));
  page.forEach((row) => recordRow(row, 'fiber', '/playlist/1'));
  assert.equal(claimLayoutNotice('/playlist/1'), false);
});

test('each data source remembers its last outcome and when', () => {
  assert.deepEqual(sourceState('extendedMetadata'), {
    outcome: 'unknown',
    at: null,
    until: null,
    status: null,
  });

  recordSourceOk('extendedMetadata', NOW);
  assert.deepEqual(sourceState('extendedMetadata'), {
    outcome: 'ok',
    at: NOW,
    until: null,
    status: null,
  });
  assert.equal(sourceState('audioFeatures').outcome, 'unknown', 'the sources are separate');

  // Rate limited: until the caller's own back-off deadline when it has one.
  recordSourceError('extendedMetadata', httpError(429), NOW + 90_000, NOW);
  assert.deepEqual(sourceState('extendedMetadata'), {
    outcome: 'rate-limited',
    at: NOW,
    until: NOW + 90_000,
    status: 429,
  });
  // Without one, from retry-after, or a minute.
  recordSourceError('extendedMetadata', httpError(429, { retryAfterMs: 30_000 }), undefined, NOW);
  assert.equal(sourceState('extendedMetadata').until, NOW + 30_000);
  recordSourceError('extendedMetadata', httpError(429), 0, NOW);
  assert.equal(sourceState('extendedMetadata').until, NOW + 60_000);

  recordSourceError('extendedMetadata', httpError(503), 0, NOW + 5);
  assert.deepEqual(sourceState('extendedMetadata'), {
    outcome: 'failed',
    at: NOW + 5,
    until: null,
    status: 503,
  });
  recordSourceError('extendedMetadata', new TypeError('Failed to fetch'), 0, NOW + 6);
  assert.deepEqual(
    [sourceState('extendedMetadata').outcome, sourceState('extendedMetadata').status],
    ['failed', null],
  );

  // An endpoint the caller has given up on for the session.
  recordSourceError('audioFeatures', httpError(403), Number.POSITIVE_INFINITY, NOW);
  assert.deepEqual(sourceState('audioFeatures'), {
    outcome: 'off',
    at: NOW,
    until: null,
    status: 403,
  });

  // No token at all, and a token that expired mid-request.
  const noToken = Object.assign(new Error('missing token'), { code: 'NO_TOKEN' });
  recordSourceError('audioFeatures', noToken, 0, NOW);
  assert.equal(sourceState('audioFeatures').outcome, 'no-token');
  recordSourceError('audioFeatures', httpError(401), NOW + 60_000, NOW);
  assert.deepEqual(sourceState('audioFeatures'), {
    outcome: 'no-token',
    at: NOW,
    until: NOW + 60_000,
    status: 401,
  });

  recordSourceOk('audioFeatures', NOW + 10);
  assert.equal(sourceState('audioFeatures').outcome, 'ok', 'a success clears whatever came before');
});

test('a cancelled or skipped request changes nothing, and the error is handed back', () => {
  recordSourceOk('extendedMetadata', NOW);
  const aborted = Object.assign(new Error('Aborted'), { name: 'AbortError' });
  const skipped = Object.assign(new Error('skipped'), { status: 429, code: 'RATE_LIMITED' });
  assert.equal(recordSourceError('extendedMetadata', aborted, 0, NOW + 1), aborted);
  assert.equal(recordSourceError('extendedMetadata', skipped, 0, NOW + 1), skipped);
  assert.deepEqual(sourceState('extendedMetadata'), {
    outcome: 'ok',
    at: NOW,
    until: null,
    status: null,
  });

  const failure = httpError(500);
  assert.equal(recordSourceError('extendedMetadata', failure, 0, NOW + 2), failure);
});

test('rough spans read naturally after "about"', () => {
  assert.equal(roughSpan(0), '10 seconds');
  assert.equal(roughSpan(38_000), '40 seconds');
  assert.equal(roughSpan(59_000), '60 seconds');
  assert.equal(roughSpan(60_000), '1 minute');
  assert.equal(roughSpan(5 * 60_000), '5 minutes');
  assert.equal(roughSpan(3 * 60 * 60_000), '3 hours');
});

test('the rows sentence for each state', () => {
  const summary = (patch) => ({
    seen: 0,
    identified: 0,
    fiber: 0,
    attribute: 0,
    link: 0,
    unidentified: 0,
    ...patch,
  });

  assert.deepEqual(describeRows(summary({ seen: 34, identified: 34, fiber: 34 })), {
    level: 'ok',
    text: 'Track rows: working.',
  });
  assert.deepEqual(describeRows(summary({ seen: 34, unidentified: 34 })), {
    level: 'err',
    text: 'Diaton could not recognise any of the 34 tracks on this page. Spotify may have changed its layout: check for a Diaton update.',
  });
  assert.match(
    describeRows(summary({ seen: 1, unidentified: 1 })).text,
    /^Diaton could not recognise the track on this page\./,
  );
  assert.deepEqual(
    describeRows(summary({ seen: 34, identified: 30, fiber: 30, unidentified: 4 })),
    {
      level: 'warn',
      text: 'Diaton recognised 30 of the 34 tracks on this page. The other 4 stay blank.',
    },
  );
  assert.match(
    describeRows(summary({ seen: 2, identified: 1, fiber: 1, unidentified: 1 })).text,
    /The other 1 stays blank\.$/,
  );
  assert.deepEqual(describeRows(summary({ seen: 34, identified: 34, fiber: 4, link: 30 })), {
    level: 'warn',
    text: 'Track rows: working, but 30 of 34 needed a fallback. Spotify may be changing its layout: check for a Diaton update if rows go blank.',
  });
  assert.deepEqual(describeRows(summary({})), {
    level: 'info',
    text: "Track rows: none found on this page. If a tracklist is showing without Diaton's column, Spotify may have changed its layout: check for a Diaton update.",
  });
  assert.deepEqual(describeRows(summary({}), { columnOff: true }), {
    level: 'info',
    text: 'Track rows: not checked, because the Diaton column is switched off under Display.',
  });
});

test('the key data sentence for each state', () => {
  const state = (patch) => ({ outcome: 'unknown', at: null, until: null, status: null, ...patch });
  const say = (patch, now = NOW) => describeSource('extendedMetadata', state(patch), now);

  assert.deepEqual(say({}), { level: 'info', text: 'Key data: not asked for yet this session.' });
  assert.deepEqual(say({ outcome: 'ok', at: NOW }), { level: 'ok', text: 'Key data: working.' });
  assert.deepEqual(
    say({ outcome: 'rate-limited', at: NOW - 20_000, until: NOW + 38_000, status: 429 }),
    {
      level: 'warn',
      text: 'Spotify is limiting requests; Diaton will try again in about 40 seconds.',
    },
  );
  assert.deepEqual(
    say({ outcome: 'rate-limited', at: NOW - 90_000, until: NOW - 1, status: 429 }),
    {
      level: 'info',
      text: 'Spotify was limiting requests. Diaton asks again as rows come into view.',
    },
  );
  assert.deepEqual(say({ outcome: 'failed', at: NOW - 2 * 60_000, status: 503 }), {
    level: 'err',
    text: "Spotify's key data could not be reached (last tried 2 minutes ago). Rows fill in when it responds.",
  });
  assert.match(
    say({ outcome: 'failed', at: NOW - 5_000 }).text,
    /\(last tried less than a minute ago\)/,
  );
  assert.deepEqual(say({ outcome: 'no-token', at: NOW - 3_000 }), {
    level: 'warn',
    text: 'Diaton had no valid Spotify sign-in token for its last request (less than a minute ago). Spotify renews it by itself; rows fill in when it does.',
  });
  assert.deepEqual(say({ outcome: 'off', at: NOW }), {
    level: 'info',
    text: 'Key data: switched off for this session. Restart Spotify to try again.',
  });
});

test('the second source names itself, and says key and BPM do not hang on it', () => {
  const state = (patch) => ({ outcome: 'unknown', at: null, until: null, status: null, ...patch });
  const say = (patch) => describeSource('audioFeatures', state(patch), NOW);

  assert.equal(say({ outcome: 'ok', at: NOW }).text, 'Energy and the other descriptors: working.');
  assert.deepEqual(say({ outcome: 'off', at: NOW, status: 403 }), {
    level: 'info',
    text: 'Energy and the other descriptors: Spotify has switched this source off for the session. Key and BPM do not depend on it.',
  });
  assert.equal(
    say({ outcome: 'rate-limited', at: NOW, until: NOW + 5 * 60_000 }).text,
    'Energy and the other descriptors: Spotify is limiting requests; Diaton will try again in about 5 minutes.',
  );
  assert.equal(
    say({ outcome: 'failed', at: NOW - 61_000 }).text,
    "Spotify's audio-features data could not be reached (last tried 1 minute ago). Key and BPM do not depend on it.",
  );
});

test('the status block is three sentences: rows, key data, descriptors', () => {
  const page = rows(34);
  page.forEach((row) => recordRow(row, 'fiber', '/playlist/1'));
  recordSourceOk('extendedMetadata', NOW);
  recordSourceError('audioFeatures', httpError(404), Number.POSITIVE_INFINITY, NOW);

  const lines = healthLines(healthSnapshot({ rows: page }), NOW);
  assert.deepEqual(
    lines.map((line) => line.level),
    ['ok', 'ok', 'info'],
  );
  assert.deepEqual(
    lines.map((line) => line.text.split(':')[0]),
    ['Track rows', 'Key data', 'Energy and the other descriptors'],
  );

  // It is about the rows on the page now, not every row ever seen.
  assert.match(healthLines(healthSnapshot({ rows: [] }), NOW)[0].text, /none found on this page/);
});

test('diagnostics hold versions, counts and outcomes, and nothing private', () => {
  const page = rows(34);
  page.slice(0, 30).forEach((row) => recordRow(row, 'fiber', '/playlist/37i9dQZF1DXcBWIGoYBM5M'));
  page.slice(30, 32).forEach((row) => recordRow(row, 'link', '/playlist/37i9dQZF1DXcBWIGoYBM5M'));
  page.slice(32).forEach((row) => recordRow(row, 'none', '/playlist/37i9dQZF1DXcBWIGoYBM5M'));

  // Everything a careless summary might pick up: the request URL with track ids, and the token.
  const leaky = Object.assign(
    new Error(
      'GET https://spclient.wg.spotify.com/audio-attributes/v1/audio-features?ids=4cOdK2wGLETKBW3PvgPWqT failed with 429 (Bearer BQD-secret-token)',
    ),
    { status: 429, retryAfterMs: 40_000, token: 'BQD-secret-token' },
  );
  recordSourceError('extendedMetadata', leaky, NOW + 40_000, NOW);
  recordSourceError('audioFeatures', httpError(403), Number.POSITIVE_INFINITY, NOW - 12 * 60_000);

  const text = diagnosticsText({
    version: '1.0.3',
    spotifyVersion: '1.2.50.335.g5a51a5ef',
    helper: { version: '1.0.2', kind: 'helper' },
    snapshot: healthSnapshot({ rows: page }),
    now: NOW,
  });

  assert.equal(
    text,
    [
      'Diaton 1.0.3',
      'Spotify client: 1.2.50.335.g5a51a5ef',
      'Download helper: 1.0.2',
      'Track rows: 34 seen, 32 recognised (fiber 30, attribute 0, link 2), 2 not recognised',
      'Key data (extended-metadata): rate-limited, HTTP 429, less than a minute ago, retry in about 40 seconds',
      'Audio features: switched off for the session, HTTP 403, 12 minutes ago',
      'Layout notice shown this session: no',
    ].join('\n'),
  );

  for (const secret of [
    'BQD',
    'Bearer',
    'http',
    'spclient',
    '4cOdK2wGLETKBW3PvgPWqT',
    '37i9dQZF1DXcBWIGoYBM5M',
    '/playlist',
  ]) {
    assert.equal(text.includes(secret), false, `${secret} must not be in the diagnostics`);
  }
});

test('diagnostics cope with what is not known, and never pass on text that is not a version', () => {
  const bare = diagnosticsText({
    version: '1.0.3',
    snapshot: healthSnapshot({ rows: [] }),
    now: NOW,
  });
  assert.match(bare, /^Spotify client: unknown$/m);
  assert.doesNotMatch(bare, /helper|bridge/i, 'no helper line until one has answered');
  assert.match(bare, /^Key data \(extended-metadata\): not asked yet$/m);

  const odd = diagnosticsText({
    version: '1.0.3',
    spotifyVersion: 'https://user:pass@example.com/x',
    helper: { version: 'Bearer abc def', kind: 'bridge' },
    snapshot: healthSnapshot({ rows: [], columnOff: true }),
    now: NOW,
  });
  assert.match(odd, /^Spotify client: unknown$/m);
  assert.match(odd, /^Remote bridge: version not readable$/m);
  assert.match(odd, /^Track rows: column switched off$/m);
  assert.doesNotMatch(odd, /pass|Bearer|example\.com/);
});

test('the extended-metadata transport reports each request to health', async (t) => {
  const savedFetch = globalThis.fetch;
  const savedSpicetify = globalThis.Spicetify;
  const client = await import('../src/spotify/client.ts');
  t.after(() => {
    globalThis.fetch = savedFetch;
    globalThis.Spicetify = savedSpicetify;
    client.resetExtendedMetadataBackoff();
  });
  client.resetExtendedMetadataBackoff();
  const signedIn = {
    Platform: { AuthorizationAPI: { getState: () => ({ token: { accessToken: 'tok' } }) } },
  };
  const uris = ['spotify:track:4cOdK2wGLETKBW3PvgPWqT'];

  // No token: nothing is sent, and health says why.
  globalThis.Spicetify = { Platform: {} };
  globalThis.fetch = async () => assert.fail('nothing should be sent without a token');
  await assert.rejects(client.getExtendedMetadata(uris, 222), { code: 'NO_TOKEN' });
  assert.equal(sourceState('extendedMetadata').outcome, 'no-token');

  globalThis.Spicetify = signedIn;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    arrayBuffer: async () => new ArrayBuffer(0),
  });
  await client.getExtendedMetadata(uris, 222);
  assert.equal(sourceState('extendedMetadata').outcome, 'ok');

  globalThis.fetch = async () => {
    throw new TypeError('Failed to fetch');
  };
  await assert.rejects(client.getExtendedMetadata(uris, 222), TypeError);
  assert.equal(sourceState('extendedMetadata').outcome, 'failed');

  // A navigation cancelling the request is not a failure of the source.
  globalThis.fetch = async () => {
    throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
  };
  recordSourceOk('extendedMetadata');
  await assert.rejects(client.getExtendedMetadata(uris, 222), { name: 'AbortError' });
  assert.equal(sourceState('extendedMetadata').outcome, 'ok');

  const before = Date.now();
  globalThis.fetch = async () => ({ ok: false, status: 429, headers: { get: () => '120' } });
  await assert.rejects(client.getExtendedMetadata(uris, 222), { status: 429 });
  const limited = sourceState('extendedMetadata');
  assert.equal(limited.outcome, 'rate-limited');
  assert.ok(limited.until >= before + 120_000 && limited.until <= Date.now() + 120_000);

  // While limited, requests are skipped without being sent; the recorded limit stands.
  await assert.rejects(client.getExtendedMetadata(uris, 222), { code: 'RATE_LIMITED' });
  assert.deepEqual(sourceState('extendedMetadata'), limited);
});
