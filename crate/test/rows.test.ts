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
