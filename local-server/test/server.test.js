/**
 * Integration tests for the local render server.
 *
 * Uses Node's built-in test runner + supertest. All external I/O is injected:
 *   • fetchImpl   — stubs the motionease.app API
 *   • spawnImpl   — stubs `npx remotion render` with a controllable fake process
 *   • tokenFile   — a throwaway temp path so the real session is never touched
 *
 * Run with: node --test
 */
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const request = require('supertest');

process.env.NODE_ENV = 'test';
const { createApp } = require('../server');

const KEY = '0123456789abcdef0123456789abcdef'; // 32 bytes for AES-256

function jsonRes(body, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => body };
}

function tmpTokenFile() {
  return path.join(os.tmpdir(), `me-test-${crypto.randomUUID()}.enc`);
}

/** A controllable stand-in for a spawned child process. */
class FakeProc extends EventEmitter {
  constructor() {
    super();
    this.stdout = new EventEmitter();
    this.stderr = new EventEmitter();
    this.killed = false;
  }
  kill() {
    this.killed = true;
    this.emit('close', null);
  }
}

function makeApp({ fetchHandler, spawnImpl, tokenFile = tmpTokenFile() } = {}) {
  const app = createApp({
    apiBase: 'https://api.test',
    tokenFile,
    encryptionKey: KEY,
    defaultOutputDir: path.join(os.tmpdir(), 'me-renders'),
    fetchImpl: fetchHandler || (async () => jsonRes({})),
    spawnImpl: spawnImpl || (() => new FakeProc()),
  });
  return { app, tokenFile };
}

/** Authenticate by hitting /auth-callback with a stub that validates the token. */
async function authenticate(app, { credits = 5 } = {}) {
  const res = await request(app)
    .post('/auth-callback')
    .send({ token: 'valid-token' });
  assert.equal(res.status, 200);
  return res;
}

test.afterEach(() => {});

test('GET /health returns ok', async () => {
  const { app } = makeApp();
  const res = await request(app).get('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
});

test('GET /auth-status is unauthenticated with no stored token', async () => {
  const { app } = makeApp();
  const res = await request(app).get('/auth-status');
  assert.equal(res.body.authenticated, false);
});

test('POST /auth-callback rejects a missing token', async () => {
  const { app } = makeApp();
  const res = await request(app).post('/auth-callback').send({});
  assert.equal(res.status, 400);
});

test('POST /auth-callback rejects an invalid token (API says no)', async () => {
  const { app } = makeApp({ fetchHandler: async () => jsonRes(null, { ok: false, status: 401 }) });
  const res = await request(app).post('/auth-callback').send({ token: 'bad' });
  assert.equal(res.status, 401);
});

test('auth lifecycle: callback → status → signout', async () => {
  const fetchHandler = async (url) => {
    if (url.includes('/validate')) {
      return jsonRes({ user: { id: 'u1', email: 'a@b.com' }, creditsRemaining: 9 });
    }
    return jsonRes({});
  };
  const { app, tokenFile } = makeApp({ fetchHandler });

  await authenticate(app);
  assert.ok(fs.existsSync(tokenFile), 'token file should be written');

  const status = await request(app).get('/auth-status');
  assert.equal(status.body.authenticated, true);
  assert.equal(status.body.user.email, 'a@b.com');
  assert.equal(status.body.user.creditsRemaining, 9);

  const out = await request(app).post('/auth-signout');
  assert.equal(out.status, 200);
  assert.equal(fs.existsSync(tokenFile), false, 'token file removed on signout');

  const after = await request(app).get('/auth-status');
  assert.equal(after.body.authenticated, false);
});

test('GET /default-output-dir returns the configured path', async () => {
  const { app } = makeApp();
  const res = await request(app).get('/default-output-dir');
  assert.match(res.body.path, /me-renders/);
});

test('GET /compositions requires auth and proxies when authed', async () => {
  const fetchHandler = async (url) => {
    if (url.includes('/validate')) return jsonRes({ user: { id: 'u1' }, creditsRemaining: 3 });
    if (url.includes('/compositions')) return jsonRes({ compositions: [{ id: 'C1', label: 'One' }] });
    return jsonRes({});
  };
  const { app } = makeApp({ fetchHandler });

  const unauth = await request(app).get('/compositions');
  assert.equal(unauth.status, 401);

  await authenticate(app);
  const res = await request(app).get('/compositions');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.compositions, [{ id: 'C1', label: 'One' }]);
});

test('GET /bundle-url proxies the upstream response', async () => {
  const fetchHandler = async (url) => {
    if (url.includes('/bundle-url')) return jsonRes({ url: 'https://cdn/bundle/index.html' });
    return jsonRes({});
  };
  const { app } = makeApp({ fetchHandler });
  const res = await request(app).get('/bundle-url');
  assert.equal(res.body.url, 'https://cdn/bundle/index.html');
});

test('POST /render rejects unauthenticated requests', async () => {
  const { app } = makeApp();
  const res = await request(app).post('/render').send({ compositionId: 'C1' });
  assert.equal(res.status, 401);
});

test('POST /render returns 402 when out of credits', async () => {
  const fetchHandler = async (url) => {
    if (url.includes('/validate')) return jsonRes({ user: { id: 'u1' }, creditsRemaining: 0 });
    return jsonRes({});
  };
  const { app } = makeApp({ fetchHandler });
  await authenticate(app);
  const res = await request(app).post('/render').send({ compositionId: 'C1', bundleUrl: 'x' });
  assert.equal(res.status, 402);
});

test('POST /render requires a compositionId', async () => {
  const fetchHandler = async (url) =>
    url.includes('/validate') ? jsonRes({ user: { id: 'u1' }, creditsRemaining: 5 }) : jsonRes({});
  const { app } = makeApp({ fetchHandler });
  await authenticate(app);
  const res = await request(app).post('/render').send({ bundleUrl: 'x' });
  assert.equal(res.status, 400);
});

test('full render job: spawn → deduct → complete → SSE replay', async () => {
  let lastProc;
  const fetchHandler = async (url) => {
    if (url.includes('/validate')) return jsonRes({ user: { id: 'u1' }, creditsRemaining: 5 });
    if (url.includes('/deduct')) return jsonRes({ creditsRemaining: 4 });
    return jsonRes({});
  };
  const spawnImpl = () => {
    lastProc = new FakeProc();
    return lastProc;
  };
  const { app } = makeApp({ fetchHandler, spawnImpl });
  await authenticate(app);

  const start = await request(app)
    .post('/render')
    .send({ compositionId: 'C1', bundleUrl: 'https://cdn/index.html', proResProfile: 'hq' });
  assert.equal(start.status, 200);
  assert.ok(start.body.jobId, 'returns a jobId');
  assert.equal(start.body.creditsRemaining, 4, 'credit was deducted');

  const jobId = start.body.jobId;

  // Job should be listed as rendering.
  const listing = await request(app).get('/jobs');
  assert.equal(listing.body.find((j) => j.id === jobId).status, 'rendering');

  // Drive the fake render to completion.
  lastProc.stdout.emit('data', Buffer.from('Rendered 50%'));
  lastProc.emit('close', 0);

  // The SSE endpoint replays the terminal "complete" event for a finished job.
  const sse = await request(app).get(`/render/${jobId}/progress`);
  assert.match(sse.text, /event: complete/);
  assert.match(sse.text, /C1/);
});

test('POST /render/:id/cancel kills the process', async () => {
  let lastProc;
  const fetchHandler = async (url) => {
    if (url.includes('/validate')) return jsonRes({ user: { id: 'u1' }, creditsRemaining: 5 });
    if (url.includes('/deduct')) return jsonRes({ creditsRemaining: 4 });
    return jsonRes({});
  };
  const { app } = makeApp({
    fetchHandler,
    spawnImpl: () => (lastProc = new FakeProc()),
  });
  await authenticate(app);
  const start = await request(app).post('/render').send({ compositionId: 'C1', bundleUrl: 'x' });

  const res = await request(app).post(`/render/${start.body.jobId}/cancel`);
  assert.equal(res.status, 200);
  assert.equal(lastProc.killed, true);
});

test('POST /render/current/cancel targets the active job', async () => {
  const fetchHandler = async (url) => {
    if (url.includes('/validate')) return jsonRes({ user: { id: 'u1' }, creditsRemaining: 5 });
    if (url.includes('/deduct')) return jsonRes({ creditsRemaining: 4 });
    return jsonRes({});
  };
  const { app } = makeApp({ fetchHandler });
  await authenticate(app);
  await request(app).post('/render').send({ compositionId: 'C1', bundleUrl: 'x' });
  const res = await request(app).post('/render/current/cancel');
  assert.equal(res.status, 200);
});
