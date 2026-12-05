import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { decideChange, readDecision, retest } from './retestWorkflow.js';
import { startVersion } from './revisionWorkflow.js';

// Revision routes: read an edit into a new version, retest a version against the one before it, and record the
// officer's decision on a side effect or an intended change.

// Kinds a workflow can fail with. An unconfirmed reading, an empty suite or a version already being read is a step to
// wait for: 409.
const STATUS_BY_KIND: Record<string, ContentfulStatusCode> = { invalid_input: 400, not_found: 404, conflict: 409, damaged: 500 };

export const revisionRoutes = new Hono();

/** Maps a failed result's kind to its HTTP status; anything unexpected is a server error. */
function statusFor(kind?: string): ContentfulStatusCode {
  return STATUS_BY_KIND[kind ?? ''] ?? 500;
}

revisionRoutes.post('/:id/versions', async (c) => {
  const started = await startVersion(c.req.param('id'), await c.req.json().catch(() => null));
  return started.ok ? c.json({ jobId: started.data }) : c.json({ error: started.error }, statusFor(started.kind));
});

revisionRoutes.post('/:id/versions/:v/retest', async (c) => {
  const result = await retest(c.req.param('id'), Number(c.req.param('v')));
  return result.ok ? c.json(result.data) : c.json({ error: result.error }, statusFor(result.kind));
});

revisionRoutes.post('/:id/retests/:index/decide', async (c) => {
  const input = readDecision(await c.req.json().catch(() => null));
  if (!input.ok) return c.json({ error: input.error }, 400);
  const decided = await decideChange(c.req.param('id'), Number(c.req.param('index')), input.data);
  return decided.ok ? c.json(decided.data) : c.json({ error: decided.error }, statusFor(decided.kind));
});
