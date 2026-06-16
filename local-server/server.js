/**
 * MotionEase Local Render Server
 * Runs as a Windows Service on 127.0.0.1:3847
 *
 * Responsibilities:
 *   1. Receive auth token from browser callback (Clerk PKCE flow)
 *   2. Validate token + check credits via motionease.app API
 *   3. Spawn `npx remotion render` and stream progress via SSE
 *   4. Return the output .mov file path to the UXP panel
 *
 * The Express app is built by `createApp(options)` so its I/O dependencies
 * (`fetch`, `spawn`, the token file, the API base URL) can be injected in
 * tests. When this file is run directly or required by the Windows service
 * entry point it boots a real listener; under `NODE_ENV=test` it does not, so
 * test suites can drive the app with supertest.
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');

// ─── Defaults ────────────────────────────────────────────────────────────────
const PORT = 3847;
const HOST = '127.0.0.1'; // NEVER bind to 0.0.0.0
const DEFAULT_API = process.env.MOTIONEASE_API_URL || 'https://motionease.app';
const DEFAULT_TOKEN_FILE = path.join(os.homedir(), '.motionease', 'session.enc');
const DEFAULT_OUTPUT_DIR = path.join(os.homedir(), 'Desktop', 'MotionEase Renders');

function deriveEncryptionKey() {
  // Derive a machine-specific key from the Windows machine GUID (stable per install)
  const machineId = process.env.COMPUTERNAME || os.hostname() || 'motionease';
  return crypto
    .createHash('sha256')
    .update(machineId + 'motionease-salt-v1')
    .digest('hex')
    .slice(0, 32);
}

// ─── App factory ─────────────────────────────────────────────────────────────

function createApp(options = {}) {
  const apiBase = options.apiBase || DEFAULT_API;
  const tokenFile = options.tokenFile || DEFAULT_TOKEN_FILE;
  const encryptionKey = options.encryptionKey || process.env.ENCRYPTION_KEY || deriveEncryptionKey();
  const defaultOutputDir = options.defaultOutputDir || DEFAULT_OUTPUT_DIR;
  const fetchImpl = options.fetchImpl || ((...a) => fetch(...a));
  const spawnImpl = options.spawnImpl || spawn;

  // Active jobs map: jobId → { proc, subscribers, status }
  const jobs = new Map();

  // ── Token storage (AES-256-CBC, machine-derived key) ──────────────────────
  function encryptToken(plaintext) {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(encryptionKey), iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return iv.toString('hex') + ':' + encrypted.toString('hex');
  }

  function decryptToken(ciphertext) {
    const [ivHex, encHex] = ciphertext.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(encryptionKey), iv);
    const decrypted = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  }

  function saveToken(token, user) {
    fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
    const payload = JSON.stringify({ token, user, savedAt: Date.now() });
    fs.writeFileSync(tokenFile, encryptToken(payload), 'utf8');
  }

  function loadToken() {
    try {
      return JSON.parse(decryptToken(fs.readFileSync(tokenFile, 'utf8')));
    } catch {
      return null;
    }
  }

  function clearToken() {
    try {
      fs.unlinkSync(tokenFile);
    } catch {
      /* already gone */
    }
  }

  // ── MotionEase API calls ──────────────────────────────────────────────────
  async function validateWithAPI(token) {
    const res = await fetchImpl(`${apiBase}/api/desktop/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
    if (!res.ok) return null;
    return res.json(); // { user: { id, email }, creditsRemaining }
  }

  async function deductCredit(token) {
    const res = await fetchImpl(`${apiBase}/api/desktop/deduct`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ amount: 1 }),
    });
    if (!res.ok) throw new Error('Failed to deduct credit');
    return res.json(); // { creditsRemaining }
  }

  // ── SSE helpers ───────────────────────────────────────────────────────────
  function sseEvent(event, data) {
    return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  }

  function broadcast(job, event, data) {
    const msg = sseEvent(event, data);
    for (const sub of job.subscribers) {
      try {
        sub.write(msg);
      } catch {
        /* subscriber gone */
      }
    }
    if (event === 'complete' || event === 'error') {
      for (const sub of job.subscribers) {
        try {
          sub.end();
        } catch {
          /* already closed */
        }
      }
      job.subscribers.clear();
    }
  }

  // ── Express app ───────────────────────────────────────────────────────────
  const app = express();

  // Only allow requests from UXP (no origin header) or localhost
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1')) {
          cb(null, true);
        } else {
          cb(new Error('Not allowed by CORS'));
        }
      },
      credentials: true,
    })
  );

  app.use(express.json());

  // Health check — UXP polls this to know the server is running
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', version: '1.0.0' });
  });

  // Check current auth state
  app.get('/auth-status', async (req, res) => {
    const stored = loadToken();
    if (!stored) return res.json({ authenticated: false });
    try {
      const data = await validateWithAPI(stored.token);
      if (!data) {
        clearToken();
        return res.json({ authenticated: false, reason: 'expired' });
      }
      return res.json({
        authenticated: true,
        user: { ...data.user, creditsRemaining: data.creditsRemaining },
      });
    } catch {
      return res.json({ authenticated: false, reason: 'network_error' });
    }
  });

  // Receive auth token from browser callback
  app.post('/auth-callback', async (req, res) => {
    const { token } = req.body || {};
    if (!token) return res.status(400).json({ error: 'No token provided' });
    try {
      const data = await validateWithAPI(token);
      if (!data) return res.status(401).json({ error: 'Invalid token' });
      saveToken(token, data.user);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Validation failed: ' + err.message });
    }
  });

  // Sign out
  app.post('/auth-signout', (req, res) => {
    clearToken();
    res.json({ ok: true });
  });

  // Default output dir
  app.get('/default-output-dir', (req, res) => {
    res.json({ path: defaultOutputDir });
  });

  // ── Render endpoint ───────────────────────────────────────────────────────
  app.post('/render', async (req, res) => {
    const stored = loadToken();
    if (!stored) return res.status(401).json({ error: 'Not authenticated' });

    const {
      compositionId,
      bundleUrl,
      inputProps = {},
      outputDir = defaultOutputDir,
      filename,
      proResProfile = 'standard',
    } = req.body || {};

    if (!compositionId) return res.status(400).json({ error: 'compositionId is required' });

    // Validate + deduct credit
    let creditData;
    try {
      const valid = await validateWithAPI(stored.token);
      if (!valid) {
        clearToken();
        return res.status(401).json({ error: 'Session expired' });
      }
      if (valid.creditsRemaining <= 0) return res.status(402).json({ error: 'Insufficient credits' });
      creditData = await deductCredit(stored.token);
    } catch (err) {
      return res.status(500).json({ error: 'Credit check failed: ' + err.message });
    }

    fs.mkdirSync(outputDir, { recursive: true });

    const outputFilename = filename || `motionease-${compositionId}-${Date.now()}.mov`;
    const outputPath = path.join(outputDir, outputFilename);
    const jobId = crypto.randomUUID();

    const remotionArgs = [
      'remotion',
      'render',
      bundleUrl || process.env.REMOTION_BUNDLE_PATH || '',
      compositionId,
      outputPath,
      '--codec=prores',
      `--prores-profile=${proResProfile}`,
      '--log=verbose',
      `--props=${JSON.stringify(JSON.stringify(inputProps))}`,
    ].filter(Boolean);

    const proc = spawnImpl('npx', remotionArgs, {
      cwd: os.homedir(),
      env: { ...process.env },
      shell: true, // Windows needs shell: true for npx
    });

    const job = {
      id: jobId,
      proc,
      subscribers: new Set(),
      status: 'rendering',
      outputPath,
      creditsRemaining: creditData.creditsRemaining,
      startedAt: Date.now(),
      progress: 0,
    };
    jobs.set(jobId, job);

    let stderr = '';
    if (proc.stderr) proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

    if (proc.stdout) {
      proc.stdout.on('data', (chunk) => {
        const text = chunk.toString();
        const match = text.match(/(\d+(\.\d+)?)%/);
        if (match) {
          const percent = parseFloat(match[1]);
          job.progress = percent;
          broadcast(job, 'progress', { percent, jobId });
        }
      });
    }

    proc.on('close', (code) => {
      if (code === 0) {
        job.status = 'done';
        broadcast(job, 'complete', { jobId, outputPath, creditsRemaining: creditData.creditsRemaining });
      } else {
        job.status = 'error';
        broadcast(job, 'error', { jobId, error: stderr.slice(-500) || 'Render process exited with code ' + code });
      }
      setTimeout(() => jobs.delete(jobId), 10 * 60 * 1000).unref?.();
    });

    proc.on('error', (err) => {
      job.status = 'error';
      broadcast(job, 'error', { jobId, error: err.message });
    });

    res.json({ jobId, creditsRemaining: creditData.creditsRemaining });
  });

  // SSE progress stream
  app.get('/render/:jobId/progress', (req, res) => {
    const job = jobs.get(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    if (job.status === 'done') {
      res.write(sseEvent('complete', { jobId: job.id, outputPath: job.outputPath, creditsRemaining: job.creditsRemaining }));
      return res.end();
    }
    if (job.status === 'error') {
      res.write(sseEvent('error', { jobId: job.id, error: 'Render failed' }));
      return res.end();
    }

    res.write(sseEvent('progress', { percent: job.progress, jobId: job.id }));
    job.subscribers.add(res);
    req.on('close', () => job.subscribers.delete(res));
  });

  // Cancel a render
  app.post('/render/:jobId/cancel', (req, res) => {
    const jobId =
      req.params.jobId === 'current'
        ? [...jobs.keys()].find((id) => jobs.get(id).status === 'rendering')
        : req.params.jobId;

    const job = jobs.get(jobId);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    try {
      job.proc.kill('SIGTERM');
    } catch {
      /* already dead */
    }
    job.status = 'cancelled';
    jobs.delete(jobId);
    res.json({ ok: true });
  });

  // List recent jobs
  app.get('/jobs', (req, res) => {
    const list = [...jobs.values()].map((j) => ({
      id: j.id,
      status: j.status,
      progress: j.progress,
      outputPath: j.outputPath,
      startedAt: j.startedAt,
    }));
    res.json(list);
  });

  // ── Proxy routes (forward to motionease.app API) ──────────────────────────
  app.get('/compositions', async (req, res) => {
    const stored = loadToken();
    if (!stored) return res.status(401).json({ error: 'Not authenticated' });
    try {
      const apiRes = await fetchImpl(`${apiBase}/api/desktop/compositions`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${stored.token}` },
      });
      if (!apiRes.ok) return res.status(apiRes.status).json({ error: 'Failed to fetch compositions' });
      res.json(await apiRes.json());
    } catch (err) {
      res.status(500).json({ error: 'Internal server error: ' + err.message });
    }
  });

  app.get('/bundle-url', async (req, res) => {
    try {
      const apiRes = await fetchImpl(`${apiBase}/api/desktop/bundle-url`);
      if (!apiRes.ok) return res.status(apiRes.status).json({ error: 'Failed to fetch bundle URL' });
      res.json(await apiRes.json());
    } catch (err) {
      res.status(500).json({ error: 'Internal server error: ' + err.message });
    }
  });

  // Expose a few internals for tests / introspection without leaking them broadly.
  app.locals.motionease = { jobs, loadToken, saveToken, clearToken };

  return app;
}

// ─── Boot ─────────────────────────────────────────────────────────────────────

function start() {
  const app = createApp();
  const server = app.listen(PORT, HOST, () => {
    console.log(`MotionEase render server running on ${HOST}:${PORT}`);
  });

  process.on('SIGTERM', () => {
    const { jobs } = app.locals.motionease;
    for (const job of jobs.values()) {
      try {
        job.proc.kill();
      } catch {
        /* ignore */
      }
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref?.();
  });

  return server;
}

// CLI mode: install or uninstall the Windows service.
const arg = process.argv[2];
if (arg === '--install-service') {
  require('./install-service');
} else if (arg === '--uninstall-service') {
  require('./uninstall-service');
} else if (process.env.NODE_ENV !== 'test') {
  // Boot a real listener when run directly or via the Windows service entry,
  // but stay quiet under tests so supertest can drive createApp() in-process.
  start();
}

module.exports = { createApp, start, PORT, HOST };
