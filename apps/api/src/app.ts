import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { jobRoutes } from './features/jobs/index.js';
import { serverSettings } from './services/appSettings.js';
import { loadDataPack } from './services/dataPackService.js';
import { parseError } from './utils/errorParser.js';

// Builds the Hono app and mounts every feature router. main.ts serves it; tests can call app.request().

export const app = new Hono();

app.use('/api/*', cors({ origin: serverSettings.webOrigin }));
app.route('/api/jobs', jobRoutes);

app.get('/api/datapack', async (c) => {
  const pack = await loadDataPack();
  return pack.ok ? c.json(pack.data) : c.json({ error: pack.error }, 500);
});

app.onError((err, c) => c.json({ error: parseError(err).message }, 500));
