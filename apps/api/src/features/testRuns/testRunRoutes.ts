import { Hono } from 'hono';
import { runResponse } from '../../utils/projectResponse.js';
import { parsePositiveInt } from '../../utils/routeParams.js';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { startDiscovery } from './discoveryRound.js';
import { loadRun, startTestRun } from './testRunLoop.js';
import { currentRunJob, NO_RUN_RUNNING } from './testJobs.js';

// Test run routes: start a run in the background, find the run going now, open a saved run, and look for new issues
// after an edit.

// Kinds a workflow can fail with. A missing reading, a missing population or a run already going is a step to wait for: 409.
const STATUS_BY_KIND: Record<string, ContentfulStatusCode> = { not_found: 404, conflict: 409, damaged: 500 };
const BAD_VERSION = 'Invalid version number.';

export const testRunRoutes = new Hono();

/** Maps a failed result's kind to its HTTP status; anything unexpected is a server error. */
function statusFor(kind?: string): ContentfulStatusCode {
  return STATUS_BY_KIND[kind ?? ''] ?? 500;
}

testRunRoutes.post('/:id/runs', async (c) => {
  const started = await startTestRun(c.req.param('id'));
  return started.ok ? c.json({ jobId: started.data }) : c.json({ error: started.error }, statusFor(started.kind));
});

// Registered before /runs/:runId, which would otherwise read "current" as a run id.
testRunRoutes.get('/:id/runs/current', async (c) => {
  const jobId = await currentRunJob(c.req.param('id'));
  return jobId ? c.json({ jobId }) : c.json({ error: NO_RUN_RUNNING }, 404);
});

testRunRoutes.get('/:id/runs/:runId', async (c) => {
  const found = await loadRun(c.req.param('id'), c.req.param('runId'));
  return found.ok ? c.json(runResponse(found.data)) : c.json({ error: found.error }, statusFor(found.kind));
});

testRunRoutes.post('/:id/versions/:v/discover', async (c) => {
  const version = parsePositiveInt(c.req.param('v'));
  if (version === undefined) return c.json({ error: BAD_VERSION }, 400);
  const started = await startDiscovery(c.req.param('id'), version);
  return started.ok ? c.json({ jobId: started.data }) : c.json({ error: started.error }, statusFor(started.kind));
});
