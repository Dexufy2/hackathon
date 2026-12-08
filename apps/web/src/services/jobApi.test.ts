import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { apiErrorWords } from '@constants/copy';
import { cancelJob, eventsUrl, parseJobEvent } from './jobApi';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('jobApi', () => {
  it('builds the event stream URL on the API base URL', () => {
    expect(eventsUrl('j-1a2b')).toBe(`${apiUrl}/api/jobs/j-1a2b/events`);
  });

  it('asks a job to stop', async () => {
    expect(await cancelJob('j-1a2b')).toEqual({ ok: true, data: { ok: true } });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${apiUrl}/api/jobs/j-1a2b/cancel`);
    expect(init?.method).toBe('POST');
  });

  it('reads progress, done and failed events', () => {
    expect(parseJobEvent('{"type":"progress","message":"Read 3 clauses.","data":{"n":3}}'))
      .toEqual({ type: 'progress', message: 'Read 3 clauses.', data: { n: 3 } });
    expect(parseJobEvent('{"type":"done","data":{"runId":"r-1"}}')).toEqual({ type: 'done', data: { runId: 'r-1' } });
    expect(parseJobEvent('{"type":"done"}')).toEqual({ type: 'done' });
    expect(parseJobEvent('{"type":"failed","message":"You stopped this job.","kind":"cancelled"}'))
      .toEqual({ type: 'failed', message: 'You stopped this job.', kind: 'cancelled' });
    expect(parseJobEvent('{"type":"failed","message":"The AI budget for this app is used up.","kind":"budget"}'))
      .toEqual({ type: 'failed', message: apiErrorWords.budget, kind: 'budget' });
  });

  it('drops anything that is not a job event', () => {
    for (const text of ['not json', 'null', '[]', '{"type":"paused"}', '{"type":"progress"}', '{"type":"failed","message":"x"}']) {
      expect(parseJobEvent(text)).toBeUndefined();
    }
  });
});
