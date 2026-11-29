import test from 'node:test';
import assert from 'node:assert/strict';

const { CONFIG, isBridgeConfigured } = await import('../src/config.ts');
const { createJob, helperEndpoint, helperStatus, isLocalHelper, LOCAL_HELPER_URL } =
  await import('../src/spotify/bridge.ts');
const { downloadTracks, ensureHelperReady, forgetHelperReady } =
  await import('../src/download/menu.ts');

function withConfig(t, patch) {
  const saved = { ...CONFIG };
  const savedFetch = globalThis.fetch;
  const savedSpicetify = globalThis.Spicetify;
  Object.assign(CONFIG, patch);
  t.after(() => {
    Object.assign(CONFIG, saved);
    globalThis.fetch = savedFetch;
    globalThis.Spicetify = savedSpicetify;
    forgetHelperReady();
  });
}

const health = (extra = {}) => ({
  ok: true,
  status: 200,
  json: async () => ({
    ok: true,
    version: '1.0.0',
    mode: 'local',
    tiddl_available: true,
    tidal_signed_in: true,
    ffmpeg_available: false,
    download_root: '/Users/me/Music/Diaton',
    ...extra,
  }),
});

test('with no URL set, downloads go to the local helper and need no token', async (t) => {
  withConfig(t, { endpoint: '', token: '' });
  assert.equal(helperEndpoint(), LOCAL_HELPER_URL);
  assert.equal(isLocalHelper(), true);
  assert.equal(isBridgeConfigured(), true);
  assert.equal(isLocalHelper('https://nas.tailnet.ts.net:8446'), false);

  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, headers: init.headers });
    return { ok: true, status: 202, json: async () => ({ id: 'j1', status: 'queued' }) };
  };
  await createJob('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT');
  assert.equal(sent[0].url, 'http://127.0.0.1:8787/jobs');
  assert.equal('Authorization' in sent[0].headers, false);
});

test('a remote bridge still needs its token', (t) => {
  withConfig(t, { endpoint: 'https://nas.tailnet.ts.net:8446', token: '' });
  assert.equal(isBridgeConfigured(), false);
  CONFIG.token = 'secret';
  assert.equal(isBridgeConfigured(), true);
});

test('the checklist names what is missing, in order', async (t) => {
  withConfig(t, { endpoint: '', token: '' });

  const down = await helperStatus({
    check: async () => ({ ok: false, error: 'Could not reach the bridge', payload: null }),
  });
  assert.equal(down.ready, false);
  assert.deepEqual(
    down.steps.map((s) => [s.id, s.ok]),
    [['helper', false]],
  );

  const signedOut = await helperStatus({
    check: async () => ({ ok: true, payload: await health({ tidal_signed_in: false }).json() }),
  });
  assert.deepEqual(
    signedOut.steps.map((s) => [s.id, s.ok]),
    [
      ['helper', true],
      ['tiddl', true],
      ['tidal', false],
    ],
  );

  const aiffNoFfmpeg = await helperStatus({
    format: 'aiff',
    check: async () => ({ ok: true, payload: await health().json() }),
  });
  assert.equal(aiffNoFfmpeg.ready, false);
  assert.equal(aiffNoFfmpeg.steps.at(-1).id, 'ffmpeg');

  const ready = await helperStatus({
    format: 'flac',
    check: async () => ({ ok: true, payload: await health().json() }),
  });
  assert.equal(ready.ready, true, 'FLAC needs no ffmpeg');
  assert.equal(ready.folder, '/Users/me/Music/Diaton');
  assert.equal(ready.savesLocally, true);
});

test('a Download with the helper missing opens the setup checklist instead of failing', async (t) => {
  withConfig(t, {});
  const opened = [];
  const notes = [];
  const ok = await ensureHelperReady({
    statusFn: async () => ({
      local: true,
      ready: false,
      reachable: false,
      steps: [{ id: 'helper', ok: false, label: 'Download helper running' }],
    }),
    openSettingsFn: (opts) => opened.push(opts),
    notifyFn: (msg) => notes.push(msg),
  });
  assert.equal(ok, false);
  assert.deepEqual(opened, [{ section: 'downloads' }]);
  assert.match(notes[0], /helper/i);

  // A pass is remembered, so a batch does not check before every track.
  let checks = 0;
  const statusFn = async () => {
    checks += 1;
    return { ready: true, reachable: true, steps: [] };
  };
  assert.equal(await ensureHelperReady({ statusFn, now: () => 1_000_000 }), true);
  assert.equal(await ensureHelperReady({ statusFn, now: () => 1_030_000 }), true);
  assert.equal(checks, 1);
});

test('files the local helper saved are reported, never fetched or saved again', async (t) => {
  const notes = [];
  withConfig(t, { endpoint: '', token: '', saveToDevice: true, downloadFormat: 'flac' });
  globalThis.Spicetify = { showNotification: (msg) => notes.push(msg) };

  const urls = [];
  globalThis.fetch = async (url, init) => {
    urls.push(`${init?.method || 'GET'} ${url}`);
    if (init?.method === 'POST') {
      return { ok: true, status: 202, json: async () => ({ id: 'abc123', status: 'queued' }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: 'abc123',
        status: 'downloaded',
        format: 'flac',
        file: '/Users/me/Music/Diaton/Artist - Track [1].flac',
        saved_locally: true,
        audio: { codec: 'FLAC', bit_depth: 16, sample_rate_hz: 44100 },
      }),
    };
  };

  let folderAsked = false;
  const result = await downloadTracks(['spotify:track:4cOdK2wGLETKBW3PvgPWqT'], {
    ensureReadyFn: async () => true,
    loadFolderFn: async () => {
      folderAsked = true;
      return null;
    },
  });

  assert.equal(result.saved, 1);
  assert.equal(folderAsked, false, 'the helper saves files itself; no browser folder needed');
  assert.ok(
    urls.every((u) => !u.includes('/files/')),
    'nothing is pulled back from the helper',
  );
  assert.match(notes.at(-1), /Saved Artist - Track \[1\]\.flac \(FLAC 16-bit\/44\.1 kHz\)/);
});
