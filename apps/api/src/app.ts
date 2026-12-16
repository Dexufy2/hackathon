import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { csrf } from 'hono/csrf';
import { cors } from 'hono/cors';
import { randomUUID } from 'node:crypto';
import { secureHeaders } from 'hono/secure-headers';
import { authConfig, identity, verifier } from './services/identity.js';
import { readiness } from './services/health.js';
import { HTTPException } from 'hono/http-exception';
import { issueRoutes } from './features/issues/index.js';
import { jobRoutes } from './features/jobs/index.js';
import { policyRoutes } from './features/policy/index.js';
import { populationRoutes } from './features/population/index.js';
import { projectRoutes } from './features/projects/index.js';
import { reportRoutes } from './features/reports/index.js';
import { revisionRoutes } from './features/revisions/index.js';
import { testRunRoutes } from './features/testRuns/index.js';
import { serverSettings } from './services/appSettings.js';
import { loadDataPack } from './services/dataPackService.js';
import { parseError } from './utils/errorParser.js';

// Builds the Hono app and mounts every feature router. main.ts serves it; tests can call app.request().

// The largest JSON body is a new version: 50 edits of 4,000 characters, about 600 KB in a 3-byte script such as Tamil.
const MAX_JSON_BODY_BYTES = 1024 * 1024;
// Every file upload is capped at 4 MB, plus room for the multipart wrapping. On AWS, Lambda's 6 MB request limit,
// which counts the base64 upload, already stops near 4.4 MB.
const MAX_UPLOAD_BODY_BYTES = Math.floor(4.5 * 1024 * 1024);
const UPLOAD_PATH = /^\/api\/projects\/[^/]+\/(?:policy|population\/csv)$/;
const jsonLimit = bodyLimit({ maxSize: MAX_JSON_BODY_BYTES, onError: (c) => c.json({ error: 'Request body is too large.' }, 413) });
const uploadLimit = bodyLimit({ maxSize: MAX_UPLOAD_BODY_BYTES, onError: (c) => c.json({ error: 'This file is too large. The limit is 4 MB.' }, 413) });

export const app = new Hono();

app.use('*', secureHeaders({ xFrameOptions: 'DENY', referrerPolicy: 'no-referrer' }));
app.use('/api/*', cors({ origin: [...serverSettings.origins], allowHeaders: ['Authorization', 'Content-Type'] }));
app.on('GET', ['/health', '/api/health'], async (c) => {
  const checks = await readiness();
  const healthy = Object.values(checks).every(Boolean);
  return c.json({ status: healthy ? 'ok' : 'unavailable', checks }, healthy ? 200 : 503);
});
app.get('/api/auth/config', (c) => c.json(authConfig));
app.get('/api/datapack', async (c) => {
  const pack = await loadDataPack();
  return pack.ok ? c.json(pack.data) : c.json({ error: pack.error }, 500);
});

app.use('/api/*', (c, next) => (UPLOAD_PATH.test(c.req.path) ? uploadLimit(c, next) : jsonLimit(c, next)));
app.use('/api/*', csrf({ origin: [...serverSettings.origins] }));
app.use('/api/*', async (c, next) => {
  if (serverSettings.local && !['localhost', '127.0.0.1', '[::1]'].includes(new URL(c.req.url).hostname)) {
    return c.json({ error: 'Local workspace requires a loopback host.' }, 403);
  }
  const origin = c.req.header('Origin');
  if (origin && !serverSettings.origins.includes(origin)) return c.json({ error: 'Origin denied' }, 403);
  if (!origin && c.req.header('Sec-Fetch-Site') === 'cross-site') return c.json({ error: 'Origin required' }, 403);
  let owner = 'local';
  if (verifier) {
    try {
      const token = c.req.header('Authorization')?.replace(/^Bearer /i, '') ?? '';
      owner = (await verifier.verify(token)).sub;
    } catch { return c.json({ error: 'Sign in to access your workspace.' }, 401); }
  }
  return identity.run({ owner, operation: randomUUID() }, next);
});
app.route('/api/projects', projectRoutes);
app.route('/api/projects', policyRoutes);
app.route('/api/projects', populationRoutes);
app.route('/api/projects', testRunRoutes);
app.route('/api/projects', issueRoutes);
app.route('/api/projects', revisionRoutes);
app.route('/api/projects', reportRoutes);
app.route('/api/jobs', jobRoutes);

// An HTTPException, such as the csrf refusal, already carries its response.
app.onError((err, c) => (err instanceof HTTPException ? err.getResponse() : c.json({ error: parseError(err).message }, 500)));
