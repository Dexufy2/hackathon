import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PolicyVersion } from '@civic/core';
import { apiUrl } from '@config/env';
import { apiErrorWords } from '@constants/copy';
import { answerQuestion, confirmReading, uploadPolicy } from './policyApi';

const VERSION_1: PolicyVersion = {
  number: 1,
  model: { family: 'household_cash_aid', clauses: [], readings: [], rules: [], questions: [] },
  editedClauseIds: [],
  confirmedAt: '2026-12-06T01:00:00.000Z',
};

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ jobId: 'j-1' }), { status: 200 }));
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

/** Reads the url and init object of the only fetch call. */
function sent(): [unknown, RequestInit | undefined] {
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  return [url, init];
}

describe('policyApi', () => {
  it('uploads the PDF as the form field "file"', async () => {
    const pdf = new File(['%PDF-1.7'], 'skas.pdf', { type: 'application/pdf' });
    expect(await uploadPolicy('p1', pdf)).toEqual({ ok: true, data: { jobId: 'j-1' } });
    const [url, init] = sent();
    expect(url).toBe(`${apiUrl}/api/projects/p1/policy`);
    expect(init?.method).toBe('POST');
    expect((init?.body as FormData).get('file')).toBe(pdf);
  });

  it('sends an answer to one question as a PATCH', async () => {
    await answerQuestion('p1', 'q-4', { kind: 'clarify', text: 'Any counter in Sarawak.' });
    const [url, init] = sent();
    expect(url).toBe(`${apiUrl}/api/projects/p1/questions/q-4`);
    expect(init?.method).toBe('PATCH');
    expect(init?.body).toBe(JSON.stringify({ kind: 'clarify', text: 'Any counter in Sarawak.' }));
  });

  it('confirms the reading synchronously on HTTP 200 with an empty POST', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(VERSION_1), { status: 200 }));
    expect(await confirmReading('p1')).toEqual({ ok: true, data: VERSION_1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = sent();
    expect(url).toBe(`${apiUrl}/api/projects/p1/policy/confirm`);
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeUndefined();
  });

  it('polls /api/jobs/:jobId until done when confirmReading receives HTTP 202 { jobId }', async () => {
    vi.useFakeTimers();
    const replies: Array<() => Promise<Response>> = [
      async () => new Response(JSON.stringify({ jobId: 'j-confirm' }), { status: 202 }),
      async () => new Response(JSON.stringify({ events: [{ type: 'progress', message: 'Applying answers' }] }), { status: 200 }),
      async () => new Response(JSON.stringify({ events: [{ type: 'progress', message: 'Applying answers' }, { type: 'done', data: VERSION_1 }] }), { status: 200 }),
    ];
    fetchMock.mockImplementation(() => replies.shift()!());

    const pending = confirmReading('p1', { usesAi: true });
    await vi.advanceTimersByTimeAsync(1500);
    expect(await pending).toEqual({ ok: true, data: VERSION_1 });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${apiUrl}/api/projects/p1/policy/confirm`,
      `${apiUrl}/api/jobs/j-confirm`,
      `${apiUrl}/api/jobs/j-confirm`,
    ]);
  });

  it.each([
    ['blocked', 'Clarification blocked by safety filter.', 'Clarification blocked by safety filter.'],
    ['unapplied', 'Could not apply clarification to clause 10.', 'Could not apply clarification to clause 10.'],
    ['budget', 'Raise CIVIC_SPEND_LIMIT_USD in .env.', apiErrorWords.budget],
  ] as const)('propagates a queued confirmReading %s failure event', async (kind, rawMessage, expectedError) => {
    const replies: Array<() => Promise<Response>> = [
      async () => new Response(JSON.stringify({ jobId: 'j-confirm-fail' }), { status: 202 }),
      async () => new Response(JSON.stringify({ events: [{ type: 'failed', message: rawMessage, kind }] }), { status: 200 }),
    ];
    fetchMock.mockImplementation(() => replies.shift()!());

    expect(await confirmReading('p1', { usesAi: true })).toEqual({ ok: false, error: expectedError, kind });
  });

  it('gives confirmReading 90 seconds when usesAi is true, and keeps 20 seconds otherwise', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(hangingFetch);
    const plain = confirmReading('p1');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await plain).toMatchObject({ ok: false, kind: 'timeout' });

    fetchMock.mockClear();
    const withAi = confirmReading('p1', { usesAi: true });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(sent()[1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(69_999);
    expect(sent()[1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await withAi).toMatchObject({ ok: false, kind: 'timeout' });
  });
});
