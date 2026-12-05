import { serve } from '@hono/node-server';
import { app } from './app.js';
import { stopRunsLeftRunning } from './features/testRuns/index.js';
import { serverSettings } from './services/appSettings.js';

// Starts the API on API_PORT (default 8787), reachable from this machine only. No job outlives a restart, so runs the
// last server left running are marked stopped first; a sweep that fails is logged and the server starts anyway.
const swept = await stopRunsLeftRunning();
if (!swept.ok) console.error(`Civic Zero could not mark the runs left running as stopped: ${swept.error}`);

serve({ fetch: app.fetch, port: serverSettings.port, hostname: '127.0.0.1' }, (info) => {
  console.log(`Civic Zero API listening on http://localhost:${info.port}`);
});
