import test from 'node:test';
import assert from 'node:assert/strict';

const { CONFIG } = await import('../src/config.ts');
const { compactKeyLabel } = await import('../src/ui/chip.ts');
const { setFileName } = await import('../src/setbuilder/setlist.ts');
const { tempoFactorTag } = await import('../src/music/theory.ts');

test('compact key labels follow the same Key and Camelot settings as the track rows', (t) => {
  const saved = { key: CONFIG.key, camelot: CONFIG.camelot };
  t.after(() => Object.assign(CONFIG, saved));

  Object.assign(CONFIG, { key: true, camelot: true });
  assert.equal(compactKeyLabel('11A'), '11A');

  Object.assign(CONFIG, { key: true, camelot: false });
  assert.equal(compactKeyLabel('11A'), 'F♯m', 'Key only: the written key, never a code');
  assert.equal(compactKeyLabel('5B'), 'E♭');

  Object.assign(CONFIG, { key: false, camelot: true });
  assert.equal(compactKeyLabel('11A'), '11A');

  Object.assign(CONFIG, { key: false, camelot: false });
  assert.equal(compactKeyLabel('11A'), '11A', 'tools about keys still name one');

  assert.equal(compactKeyLabel('nonsense'), '?');
});

test('exported sets are named after the set, not "crate-set"', () => {
  assert.equal(setFileName('Diaton Set (Smooth)', 'm3u8'), 'diaton-set-smooth.m3u8');
  assert.equal(setFileName('Diaton Set (Warm-up → Peak)', 'xml'), 'diaton-set-warm-up-peak.xml');
  assert.equal(setFileName('Diaton Set (Café del Mar)', 'csv'), 'diaton-set-cafe-del-mar.csv');
  assert.equal(setFileName('', 'csv'), 'diaton-set.csv');
});

test('half and double time have one name everywhere', () => {
  assert.equal(tempoFactorTag(2), ' (double-time)');
  assert.equal(tempoFactorTag(0.5), ' (half-time)');
  assert.equal(tempoFactorTag(1), '');
});

test('an export says how many tracks it could link to files, and what the rest are', async () => {
  const { exportLinkNote } = await import('../src/setbuilder/setlist.ts');
  assert.equal(exportLinkNote('xml', 0, 0), '');
  assert.equal(
    exportLinkNote('xml', 3, 3),
    'Exported 3 tracks, all linked to your downloaded files.',
  );
  assert.equal(
    exportLinkNote('xml', 2, 5),
    'Linked 2 of 5 tracks to your downloaded files; the rest carry name, key and BPM only.',
  );
  assert.equal(
    exportLinkNote('xml', 0, 5),
    'None of these 5 tracks are downloaded. Rekordbox can only load files on this computer, so they carry name, key and BPM only.',
  );
  assert.match(
    exportLinkNote('m3u8', 0, 5),
    /they are Spotify links, which most players cannot open/,
  );
});

test('downloaded files are looked up from the local helper only, and a dead helper links nothing', async (t) => {
  const { downloadedFilesByTrack } = await import('../src/spotify/bridge.ts');
  const saved = { endpoint: CONFIG.endpoint, token: CONFIG.token };
  const prevFetch = globalThis.fetch;
  t.after(() => {
    Object.assign(CONFIG, saved);
    globalThis.fetch = prevFetch;
  });

  Object.assign(CONFIG, { endpoint: '', token: '' });
  let asked = '';
  globalThis.fetch = async (url) => {
    asked = String(url);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        jobs: [
          // Newest first: the AIFF is the latest download of track aaa.
          {
            status: 'downloaded',
            saved_locally: true,
            file: '/m/a.aiff',
            url: 'https://open.spotify.com/track/aaa',
          },
          {
            status: 'exists',
            saved_locally: true,
            file: '/m/a.flac',
            url: 'https://open.spotify.com/track/aaa',
          },
          { status: 'error', saved_locally: false, url: 'https://open.spotify.com/track/bbb' },
          {
            status: 'running',
            saved_locally: true,
            file: '/m/c.flac',
            url: 'https://open.spotify.com/track/ccc',
          },
        ],
      }),
    };
  };
  const files = await downloadedFilesByTrack();
  assert.match(asked, /^http:\/\/127\.0\.0\.1:8787\/jobs\?limit=1000$/);
  assert.deepEqual([...files], [['aaa', '/m/a.aiff']]);

  globalThis.fetch = async () => {
    throw new TypeError('Failed to fetch');
  };
  assert.equal((await downloadedFilesByTrack()).size, 0);

  // A remote bridge's paths are on another machine: never asked, never used.
  Object.assign(CONFIG, { endpoint: 'https://bridge.example', token: 'tok' });
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    throw new Error('should not be called');
  };
  assert.equal((await downloadedFilesByTrack()).size, 0);
  assert.equal(called, false);
});
