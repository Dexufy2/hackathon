import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { app } from './app.js';
import { stopRunsLeftRunning } from './features/testRuns/index.js';
import { serverSettings } from './services/appSettings.js';

// The local in-memory worker cannot resume jobs after a process restart.
if (serverSettings.local) {
  const swept = await stopRunsLeftRunning();
  if (!swept.ok) console.error(`Civic Zero could not mark the runs left running as stopped: ${swept.error}`);
}

if (serverSettings.serveWeb && existsSync(join(serverSettings.webBundle, 'index.html'))) {
  app.all('/api/*', (c) => c.notFound());
  app.get('*', serveStatic({ root: serverSettings.webBundle }));
  app.get('/projects/*', serveStatic({ root: serverSettings.webBundle, path: 'index.html' }));
  app.get('/new', serveStatic({ root: serverSettings.webBundle, path: 'index.html' }));
}

const server = serve({ fetch: app.fetch, port: serverSettings.port, hostname: serverSettings.host }, (info) => {
  console.log(`Civic Zero API listening on http://${serverSettings.host}:${info.port}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
