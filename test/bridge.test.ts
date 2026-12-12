import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG } from '../src/config.ts';
import {
  createJob,
  deleteJob,
  fileNameFor,
  isInsecureEndpoint,
  retryJob,
  sanitizeFileName,
  signedUrl,
  testBridge,
  waitForJob,
} from '../src/spotify/bridge.ts';

test('isInsecureEndpoint allows https and loopback http, flags cleartext remote http', () => {
  assert.equal(isInsecureEndpoint(''), false);
  assert.equal(isInsecureEndpoint('https://bridge.tailnet.ts.net:8446'), false);
  assert.equal(isInsecureEndpoint('http://127.0.0.1:8446'), false);
  assert.equal(isInsecureEndpoint('http://localhost:8446'), false);
  assert.equal(isInsecureEndpoint('http://[::1]:8446'), false);
  assert.equal(isInsecureEndpoint('http://192.168.1.50:8446'), true);
  assert.equal(isInsecureEndpoint('http://bridge.example.com:8446'), true);
  assert.equal(isInsecureEndpoint('not-a-url'), true);
});

test('fileNameFor and sanitizeFileName strip illegal OS characters, traversal, and reserved names', () => {
  assert.equal(
    fileNameFor({ file: '/downloads/Artist: A/Track? *Name* "Live"..flac' }),
    'Track_ _Name_ _Live_.flac',
  );
  assert.equal(
    fileNameFor({ file: 'C:\\Music\\..\\Sub\\Bad<>Name.aiff', format: 'aiff' }),
    'Bad__Name.aiff',
  );
  assert.equal(sanitizeFileName('CON.flac'), '_CON.flac');
  assert.equal(sanitizeFileName('  ...track\x00name...  '), 'trackname');
  assert.equal(sanitizeFileName('...'), 'download.flac');
  assert.equal(fileNameFor({ track: { title: 'My: Track?' }, format: 'aiff' }), 'My_ Track_.aiff');
  assert.equal(fileNameFor({ track: { title: 'My Track' }, format: 'flac16' }), 'My Track.flac');
  assert.equal(fileNameFor({ track: { title: 'My Track' }, format: 'wav' }), 'My Track.wav');
  assert.equal(fileNameFor({ track: { title: 'My Track' }, format: 'mp3' }), 'My Track.mp3');
  assert.equal(fileNameFor({ track: { title: 'My Track' }, format: 'm4a' }), 'My Track.m4a');
});

test('createJob sends optional metadata and format payload', async (t) => {
  const prevFetch = globalThis.fetch;
  const prevEndpoint = CONFIG.endpoint;
  const prevToken = CONFIG.token;
  t.after(() => {
    globalThis.fetch = prevFetch;
    CONFIG.endpoint = prevEndpoint;
    CONFIG.token = prevToken;
  });

  CONFIG.endpoint = 'https://bridge.example.ts.net:8446';
  CONFIG.token = 'tok-secret';

  let sentBody = null;
  let sentAuth = null;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'https://bridge.example.ts.net:8446/jobs');
    sentAuth = init.headers.Authorization;
    sentBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 202,
      json: async () => ({ id: 'job-1', status: 'queued' }),
    };
  };

  const job = await createJob('https://open.spotify.com/track/abc123', {
    metadata: { title: 'Track', artist: 'DJ', isrc: 'US1234567890', bpm: 128, camelot: '8A' },
    format: 'aiff',
  });

  assert.equal(job.id, 'job-1');
  assert.equal(sentAuth, 'Bearer tok-secret');
  assert.deepEqual(sentBody, {
    url: 'https://open.spotify.com/track/abc123',
    metadata: { title: 'Track', artist: 'DJ', isrc: 'US1234567890', bpm: 128, camelot: '8A' },
    format: 'aiff',
  });
});

test('waitForJob tolerates up to 3 transient network/5xx glitches and fails on >3 or 404', async (t) => {
  const prevFetch = globalThis.fetch;
  const prevEndpoint = CONFIG.endpoint;
  const prevToken = CONFIG.token;
  t.after(() => {
    globalThis.fetch = prevFetch;
    CONFIG.endpoint = prevEndpoint;
    CONFIG.token = prevToken;
  });

  CONFIG.endpoint = 'https://bridge.example.ts.net:8446';
  CONFIG.token = 'tok-secret';

  // Case 1: 3 transient errors then recovery -> succeeds.
  let attempts = 0;
  globalThis.fetch = async () => {
    attempts += 1;
    if (attempts === 1) throw new TypeError('network reset');
    if (attempts === 2) return { ok: false, status: 502, json: async () => ({ error: 'bad gw' }) };
    if (attempts === 3) return { ok: false, status: 503, json: async () => ({ error: 'busy' }) };
    return {
      ok: true,
      status: 200,
      json: async () => ({ id: 'j1', status: 'downloaded', file: '/dl/song.flac' }),
    };
  };

  const done = await waitForJob('j1', { pollIntervalMs: 1, timeoutMs: 2000 });
  assert.equal(done.status, 'downloaded');
  assert.equal(attempts, 4);

  // Case 2: 4 consecutive transient errors -> rejects.
  let failAttempts = 0;
  globalThis.fetch = async () => {
    failAttempts += 1;
    return { ok: false, status: 502, json: async () => ({ error: 'down' }) };
  };
  await assert.rejects(
    () => waitForJob('j2', { pollIntervalMs: 1, timeoutMs: 2000, maxTransientErrors: 3 }),
    /down/,
  );
  assert.equal(failAttempts, 4);

  // Case 3: 404 fails immediately without retrying.
  let notFoundAttempts = 0;
  globalThis.fetch = async () => {
    notFoundAttempts += 1;
    return { ok: false, status: 404, json: async () => ({}) };
  };
  await assert.rejects(() => waitForJob('j3', { pollIntervalMs: 1, timeoutMs: 2000 }), /forgot/);
  assert.equal(notFoundAttempts, 1);
});

test('retryJob, deleteJob, and testBridge backend readiness checks work', async (t) => {
  const prevFetch = globalThis.fetch;
  const prevEndpoint = CONFIG.endpoint;
  const prevToken = CONFIG.token;
  t.after(() => {
    globalThis.fetch = prevFetch;
    CONFIG.endpoint = prevEndpoint;
    CONFIG.token = prevToken;
  });

  CONFIG.endpoint = 'https://bridge.example.ts.net:8446';
  CONFIG.token = 'tok-secret';

  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url, method: init?.method || 'GET' });
    if (url.endsWith('/retry')) {
      return { ok: true, status: 202, json: async () => ({ id: 'j1', status: 'queued' }) };
    }
    if (init?.method === 'DELETE') {
      return { ok: true, status: 200, json: async () => ({ deleted: true }) };
    }
    if (url.endsWith('/health')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          music_py_exists: false,
          tiddl_available: false,
          download_root: '/dl',
        }),
      };
    }
    throw new Error(`Unexpected ${url}`);
  };

  const retried = await retryJob('j1');
  assert.equal(retried.status, 'queued');

  const deleted = await deleteJob('j1', { deleteFile: true });
  assert.equal(deleted.deleted, true);
  assert.equal(requests[1].url, 'https://bridge.example.ts.net:8446/jobs/j1?delete_file=1');

  // Health fails when neither music_py_exists nor tiddl_available is true.
  const badHealth = await testBridge();
  assert.equal(badHealth.ok, false);
  assert.match(badHealth.error, /neither music\.py nor tiddl/i);

  // Health succeeds when tiddl_available is true.
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      ok: true,
      music_py_exists: false,
      tiddl_available: true,
      formats: ['flac', 'aiff'],
      download_root: '/dl',
    }),
  });
  const goodHealth = await testBridge();
  assert.equal(goodHealth.ok, true);
  assert.equal(goodHealth.insecure, false);
});

function withBridge(
  t,
  { endpoint = 'https://bridge.example.ts.net:8446', token = 'tok-secret' } = {},
) {
  const prevFetch = globalThis.fetch;
  const prevEndpoint = CONFIG.endpoint;
  const prevToken = CONFIG.token;
  t.after(() => {
    globalThis.fetch = prevFetch;
    CONFIG.endpoint = prevEndpoint;
    CONFIG.token = prevToken;
  });
  CONFIG.endpoint = endpoint;
  CONFIG.token = token;
}

test('waitForJob gives up on lack of progress, not on total time', async (t) => {
  withBridge(t);
  const job = (status, updated) => ({
    ok: true,
    status: 200,
    json: async () => ({ id: 'j1', status, updated }),
  });
  const quick = { pollIntervalMs: 5, timeoutMs: 5000 };

  // Queued for longer than a running job may stall, then running, then done: every change of
  // status restarts the clock, so the time in the queue is not held against the download.
  let started = Date.now();
  let seen = [];
  globalThis.fetch = async () => {
    const elapsed = Date.now() - started;
    if (elapsed < 150) return job('queued', 1);
    if (elapsed < 250) return job('running', 2);
    return job('downloaded', 3);
  };
  const done = await waitForJob('j1', {
    ...quick,
    queuedTimeoutMs: 1000,
    runningTimeoutMs: 200,
    onUpdate: (update) => seen.push(update.status),
  });
  assert.equal(done.status, 'downloaded');
  assert.deepEqual(seen, ['queued', 'running', 'downloaded']);

  // A job that stays running with nothing changing is given up on, and the message says which.
  globalThis.fetch = async () => job('running', 2);
  await assert.rejects(
    () => waitForJob('j1', { ...quick, queuedTimeoutMs: 1000, runningTimeoutMs: 60 }),
    /still downloading after .* check the bridge/,
  );
  globalThis.fetch = async () => job('queued', 1);
  await assert.rejects(
    () => waitForJob('j1', { ...quick, queuedTimeoutMs: 60, runningTimeoutMs: 1000 }),
    /still queued after/,
  );

  // A stamp that keeps moving counts as progress, up to the absolute cap and no further.
  let tick = 0;
  let polls = 0;
  globalThis.fetch = async () => {
    polls += 1;
    return job('running', (tick += 1));
  };
  started = Date.now();
  await assert.rejects(
    () => waitForJob('j1', { pollIntervalMs: 5, timeoutMs: 200, runningTimeoutMs: 40 }),
    /still not finished after/,
  );
  assert.ok(Date.now() - started >= 200, 'moving stamps outlast the stall allowance');
  assert.ok(polls > 5);
});

test('a token left in settings is not sent to the local helper', async (t) => {
  withBridge(t, { endpoint: '', token: 'left-over-from-a-remote-bridge' });
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, headers: init?.headers ?? {} });
    return {
      ok: true,
      status: 200,
      json: async () => ({ ok: true, id: 'j1', status: 'downloaded', tiddl_available: true }),
    };
  };

  await createJob('https://open.spotify.com/track/abc123');
  await waitForJob('j1', { pollIntervalMs: 1 });
  await retryJob('j1');
  await deleteJob('j1');
  assert.equal((await testBridge()).ok, true);
  assert.equal(sent.length, 5);
  for (const request of sent) {
    assert.ok(request.url.startsWith('http://127.0.0.1:8787/'), request.url);
    assert.equal('Authorization' in request.headers, false, request.url);
  }

  // A URL that was typed in keeps its token, over https, plain http on a private network, or a
  // loopback tunnel to a bridge that asks for one.
  for (const endpoint of [
    'https://bridge.example.ts.net:8446',
    'http://192.168.1.50:8787',
    'http://127.0.0.1:9000',
  ]) {
    CONFIG.endpoint = endpoint;
    sent.length = 0;
    await createJob('https://open.spotify.com/track/abc123');
    await testBridge();
    await testBridge({ endpoint, token: 'typed-in-the-form' });
    assert.deepEqual(
      sent.map((request) => request.headers.Authorization),
      [
        'Bearer left-over-from-a-remote-bridge',
        'Bearer left-over-from-a-remote-bridge',
        'Bearer typed-in-the-form',
      ],
      endpoint,
    );
  }
});

test('signedUrl accepts only absolute http and https links', () => {
  const ok = 'https://bridge.example.ts.net:8446/files/abc?e=1&t=sig';
  assert.equal(signedUrl({ download_url: ok }), ok);
  assert.equal(
    signedUrl({ download_url: 'http://192.168.1.50:8787/files/abc' }),
    'http://192.168.1.50:8787/files/abc',
  );
  for (const bad of [
    null,
    undefined,
    '',
    42,
    { href: ok },
    '/files/abc?e=1&t=sig',
    'files/abc',
    '//evil.example/files/abc',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///etc/passwd',
    'spotify:track:abc',
  ]) {
    assert.equal(signedUrl({ download_url: bad }), null, String(bad));
  }
  assert.equal(signedUrl({}), null);
});
