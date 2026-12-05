import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { csrf } from 'hono/csrf';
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

app.use('/api/*', cors({ origin: serverSettings.webOrigin }));
// A form POST from another site carries its own Origin, so it can't start paid work here.
app.use('/api/*', csrf({ origin: serverSettings.webOrigin }));
app.route('/api/projects', projectRoutes);
app.route('/api/projects', policyRoutes);
app.route('/api/projects', populationRoutes);
app.route('/api/projects', testRunRoutes);
app.route('/api/projects', issueRoutes);
app.route('/api/projects', revisionRoutes);
app.route('/api/projects', reportRoutes);
app.route('/api/jobs', jobRoutes);
app.route('/api/spend', spendRoutes);

app.get('/api/datapack', async (c) => {
  const pack = await loadDataPack();
  return pack.ok ? c.json(pack.data) : c.json({ error: pack.error }, 500);
});

// An HTTPException, such as the csrf refusal, already carries its response.
app.onError((err, c) => (err instanceof HTTPException ? err.getResponse() : c.json({ error: parseError(err).message }, 500)));
