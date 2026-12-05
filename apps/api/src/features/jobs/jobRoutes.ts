import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { cancelJob, followJob, getJob } from '../../services/jobService.js';

// Job routes: follow a job's events as server-sent events, or ask it to stop.

const JOB_GONE = 'This job no longer exists.';

export const jobRoutes = new Hono();

// Each event is one `data:` line holding the JobEvent as JSON. The stream closes after done or failed.
jobRoutes.get('/:id/events', (c) => {
  const id = c.req.param('id');
  if (!getJob(id)) return c.json({ error: JOB_GONE }, 404);
  return streamSSE(c, async (stream) => {
    for await (const event of followJob(id, c.req.raw.signal)) await stream.writeSSE({ data: JSON.stringify(event) });
  });
});

// Aborts the job's signal; the job's own work decides how it ends.
jobRoutes.post('/:id/cancel', (c) => {
  const id = c.req.param('id');
  if (!getJob(id)) return c.json({ error: JOB_GONE }, 404);
  cancelJob(id);
  return c.json({ ok: true });
});
