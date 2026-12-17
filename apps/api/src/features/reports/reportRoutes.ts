import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { loadReport, readLanguage, readWriteBody, startReport } from './reportWorkflow.js';

// Report routes: read the impact report, built live from the project, and start the job that writes its AI summary.
// Both take the report's language, "en" (the default) or "ms": GET as ?language=, POST as { "language": … }.

// Kinds a workflow can fail with. No test run yet, or a summary already being written, is a step to wait for: 409.
const STATUS_BY_KIND: Record<string, ContentfulStatusCode> = { invalid_input: 400, not_found: 404, conflict: 409, damaged: 500 };

export const reportRoutes = new Hono();

/** Maps a failed result's kind to its HTTP status; anything unexpected is a server error. */
function statusFor(kind?: string): ContentfulStatusCode {
  return STATUS_BY_KIND[kind ?? ''] ?? 500;
}

reportRoutes.get('/:id/report', async (c) => {
  const language = readLanguage(c.req.query('language'));
  if (!language.ok) return c.json({ error: language.error }, 400);
  const report = await loadReport(c.req.param('id'), language.data);
  return report.ok ? c.json(report.data) : c.json({ error: report.error }, statusFor(report.kind));
});

reportRoutes.post('/:id/report', async (c) => {
  const language = readWriteBody(await c.req.json().catch(() => null));
  if (!language.ok) return c.json({ error: language.error }, 400);
  const started = await startReport(c.req.param('id'), language.data);
  return started.ok ? c.json({ jobId: started.data }) : c.json({ error: started.error }, statusFor(started.kind));
});
