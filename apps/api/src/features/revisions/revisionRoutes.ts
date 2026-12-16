import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { startAmendments, startApproval } from './amendmentWorkflow.js';
import { decideChange, readDecision, retest } from './retestWorkflow.js';
import { startVersion } from './revisionWorkflow.js';
import { parseNonNegativeInt, parsePositiveInt } from '../../utils/routeParams.js';

// Revision routes: read an edit into a new version, retest a version against the one before it, record the officer's
// decision on a side effect or an intended change, and the batch loop: draft coordinated amendments for several issues,
// then approve them into a version that is retested at once.

// Kinds a workflow can fail with. An unconfirmed reading, an empty suite or a version already being read is a step to
// wait for: 409. A request the AI guardrail blocked is 422.
const STATUS_BY_KIND: Record<string, ContentfulStatusCode> = {
  invalid_input: 400, not_found: 404, conflict: 409, blocked: 422, budget: 429, damaged: 500,
  auth_expired: 503, throttled: 503, model_denied: 503, timeout: 503, invalid_output: 503,
};

const BAD_VERSION = 'Invalid version number.';
const BAD_RETEST = 'Invalid retest number.';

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
  const version = parsePositiveInt(c.req.param('v'));
  if (version === undefined) return c.json({ error: BAD_VERSION }, 400);
  const result = await retest(c.req.param('id'), version);
  return result.ok ? c.json(result.data) : c.json({ error: result.error }, statusFor(result.kind));
});

// :index counts the project's retests from 0, as project.retests[index] does.
revisionRoutes.post('/:id/retests/:index/decide', async (c) => {
  const index = parseNonNegativeInt(c.req.param('index'));
  if (index === undefined) return c.json({ error: BAD_RETEST }, 400);
  const input = readDecision(await c.req.json().catch(() => null));
  if (!input.ok) return c.json({ error: input.error }, 400);
  const decided = await decideChange(c.req.param('id'), index, input.data);
  return decided.ok ? c.json(decided.data) : c.json({ error: decided.error }, statusFor(decided.kind));
});

revisionRoutes.post('/:id/amendments', async (c) => {
  const started = await startAmendments(c.req.param('id'), await c.req.json().catch(() => null));
  return started.ok ? c.json({ jobId: started.data }) : c.json({ error: started.error }, statusFor(started.kind));
});

revisionRoutes.post('/:id/amendments/approve', async (c) => {
  const started = await startApproval(c.req.param('id'), await c.req.json().catch(() => null));
  return started.ok ? c.json({ jobId: started.data }) : c.json({ error: started.error }, statusFor(started.kind));
});
