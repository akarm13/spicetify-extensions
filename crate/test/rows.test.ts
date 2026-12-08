import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.Spicetify = {
  LocalStorage: {
    get: () => null,
    set: () => {},
    remove: () => {},
  },
};

const config = await import('../src/config.ts');
const { getKeyInNotation, getRowTrackUri, getTracklistTrackUri } =
  await import('../src/tracklist/rows.ts');
const { LAYOUT_NOTICE, LAYOUT_NOTICE_MIN_ROWS, resetHealth, rowSummary } =
  await import('../src/data/health.ts');

config.loadConfig();

test('getTracklistTrackUri safely skips null, false, undefined, and primitive JSX children', () => {
  const row = {
    __reactFiber$test: {
      memoizedProps: {
        children: [
          null,
          false,
          undefined,
          'text-node',
          42,
          {
            props: {
              children: [false, null, { props: { uri: 'spotify:track:4cOdK2wGLETKBW3PvgPWqT' } }],
            },
          },
        ],
      },
    },
  };

  assert.equal(getTracklistTrackUri(row), 'spotify:track:4cOdK2wGLETKBW3PvgPWqT');
});

test('getTracklistTrackUri handles cyclic props without throwing or looping infinitely', () => {
  const cyclic = { children: [] };
  cyclic.children.push(null, cyclic);
  const row = {
    __reactFiber$cycle: {
      memoizedProps: cyclic,
    },
  };

  assert.equal(getTracklistTrackUri(row), null);
});

test('getRowTrackUri falls back to data attributes and track links when fiber lacks URI', () => {
  const attrRow = {
    getAttribute: (name) => (name === 'data-uri' ? 'spotify:track:1111111111111111111111' : null),
    querySelectorAll: () => [],
  };
  assert.equal(getRowTrackUri(attrRow), 'spotify:track:1111111111111111111111');

  const linkRow = {
    getAttribute: () => null,
    querySelectorAll: () => [
      { getAttribute: () => '/artist/abc' },
      { getAttribute: () => '/track/2222222222222222222222?si=xyz' },
    ],
  };
  assert.equal(getRowTrackUri(linkRow), 'spotify:track:2222222222222222222222');

  assert.equal(getRowTrackUri(null), null);
});

test('getKeyInNotation delegates to formatKeyLabel and keeps non-breaking space', () => {
  config.CONFIG.key = true;
  config.CONFIG.camelot = true;
  assert.equal(getKeyInNotation(4, 1), 'E\u00a0(12B)');

  config.CONFIG.key = false;
  assert.equal(getKeyInNotation(4, 1), '12B');

  config.CONFIG.key = true;
  config.CONFIG.camelot = false;
  assert.equal(getKeyInNotation(1, 0), 'C♯m');

  config.CONFIG.camelot = true;
  assert.equal(getKeyInNotation(-1, -1), 'XX');
});

// Rows as the health check sees them: a track row carries Spotify's own mark, whatever is in it.
const trackRow = (extra = {}) => ({
  matches: (selector) => selector.includes('tracklist-row'),
  closest: () => null,
  getAttribute: () => null,
  querySelectorAll: () => [],
  querySelector: () => null,
  ...extra,
});
const fiberRow = (uri) => trackRow({ __reactFiber$t: { memoizedProps: { uri } } });
const linkRow = (id) =>
  trackRow({ querySelectorAll: () => [{ getAttribute: () => `/track/${id}` }] });

function onPage(t, pathname) {
  const notes = [];
  const saved = globalThis.Spicetify;
  globalThis.Spicetify = {
    ...saved,
    Platform: { History: { location: { pathname } } },
    showNotification: (message, isError) => notes.push({ message, isError }),
  };
  t.after(() => {
    globalThis.Spicetify = saved;
  });
  return notes;
}

test('each row reports how its track was found', (t) => {
  resetHealth();
  onPage(t, '/playlist/a');

  const byFiber = fiberRow('spotify:track:4cOdK2wGLETKBW3PvgPWqT');
  const byAttribute = trackRow({
    getAttribute: (name) => (name === 'data-uri' ? 'spotify:track:1111111111111111111111' : null),
  });
  const byLink = linkRow('2222222222222222222222');
  const unreadable = trackRow();

  assert.equal(getRowTrackUri(byFiber), 'spotify:track:4cOdK2wGLETKBW3PvgPWqT');
  assert.equal(getRowTrackUri(byAttribute), 'spotify:track:1111111111111111111111');
  assert.equal(getRowTrackUri(byLink), 'spotify:track:2222222222222222222222');
  assert.equal(getRowTrackUri(unreadable), null);
  // The column asks about every row on every change; asking again must not count it again.
  assert.equal(getRowTrackUri(unreadable), null);

  assert.deepEqual(rowSummary(), {
    seen: 4,
    identified: 3,
    fiber: 1,
    attribute: 1,
    link: 1,
    unidentified: 1,
  });
});

test('episodes, local files and rows of other grids are not unrecognised tracks', (t) => {
  resetHealth();
  onPage(t, '/playlist/b');

  const episode = fiberRow('spotify:episode:5Xt5DXGzch68nYYamXrNxZ');
  const localFile = fiberRow('spotify:local:Artist:Album:Title:213');
  const episodeByAttribute = trackRow({
    getAttribute: (name) => (name === 'data-uri' ? 'spotify:episode:5Xt5DXGzch68nYYamXrNxZ' : null),
  });
  const episodeByLink = trackRow({ querySelector: () => ({}) });
  // A row of some grid that is not a tracklist: nothing marks it as a track.
  const card = { getAttribute: () => null, querySelectorAll: () => [], matches: () => false };

  for (const row of [episode, localFile, episodeByAttribute, episodeByLink, card]) {
    assert.equal(getRowTrackUri(row), null);
  }
  assert.equal(rowSummary().seen, 0);

  // A row inside a known tracklist counts even without the row's own mark.
  const inList = trackRow({ matches: () => false, closest: () => ({}) });
  assert.equal(getRowTrackUri(inList), null);
  assert.equal(rowSummary().unidentified, 1);
});

test('a row that breaks the bookkeeping still gives its track', (t) => {
  resetHealth();
  onPage(t, '/playlist/c');
  const hostile = trackRow({
    matches: () => {
      throw new Error('not a real element');
    },
  });
  assert.equal(getRowTrackUri(hostile), null);
});

test('a page of unrecognised tracks is announced once per session, from ten rows up', (t) => {
  resetHealth();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let notes = onPage(t, '/playlist/short');

  // Nine unreadable rows: too few to say anything.
  for (let i = 0; i < LAYOUT_NOTICE_MIN_ROWS - 1; i += 1) getRowTrackUri(trackRow());
  t.mock.timers.tick(5000);
  assert.deepEqual(notes, []);

  // A full page where one row is read: detection works, so nothing is said.
  notes = onPage(t, '/playlist/mixed');
  for (let i = 0; i < 30; i += 1) getRowTrackUri(trackRow());
  getRowTrackUri(fiberRow('spotify:track:4cOdK2wGLETKBW3PvgPWqT'));
  t.mock.timers.tick(5000);
  assert.deepEqual(notes, []);

  // A page of episodes is not a layout change.
  notes = onPage(t, '/show/x');
  for (let i = 0; i < 30; i += 1) getRowTrackUri(fiberRow(`spotify:episode:${i}`));
  t.mock.timers.tick(5000);
  assert.deepEqual(notes, []);

  // Ten rows, none readable: one notification, after the pass has had time to finish.
  notes = onPage(t, '/playlist/broken');
  for (let i = 0; i < LAYOUT_NOTICE_MIN_ROWS; i += 1) getRowTrackUri(trackRow());
  assert.deepEqual(notes, [], 'not before the rest of the page has been looked at');
  t.mock.timers.tick(5000);
  assert.deepEqual(notes, [{ message: LAYOUT_NOTICE, isError: true }]);
  assert.match(LAYOUT_NOTICE, /Spotify may have changed its layout: check for a Diaton update/);

  // The next broken page says nothing more this session.
  const later = onPage(t, '/playlist/also-broken');
  for (let i = 0; i < 40; i += 1) getRowTrackUri(trackRow());
  t.mock.timers.tick(5000);
  assert.deepEqual(later, []);
  assert.equal(notes.length, 1);
});

test('leaving the page before the check cancels the notice', (t) => {
  resetHealth();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const notes = onPage(t, '/playlist/leaving');
  for (let i = 0; i < 12; i += 1) getRowTrackUri(trackRow());

  globalThis.Spicetify.Platform.History.location.pathname = '/album/next';
  getRowTrackUri(fiberRow('spotify:track:4cOdK2wGLETKBW3PvgPWqT'));
  t.mock.timers.tick(5000);
  assert.deepEqual(notes, []);
});
