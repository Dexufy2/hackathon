import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { startDiscovery } from './discoveryRound.js';
import { loadRun, startTestRun } from './testRunLoop.js';

// Test run routes: start a run in the background, open a saved run, and look for new issues after an edit.

// Kinds a workflow can fail with. A missing reading, a missing population or a run already going is a step to wait for: 409.
const STATUS_BY_KIND: Record<string, ContentfulStatusCode> = { not_found: 404, conflict: 409, damaged: 500 };

export const testRunRoutes = new Hono();

/** Maps a failed result's kind to its HTTP status; anything unexpected is a server error. */
function statusFor(kind?: string): ContentfulStatusCode {
  return STATUS_BY_KIND[kind ?? ''] ?? 500;
}

testRunRoutes.post('/:id/runs', async (c) => {
  const started = await startTestRun(c.req.param('id'));
  return started.ok ? c.json({ jobId: started.data }) : c.json({ error: started.error }, statusFor(started.kind));
});

testRunRoutes.get('/:id/runs/:runId', async (c) => {
  const found = await loadRun(c.req.param('id'), c.req.param('runId'));
  return found.ok ? c.json(found.data) : c.json({ error: found.error }, statusFor(found.kind));
});

testRunRoutes.post('/:id/versions/:v/discover', async (c) => {
  const started = await startDiscovery(c.req.param('id'), Number(c.req.param('v')));
  return started.ok ? c.json({ jobId: started.data }) : c.json({ error: started.error }, statusFor(started.kind));
});
