import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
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
