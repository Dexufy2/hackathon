import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { apiErrorWords } from '@constants/copy';
import { cancelJob, eventsUrl, parseJobEvent, waitForJob } from './jobApi';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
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

describe('waitForJob', () => {
  it('survives 2 consecutive transient poll errors (500 and network) and succeeds on the 3rd poll', async () => {
    vi.useFakeTimers();
    const replies: Array<() => Promise<Response>> = [
      async () => new Response('Server error', { status: 500 }),
      async () => { throw new TypeError('Failed to fetch'); },
      async () => new Response(JSON.stringify({ events: [{ type: 'done', data: { ok: 1 } }] }), { status: 200 }),
    ];
    fetchMock.mockImplementation(() => replies.shift()!());

    const pending = waitForJob<{ ok: number }>('j-flaky');
    await vi.advanceTimersByTimeAsync(1500);
    await vi.advanceTimersByTimeAsync(1500);
    expect(await pending).toEqual({ ok: true, data: { ok: 1 } });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('resets the consecutive failure count after a successful progress poll', async () => {
    vi.useFakeTimers();
    const replies: Array<() => Promise<Response>> = [
      async () => new Response('', { status: 502 }),
      async () => { throw new TypeError('Failed to fetch'); },
      async () => new Response(JSON.stringify({ events: [{ type: 'progress', message: 'Still working' }] }), { status: 200 }),
      async () => new Response('', { status: 503 }),
      async () => { throw new TypeError('Failed to fetch'); },
      async () => new Response(JSON.stringify({ events: [{ type: 'done', data: 'finished' }] }), { status: 200 }),
    ];
    fetchMock.mockImplementation(() => replies.shift()!());

    const pending = waitForJob<string>('j-reset');
    await vi.advanceTimersByTimeAsync(1500 * 5);
    expect(await pending).toEqual({ ok: true, data: 'finished' });
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('fails cleanly after 3 consecutive poll errors with no extra poll', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async () => new Response('Bad gateway', { status: 502 }));

    const pending = waitForJob('j-down');
    await vi.advanceTimersByTimeAsync(1500 * 2);
    expect(await pending).toEqual({ ok: false, error: apiErrorWords.serverError, kind: 'server_error' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('enforces the 120 s max-wait timeout and returns timeout Result', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ events: [{ type: 'progress', message: 'Working' }] }), { status: 200 }));

    const pending = waitForJob('j-slow');
    await vi.advanceTimersByTimeAsync(119_999);
    // Still polling right before the 120 s deadline.
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({ ok: false, error: apiErrorWords.timeout, kind: 'timeout' });
  });

  it('caps the final sleep to remaining time so wait never overshoots maxWaitMs', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ events: [] }), { status: 200 }));

    const pending = waitForJob('j-cap', { maxWaitMs: 2000, intervalMs: 1500 });
    await vi.advanceTimersByTimeAsync(1500);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(500);
    expect(await pending).toEqual({ ok: false, error: apiErrorWords.timeout, kind: 'timeout' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('sanitizes budget failures with plainJobEvent while preserving other failure kinds', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ events: [{ type: 'failed', message: 'Raise CIVIC_SPEND_LIMIT_USD.', kind: 'budget' }] }), { status: 200 }),
    );
    expect(await waitForJob('j-budget')).toEqual({ ok: false, error: apiErrorWords.budget, kind: 'budget' });

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ events: [{ type: 'failed', message: 'Blocked by safety filter.', kind: 'blocked' }] }), { status: 200 }),
    );
    expect(await waitForJob('j-blocked')).toEqual({ ok: false, error: 'Blocked by safety filter.', kind: 'blocked' });
  });
});
