import { Hono } from 'hono';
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
import { spendRoutes } from './features/spend/index.js';
import { testRunRoutes } from './features/testRuns/index.js';
import { serverSettings } from './services/appSettings.js';
import { loadDataPack } from './services/dataPackService.js';
import { parseError } from './utils/errorParser.js';

// Builds the Hono app and mounts every feature router. main.ts serves it; tests can call app.request().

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
app.route('/api/spend', spendRoutes);

// An HTTPException, such as the csrf refusal, already carries its response.
app.onError((err, c) => (err instanceof HTTPException ? err.getResponse() : c.json({ error: parseError(err).message }, 500)));
