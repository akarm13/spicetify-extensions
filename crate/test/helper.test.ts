import test from 'node:test';
import assert from 'node:assert/strict';

const { CONFIG, DOWNLOAD_FORMATS, isBridgeConfigured } = await import('../src/config.ts');
const { VERSION } = await import('../src/version.ts');
const {
  BRIDGE_UPDATE_GUIDE_URL,
  compareVersions,
  createJob,
  HELPER_INSTALL_COMMAND,
  HELPER_RESTART_COMMAND,
  HELPER_UPDATE_COMMAND,
  helperEndpoint,
  helperStatus,
  helperVersionMessage,
  helperVersionState,
  isLocalHelper,
  knownHelper,
  LOCAL_HELPER_URL,
  MIN_HELPER_VERSION,
  parseVersion,
} = await import('../src/spotify/bridge.ts');
const {
  downloadTracks,
  ensureHelperReady,
  forgetHelperReady,
  forgetHelperVersionNotice,
  registerDownloadMenu,
} = await import('../src/download/menu.ts');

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
    forgetHelperVersionNotice();
  });
}

const health = (extra = {}) => ({
  ok: true,
  status: 200,
  json: async () => ({
    ok: true,
    version: MIN_HELPER_VERSION,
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

  for (const transcoded of ['wav', 'mp3']) {
    const missing = await helperStatus({
      format: transcoded,
      check: async () => ({ ok: true, payload: await health().json() }),
    });
    assert.equal(missing.ready, false, `${transcoded} needs ffmpeg`);
    assert.equal(missing.steps.at(-1).id, 'ffmpeg');
  }

  for (const native of ['flac', 'flac16', 'm4a']) {
    const okNative = await helperStatus({
      format: native,
      check: async () => ({ ok: true, payload: await health().json() }),
    });
    assert.equal(okNative.ready, true, `${native} needs no ffmpeg`);
  }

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

test('versions compare by number, and junk is not a version', () => {
  assert.deepEqual(parseVersion('1.0.3'), [1, 0, 3]);
  assert.deepEqual(parseVersion(' v1.2 '), [1, 2, 0]);
  assert.deepEqual(parseVersion('2'), [2, 0, 0]);
  assert.deepEqual(parseVersion('1.0.3-rc1'), [1, 0, 3]);
  assert.deepEqual(parseVersion('1.0.3+local.5'), [1, 0, 3]);
  for (const junk of [
    '',
    'unknown',
    'one.two',
    '1..3',
    '-1.0',
    '1.0.3 beta',
    null,
    undefined,
    {},
  ]) {
    assert.equal(parseVersion(junk), null, `${JSON.stringify(junk)} is not a version`);
  }

  assert.ok(compareVersions('1.0.2', '1.0.3') < 0);
  assert.ok(compareVersions('1.0.10', '1.0.9') > 0, 'by number, not by text');
  assert.ok(compareVersions('1.10.0', '1.9.9') > 0);
  assert.ok(compareVersions('2.0.0', '1.99.99') > 0);
  assert.equal(compareVersions('v1.0.3', '1.0.3'), 0);
  assert.equal(compareVersions('1.0', '1.0.0'), 0);
  assert.equal(compareVersions('nonsense', '1.0.3'), null);
  assert.equal(compareVersions('1.0.3', undefined), null);
});

test('a helper is current, out of date or unreadable; a newer one is simply current', () => {
  assert.equal(helperVersionState('1.0.3', '1.0.3').state, 'current');
  assert.equal(helperVersionState('1.1.0', '1.0.3').state, 'current');
  assert.equal(helperVersionState('9.0.0', '1.0.3').ok, true);

  const old = helperVersionState('1.0.2', '1.0.3');
  assert.deepEqual(
    [old.state, old.ok, old.installed, old.needed],
    ['outdated', false, '1.0.2', '1.0.3'],
  );

  for (const unreadable of [undefined, null, '', 'unknown', 'dev build', 103]) {
    const check = helperVersionState(unreadable, '1.0.3');
    assert.equal(check.state, 'unknown', `${JSON.stringify(unreadable)} cannot be read`);
    assert.equal(check.ok, false, 'an unreadable version counts as out of date');
    assert.equal(check.installed, null);
  }

  // The helper the shown commands install must itself pass the check.
  assert.ok(compareVersions(MIN_HELPER_VERSION, VERSION) <= 0);
  assert.equal(helperVersionState(VERSION).ok, true);
});

test('the out-of-date wording says what is installed, what is needed, and that downloads still work', () => {
  assert.equal(helperVersionMessage(helperVersionState('1.0.3', '1.0.3')), '');
  assert.equal(
    helperVersionMessage(helperVersionState('2.0.0', '1.0.3')),
    '',
    'newer says nothing',
  );

  assert.equal(
    helperVersionMessage(helperVersionState('1.0.2', '1.0.3')),
    'The helper is version 1.0.2; this version of Diaton needs 1.0.3 or newer. Downloads still work, but fixes in this version of Diaton need the newer helper.',
  );
  assert.equal(
    helperVersionMessage(helperVersionState('garbled!', '1.0.3')),
    "The helper's version could not be read, so Diaton is treating it as older than the 1.0.3 it needs. Downloads still work, but fixes in this version of Diaton need the newer helper.",
  );
  assert.match(
    helperVersionMessage(helperVersionState('1.0.2', '1.0.3'), { local: false }),
    /^The bridge is version 1\.0\.2; .* need the newer bridge\.$/,
  );

  assert.equal(
    helperVersionMessage(helperVersionState('1.0.2', '1.0.3'), { short: true }),
    'The download helper is out of date (1.0.2; Diaton needs 1.0.3). Downloads still work. To update it: Diaton settings → Downloads.',
  );
  assert.equal(
    helperVersionMessage(helperVersionState(undefined, '1.0.3'), { short: true, local: false }),
    'The download bridge is out of date (its version could not be read; Diaton needs 1.0.3). Downloads still work. To update it, see "Updating" in docs/BRIDGE.md.',
  );
});

test('the install and update commands fetch the helper released with this Diaton', () => {
  const source = `"git+https://github.com/akarm13/diaton@v${VERSION}#subdirectory=crate/bridge"`;
  assert.equal(HELPER_INSTALL_COMMAND, `uv tool install --python 3.13 ${source}`);
  assert.equal(HELPER_UPDATE_COMMAND, `uv tool install --reinstall --python 3.13 ${source}`);
});

test('the guides show the same commands as settings, for this release', async () => {
  // These hold a version, so a release that bumps VERSION has to bump them too. That is the point:
  // a guide that installs last release's helper would leave the reader out of date on day one.
  const { readFile } = await import('node:fs/promises');
  const guide = (name) => readFile(new URL(`../docs/${name}`, import.meta.url), 'utf8');

  const helperGuide = await guide('HELPER.md');
  assert.ok(helperGuide.includes(HELPER_INSTALL_COMMAND), 'HELPER.md: install command');
  assert.ok(helperGuide.includes(HELPER_UPDATE_COMMAND), 'HELPER.md: update command');
  assert.ok(helperGuide.includes(HELPER_RESTART_COMMAND), 'HELPER.md: restart command');

  const bridgeGuide = await guide('BRIDGE.md');
  assert.match(bridgeGuide, /^## Updating$/m, 'the link in settings points at this heading');
  assert.ok(bridgeGuide.includes(`git checkout v${VERSION}`), 'BRIDGE.md: release tag');
  assert.match(BRIDGE_UPDATE_GUIDE_URL, /BRIDGE\.md#updating$/);
});

test('the checklist says when the helper is out of date, without holding downloads up', async (t) => {
  withConfig(t, { endpoint: '', token: '' });
  const withVersion = (version) =>
    helperStatus({
      format: 'flac',
      check: async () => ({ ok: true, payload: await health({ version }).json() }),
    });

  const old = await withVersion('1.0.0');
  assert.deepEqual(
    old.steps.map((s) => [s.id, s.ok]),
    [
      ['helper', true],
      ['version', false],
      ['tiddl', true],
      ['tidal', true],
    ],
  );
  const step = old.steps[1];
  assert.equal(step.advisory, true);
  assert.equal(step.label, 'Helper up to date');
  assert.match(step.detail, /^The helper is version 1\.0\.0; this version of Diaton needs /);
  assert.equal(old.ready, true, 'an old helper still downloads');
  assert.equal(old.outdated, true);
  assert.deepEqual(knownHelper(), { version: '1.0.0', kind: 'helper' });

  // Helpers from before the handshake, or anything answering with a version that is not one.
  const { version: _dropped, ...noVersion } = await health().json();
  const silent = await helperStatus({ check: async () => ({ ok: true, payload: noVersion }) });
  assert.equal(silent.version.state, 'unknown');
  assert.match(silent.steps[1].detail, /version could not be read/);
  assert.equal(silent.ready, true);

  // Current and newer: no step at all.
  for (const version of [MIN_HELPER_VERSION, '99.0.0']) {
    const fine = await withVersion(version);
    assert.equal(fine.outdated, false);
    assert.equal(
      fine.steps.some((s) => s.id === 'version'),
      false,
      `${version} says nothing`,
    );
  }

  // Not reachable: there is no version to judge, so only the first step shows.
  const down = await helperStatus({
    check: async () => ({ ok: false, error: 'Could not reach the helper', payload: null }),
  });
  assert.equal(down.version, null);
  assert.equal(down.outdated, false);
  assert.deepEqual(
    down.steps.map((s) => s.id),
    ['helper'],
  );

  // An out-of-date helper with a real step missing is not ready, and the real step is the reason.
  const signedOut = await helperStatus({
    check: async () => ({
      ok: true,
      payload: await health({ version: '1.0.0', tidal_signed_in: false }).json(),
    }),
  });
  assert.equal(signedOut.ready, false);
});

test('a remote bridge gets the same check, in its own words', async (t) => {
  withConfig(t, { endpoint: 'https://nas.tailnet.ts.net:8446', token: 'secret' });
  const old = await helperStatus({
    check: async () => ({
      ok: true,
      payload: await health({ version: '1.0.1', mode: 'remote' }).json(),
    }),
  });
  const step = old.steps.find((s) => s.id === 'version');
  assert.equal(step.label, 'Bridge up to date');
  assert.match(step.detail, /^The bridge is version 1\.0\.1;/);
  assert.equal(old.ready, true);
  assert.deepEqual(knownHelper(), { version: '1.0.1', kind: 'bridge' });
});

test('a download against an out-of-date helper goes ahead, and says so once per session', async (t) => {
  withConfig(t, { endpoint: '', token: '' });
  const notes = [];
  const opened = [];
  let clock = 1_000_000;
  const outdated = async () => ({
    local: true,
    ready: true,
    reachable: true,
    outdated: true,
    version: helperVersionState('1.0.1', '1.0.3'),
    steps: [],
  });
  const run = (statusFn) =>
    ensureHelperReady({
      statusFn,
      openSettingsFn: (opts) => opened.push(opts),
      notifyFn: (msg) => notes.push(msg),
      now: () => clock,
    });

  assert.equal(await run(outdated), true, 'the download is not blocked');
  assert.equal(notes.length, 1);
  assert.match(notes[0], /out of date \(1\.0\.1; Diaton needs 1\.0\.3\)/);
  assert.match(notes[0], /Diaton settings → Downloads/);
  assert.deepEqual(opened, [], 'settings are not thrown open over a download that works');

  // Later downloads re-check the helper once the pass has expired, and stay quiet.
  clock += 5 * 60_000;
  assert.equal(await run(outdated), true);
  clock += 5 * 60_000;
  assert.equal(await run(outdated), true);
  assert.equal(notes.length, 1, 'once per session');

  // A current helper never says anything.
  forgetHelperReady();
  forgetHelperVersionNotice();
  const current = async () => ({
    ...(await outdated()),
    outdated: false,
    version: helperVersionState('1.0.3', '1.0.3'),
  });
  assert.equal(await run(current), true);
  assert.equal(notes.length, 1);
});

test('with the helper out of date and a step missing, the missing step is what is named', async (t) => {
  withConfig(t, { endpoint: '', token: '' });
  const notes = [];
  const ok = await ensureHelperReady({
    statusFn: async () => ({
      local: true,
      ready: false,
      reachable: true,
      outdated: true,
      version: helperVersionState('1.0.1', '1.0.3'),
      steps: [
        { id: 'helper', ok: true, label: 'Download helper running' },
        { id: 'version', ok: false, advisory: true, label: 'Helper up to date' },
        { id: 'tidal', ok: false, label: 'Signed in to Tidal' },
      ],
    }),
    openSettingsFn: () => {},
    notifyFn: (msg) => notes.push(msg),
  });
  assert.equal(ok, false);
  assert.deepEqual(notes, ['Downloads need one more step: Signed in to Tidal']);
});

test('per-track format override sends the chosen format and re-checks ffmpeg when needed', async (t) => {
  const sentFormats = [];
  withConfig(t, { endpoint: '', token: '', downloadFormat: 'flac' });
  globalThis.Spicetify = { showNotification: () => {} };

  // Passing a native FLAC check must not skip the ffmpeg check for MP3.
  const checkedFormats = [];
  const statusFn = async ({ format }) => {
    checkedFormats.push(format);
    if (format === 'mp3') {
      return {
        local: true,
        ready: false,
        reachable: true,
        steps: [{ id: 'ffmpeg', ok: false, label: 'ffmpeg for MP3' }],
      };
    }
    return { local: true, ready: true, reachable: true, steps: [] };
  };
  assert.equal(
    await ensureHelperReady({
      format: 'flac',
      statusFn,
      openSettingsFn: () => {},
      notifyFn: () => {},
      now: () => 2_000_000,
    }),
    true,
  );
  assert.equal(
    await ensureHelperReady({
      format: 'mp3',
      statusFn,
      openSettingsFn: () => {},
      notifyFn: () => {},
      now: () => 2_005_000,
    }),
    false,
  );
  assert.deepEqual(checkedFormats, ['flac', 'mp3']);

  globalThis.fetch = async (_url, init) => {
    if (init?.method === 'POST') {
      sentFormats.push(JSON.parse(init.body).format);
      return { ok: true, status: 202, json: async () => ({ id: 'j-mp3', status: 'queued' }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: 'j-mp3',
        status: 'downloaded',
        format: 'mp3',
        file: '/Users/me/Music/Diaton/Artist - Track [1].mp3',
        saved_locally: true,
        audio: { codec: 'MP3', bitrate: 320000, sample_rate_hz: 44100 },
      }),
    };
  };

  const res = await downloadTracks(['spotify:track:4cOdK2wGLETKBW3PvgPWqT'], {
    format: 'mp3',
    ensureReadyFn: async () => true,
  });
  assert.equal(res.saved, 1);
  assert.deepEqual(sentFormats, ['mp3']);
  assert.equal(CONFIG.downloadFormat, 'flac', 'default setting stays untouched');
});

test('registerDownloadMenu exposes a per-format submenu on track right-click', (t) => {
  withConfig(t, {});
  const registered = [];
  const deregistered = [];

  class FakeItem {
    constructor(name, onClick, shouldAdd) {
      this.name = name;
      this.onClick = onClick;
      this.shouldAdd = shouldAdd;
    }
  }
  class FakeSubMenu {
    constructor(name, subItems, shouldAdd) {
      this.name = name;
      this.subItems = subItems;
      this.shouldAdd = shouldAdd;
    }
    register() {
      registered.push(this);
    }
    deregister() {
      deregistered.push(this);
    }
  }

  globalThis.Spicetify = {
    ContextMenu: { Item: FakeItem, SubMenu: FakeSubMenu },
    SVGIcons: { download: '<svg/>' },
  };

  const dispose = registerDownloadMenu();
  assert.equal(registered.length, 1);
  assert.equal(registered[0].name, 'Download track');
  assert.deepEqual(
    registered[0].subItems.map((item) => item.name),
    DOWNLOAD_FORMATS.map((fmt) => fmt.label),
  );
  assert.equal(registered[0].shouldAdd(['spotify:track:abc']), true);
  assert.equal(registered[0].shouldAdd(['spotify:album:abc']), false);

  dispose();
  assert.equal(deregistered.length, 1);
});
