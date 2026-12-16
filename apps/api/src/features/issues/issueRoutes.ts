import { durable } from '../../services/durableJobs.js';
import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { fail, ok, type Result } from '@civic/core';
import { askAboutIssue, queueQuestion, listIssues, loadIssueDetail, markIssueFixed, startFix } from './issueWorkflow.js';

// Issue routes: list the issues, open one, ask the AI about it, ask the AI for a fix, and mark it fixed.

const MAX_QUESTION = 500;
const WRITE_QUESTION = 'Write a question first.';
const QUESTION_TOO_LONG = 'Keep the question under 500 characters.';

// Kinds a workflow can fail with. A missing reading, a missing retest or a fix already being written is a step to
// wait for: 409. AI and AWS problems are 503: nothing is wrong with the request, so try again. A used-up AI budget is
// 429: no AI call runs until the limit is raised. A request the AI guardrail blocked is 422: reword it, then try again.
const STATUS_BY_KIND: Record<string, ContentfulStatusCode> = {
  invalid_input: 400, not_found: 404, conflict: 409, blocked: 422, budget: 429, damaged: 500,
  auth_expired: 503, throttled: 503, model_denied: 503, timeout: 503, invalid_output: 503,
};

export const issueRoutes = new Hono();

/** Maps a failed result's kind to its HTTP status; anything unexpected is a server error. */
function statusFor(kind?: string): ContentfulStatusCode {
  return STATUS_BY_KIND[kind ?? ''] ?? 500;
}

/** Reads the officer's question from a request body: trimmed, not empty, and at most 500 characters. */
function readQuestion(body: unknown): Result<string> {
  const question = (body as { question?: unknown } | null)?.question;
  const trimmed = typeof question === 'string' ? question.trim() : '';
  if (!trimmed) return fail(WRITE_QUESTION, 'invalid_input');
  return trimmed.length > MAX_QUESTION ? fail(QUESTION_TOO_LONG, 'invalid_input') : ok(trimmed);
}

issueRoutes.get('/:id/issues', async (c) => {
  const listed = await listIssues(c.req.param('id'));
  return listed.ok ? c.json({ issues: listed.data }) : c.json({ error: listed.error }, statusFor(listed.kind));
});

issueRoutes.get('/:id/issues/:issueId', async (c) => {
  const found = await loadIssueDetail(c.req.param('id'), c.req.param('issueId'));
  return found.ok ? c.json(found.data) : c.json({ error: found.error }, statusFor(found.kind));
});

issueRoutes.post('/:id/issues/:issueId/ask', async (c) => {
  const question = readQuestion(await c.req.json().catch(() => null));
  if (!question.ok) return c.json({ error: question.error }, 400);
  if (durable) {
    const started = await queueQuestion({ projectId: c.req.param('id'), issueId: c.req.param('issueId'), question: question.data });
    return started.ok ? c.json({ jobId: started.data }, 202) : c.json({ error: started.error }, statusFor(started.kind));
  }
  const answered = await askAboutIssue(c.req.param('id'), c.req.param('issueId'), question.data);
  return answered.ok ? c.json(answered.data) : c.json({ error: answered.error }, statusFor(answered.kind));
});

issueRoutes.post('/:id/issues/:issueId/fix', async (c) => {
  const started = await startFix(c.req.param('id'), c.req.param('issueId'));
  return started.ok ? c.json({ jobId: started.data }) : c.json({ error: started.error }, statusFor(started.kind));
});

issueRoutes.post('/:id/issues/:issueId/mark-fixed', async (c) => {
  const marked = await markIssueFixed(c.req.param('id'), c.req.param('issueId'));
  return marked.ok ? c.json({ issue: marked.data }) : c.json({ error: marked.error }, statusFor(marked.kind));
});
