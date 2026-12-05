import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getJob, startJob } from '../../services/jobService.js';
import { jobRoutes } from './jobRoutes.js';

describe('jobRoutes', () => {
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { logged = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { logged.mockRestore(); });

  it('returns 404 for an unknown job', async () => {
    const res = await jobRoutes.request('/j-missing/events');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'This job no longer exists.' });
  });

  it('replays a finished job as server-sent events, then closes', async () => {
    const id = startJob('test', 'p-1', async (emit) => {
      emit({ type: 'progress', message: 'one' });
      emit({ type: 'done', data: { n: 1 } });
    });
    await vi.waitFor(() => expect(getJob(id)?.status).toBe('done'));
    const res = await jobRoutes.request(`/${id}/events`);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(await res.text()).toBe('data: {"type":"progress","message":"one"}\n\ndata: {"type":"done","data":{"n":1}}\n\n');
  });

  it('aborts the job signal on cancel', async () => {
    let aborted = false;
    const id = startJob('test', 'p-1', (_emit, signal) => new Promise((resolve) => {
      signal.addEventListener('abort', () => { aborted = true; resolve(); });
    }));
    const res = await jobRoutes.request(`/${id}/cancel`, { method: 'POST' });
    expect(res.status).toBe(200);
    expect(aborted).toBe(true);
  });
});
