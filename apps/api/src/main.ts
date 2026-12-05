import { serve } from '@hono/node-server';
import { app } from './app.js';
import { serverSettings } from './services/appSettings.js';

// Starts the API on API_PORT (default 8787).
serve({ fetch: app.fetch, port: serverSettings.port }, (info) => {
  console.log(`Civic Zero API listening on http://localhost:${info.port}`);
});
