import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { apiErrorWords } from '@constants/copy';
import { askAboutIssue, getIssue, listIssues, markIssueFixed, startFix } from './issueApi';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ issues: [] }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A fetch that never answers until its abort signal fires. */
function hangingFetch(_input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
  });
}

describe('issueApi', () => {
  it.each([
    ['listIssues', () => listIssues('p1'), 'GET', '/api/projects/p1/issues', undefined],
    ['getIssue', () => getIssue('p1', 'CZ-001'), 'GET', '/api/projects/p1/issues/CZ-001', undefined],
    ['askAboutIssue', () => askAboutIssue('p1', 'CZ-001', 'Who is blocked?'), 'POST', '/api/projects/p1/issues/CZ-001/ask', { question: 'Who is blocked?' }],
    ['startFix', () => startFix('p1', 'CZ-001'), 'POST', '/api/projects/p1/issues/CZ-001/fix', undefined],
    ['markIssueFixed', () => markIssueFixed('p1', 'CZ-001'), 'POST', '/api/projects/p1/issues/CZ-001/mark-fixed', undefined],
  ] as const)('%s calls its route and returns the answer as a Result', async (_name, call, method, path, body) => {
    expect(await call()).toEqual({ ok: true, data: { issues: [] } });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${apiUrl}${path}`);
    expect(init?.method).toBe(method);
    expect(init?.body).toBe(body === undefined ? undefined : JSON.stringify(body));
  });

  it('follows a queued question (the hosted path) until its job is done, and gives the answer', async () => {
    vi.useFakeTimers();
    const answer = { answer: 'They cannot reach a counter.', clauseIds: ['4'] };
    const replies = [
      { jobId: 'j-1' },
      { events: [{ type: 'progress', message: 'Thinking' }] },
      { events: [{ type: 'progress', message: 'Thinking' }, { type: 'done', data: answer }] },
    ];
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(replies.shift()), { status: 200 }));
    const pending = askAboutIssue('p1', 'CZ-001', 'Who is blocked?');
    await vi.advanceTimersByTimeAsync(1500);
    expect(await pending).toEqual({ ok: true, data: answer });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${apiUrl}/api/projects/p1/issues/CZ-001/ask`, `${apiUrl}/api/jobs/j-1`, `${apiUrl}/api/jobs/j-1`,
    ]);
  });

  it('gives a queued question\'s failure with its kind, using plain wording for budget limits', async () => {
    const budgetReplies = [{ jobId: 'j-2' }, { events: [{ type: 'failed', message: 'The AI budget is spent.', kind: 'budget' }] }];
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(budgetReplies.shift()), { status: 200 }));
    expect(await askAboutIssue('p1', 'CZ-001', 'Why?')).toEqual({ ok: false, error: apiErrorWords.budget, kind: 'budget' });

    const blockedReplies = [{ jobId: 'j-3' }, { events: [{ type: 'failed', message: 'Request blocked by policy.', kind: 'blocked' }] }];
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(blockedReplies.shift()), { status: 200 }));
    expect(await askAboutIssue('p1', 'CZ-001', 'Why?')).toEqual({ ok: false, error: 'Request blocked by policy.', kind: 'blocked' });
  });

  it('survives 2 consecutive transient poll errors and succeeds when the 3rd poll returns done', async () => {
    vi.useFakeTimers();
    const answer = { answer: 'A counter route would unblock them.', clauseIds: ['10'] };
    const replies: Array<() => Promise<Response>> = [
      async () => new Response(JSON.stringify({ jobId: 'j-retry' }), { status: 202 }),
      async () => new Response('Server error', { status: 500 }),
      async () => { throw new TypeError('Failed to fetch'); },
      async () => new Response(JSON.stringify({ events: [{ type: 'done', data: answer }] }), { status: 200 }),
    ];
    fetchMock.mockImplementation(() => replies.shift()!());

    const pending = askAboutIssue('p1', 'CZ-001', 'How to unblock?');
    await vi.advanceTimersByTimeAsync(1500 * 2);
    expect(await pending).toEqual({ ok: true, data: answer });
  });

  it('fails cleanly after 3 consecutive transient poll errors', async () => {
    vi.useFakeTimers();
    const replies: Array<() => Promise<Response>> = [
      async () => new Response(JSON.stringify({ jobId: 'j-fail3' }), { status: 202 }),
      async () => new Response('', { status: 500 }),
      async () => new Response('', { status: 500 }),
      async () => new Response('', { status: 500 }),
    ];
    fetchMock.mockImplementation(() => replies.shift()!());

    const pending = askAboutIssue('p1', 'CZ-001', 'How to unblock?');
    await vi.advanceTimersByTimeAsync(1500 * 2);
    expect(await pending).toEqual({ ok: false, error: apiErrorWords.serverError, kind: 'server_error' });
  });

  it('times out a queued question after 120 seconds of polling', async () => {
    vi.useFakeTimers();
    let first = true;
    fetchMock.mockImplementation(async () => {
      if (first) {
        first = false;
        return new Response(JSON.stringify({ jobId: 'j-stall' }), { status: 202 });
      }
      return new Response(JSON.stringify({ events: [{ type: 'progress', message: 'Thinking' }] }), { status: 200 });
    });

    const pending = askAboutIssue('p1', 'CZ-001', 'Why?');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(await pending).toEqual({ ok: false, kind: 'timeout', error: apiErrorWords.timeout });
  });

  it('gives askAboutIssue 90 seconds before timing out', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(hangingFetch);
    const pending = askAboutIssue('p1', 'CZ-001', 'Who is blocked?');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(69_999);
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toMatchObject({ ok: false, kind: 'timeout' });
  });
});
