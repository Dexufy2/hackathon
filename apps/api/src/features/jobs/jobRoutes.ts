import { durable, readCloudJob, requestCancel } from '../../services/durableJobs.js';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { cancelJob, followJob, getJob } from '../../services/jobService.js';

// Job routes: follow a job's events as server-sent events, or ask it to stop.

const JOB_GONE = 'This job no longer exists.';

export const jobRoutes = new Hono();

jobRoutes.get('/:id', async (c) => {
  const id = c.req.param('id');
  const job = durable ? await readCloudJob(id) : getJob(id);
  return job ? c.json(job) : c.json({ error: JOB_GONE }, 404);
});

// Each event is one `data:` line holding the JobEvent as JSON. The stream closes after done or failed.
jobRoutes.get('/:id/events', (c) => {
  const id = c.req.param('id');
  if (durable || !getJob(id)) return c.json({ error: JOB_GONE }, 404);
  return streamSSE(c, async (stream) => {
    for await (const event of followJob(id, c.req.raw.signal)) await stream.writeSSE({ data: JSON.stringify(event) });
  });
});

// Aborts the job's signal; the job's own work decides how it ends.
jobRoutes.post('/:id/cancel', async (c) => {
  const id = c.req.param('id');
  if (!(durable ? await readCloudJob(id) : getJob(id))) return c.json({ error: JOB_GONE }, 404);
  if (durable) await requestCancel(id);
  else cancelJob(id);
  return c.json({ ok: true });
});
