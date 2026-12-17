import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { QuestionSchema, fail, ok, type Result } from '@civic/core';
import { durable } from '../../services/durableJobs.js';
import { answerQuestion, confirmReading, startConfirm, type Answer } from './confirmWorkflow.js';
import { startReading } from './readingWorkflow.js';

// Policy routes: upload a policy file (.pdf, .docx, .txt, .md) to read, answer questions, and confirm the reading.

const NO_FILE = 'Please choose a policy file (.pdf, .docx, .txt, or .md) to upload.';
const PICK_ANSWER = 'Choose an answer: confirm, clarify or not sure.';
const WRITE_CLARIFY = 'Write what this clause means, then save your answer.';
// A clarify answer is sent to the AI when the reading is confirmed, so its length is capped like the chatbot's question.
const MAX_CLARIFY = 1000;
const CLARIFY_TOO_LONG = 'Keep your answer under 1,000 characters.';
const AnswerSchema = QuestionSchema.shape.answer.unwrap();

// Kinds a workflow can fail with. AI and AWS problems are 503: nothing is wrong with the request, so try again.
// A used-up AI budget is 429: no AI call runs until the limit is raised. A request the AI guardrail blocked, such as a
// Clarify answer, is 422: reword it, then try again.
const STATUS_BY_KIND: Record<string, ContentfulStatusCode> = {
  invalid_input: 400,
  unsupported_file: 400,
  not_pdf: 400,
  too_large: 400,
  scanned_pdf: 400,
  invalid_pdf: 400,
  invalid_docx: 400,
  invalid_text: 400,
  empty_document: 400,
  too_many_pages: 400,
  not_found: 404,
  conflict: 409,
  unapplied: 422,
  blocked: 422,
  budget: 429,
  damaged: 500,
  auth_expired: 503,
  throttled: 503,
  model_denied: 503,
  timeout: 503,
  invalid_output: 503,
  max_tokens: 503,
};

export const policyRoutes = new Hono();

/** Maps a failed result's kind to its HTTP status; anything unexpected is a server error. */
function statusFor(kind?: string): ContentfulStatusCode {
  return STATUS_BY_KIND[kind ?? ''] ?? 500;
}

/** Reads an answer from a request body: a known kind, and the officer's words when they clarify, at most 1,000 characters. */
function readAnswer(body: unknown): Result<Answer> {
  const parsed = AnswerSchema.safeParse(body);
  if (!parsed.success) return fail(PICK_ANSWER, 'invalid_input');
  const text = parsed.data.text?.trim();
  if (parsed.data.kind === 'clarify' && !text) return fail(WRITE_CLARIFY, 'invalid_input');
  if (text && text.length > MAX_CLARIFY) return fail(CLARIFY_TOO_LONG, 'invalid_input');
  return ok(text ? { kind: parsed.data.kind, text } : { kind: parsed.data.kind });
}

policyRoutes.post('/:id/policy', async (c) => {
  const body = await c.req.parseBody().catch((): Record<string, unknown> => ({}));
  const file = body['file'];
  if (!(file instanceof File)) return c.json({ error: NO_FILE }, 400);
  const started = await startReading(c.req.param('id'), { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
  return started.ok ? c.json({ jobId: started.data }) : c.json({ error: started.error }, statusFor(started.kind));
});

policyRoutes.patch('/:id/questions/:qid', async (c) => {
  const answer = readAnswer(await c.req.json().catch(() => null));
  if (!answer.ok) return c.json({ error: answer.error }, 400);
  const saved = await answerQuestion(c.req.param('id'), c.req.param('qid'), answer.data);
  return saved.ok ? c.json(saved.data) : c.json({ error: saved.error }, statusFor(saved.kind));
});

// On AWS a Confirm that needs the AI answers 202 with the job that confirms it; any other Confirm answers 200 with the
// confirmed version.
policyRoutes.post('/:id/policy/confirm', async (c) => {
  if (durable) {
    const started = await startConfirm(c.req.param('id'));
    if (!started.ok) return c.json({ error: started.error }, statusFor(started.kind));
    return started.data.mode === 'async' ? c.json({ jobId: started.data.jobId }, 202) : c.json(started.data.version);
  }
  const confirmed = await confirmReading(c.req.param('id'));
  return confirmed.ok ? c.json(confirmed.data) : c.json({ error: confirmed.error }, statusFor(confirmed.kind));
});
