import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { apiErrorWords } from '@constants/copy';
import { apiGet, apiSend } from './apiClient';

const fetchMock = vi.fn<typeof fetch>();

/** Builds a JSON response with the given HTTP status. */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Reads the init object the client passed to its only fetch call. */
function sentInit(): RequestInit {
  const init = fetchMock.mock.calls[0]?.[1];
  if (!init) throw new Error('fetch was not called with an init object');
  return init;
}

/** A fetch that never answers, and rejects the way a real one does once its signal aborts. */
function hangingFetch(_input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
  });
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('apiClient', () => {
  it('turns an error body into a Result', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'Answer every question first.' }, 409));
    const result = await apiSend('POST', '/api/projects/p1/policy/confirm');
    expect(result).toEqual({ ok: false, error: 'Answer every question first.' });
  });

  it('gets JSON from the API base URL', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ spentUsd: 0.42, limitUsd: 10 }));
    const result = await apiGet<{ spentUsd: number; limitUsd: number }>('/api/spend');
    expect(result).toEqual({ ok: true, data: { spentUsd: 0.42, limitUsd: 10 } });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${apiUrl}/api/spend`);
    expect(sentInit().method).toBe('GET');
  });

  it('sends a JSON body with a JSON content type', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 'p1', name: 'SKAS 2026' }));
    const result = await apiSend<{ id: string; name: string }>('PUT', '/api/projects/p1', { name: 'SKAS 2026' });
    expect(result).toEqual({ ok: true, data: { id: 'p1', name: 'SKAS 2026' } });
    expect(sentInit().method).toBe('PUT');
    expect(sentInit().body).toBe(JSON.stringify({ name: 'SKAS 2026' }));
    expect(new Headers(sentInit().headers).get('Content-Type')).toBe('application/json');
  });

  it('sends FormData as it is, so the browser sets the multipart content type', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));
    const form = new FormData();
    form.append('file', new Blob(['%PDF-1.4'], { type: 'application/pdf' }), 'policy.pdf');
    await apiSend('POST', '/api/projects/p1/policy', form);
    expect(sentInit().body).toBe(form);
    expect(new Headers(sentInit().headers).has('Content-Type')).toBe(false);
  });

  it('gives a plain message when an error body is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('Forbidden', { status: 403 }));
    const result = await apiSend('POST', '/api/projects');
    expect(result).toMatchObject({ ok: false, error: apiErrorWords.serverError });
  });

  it('gives a plain message when a JSON error body has no error field', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'Internal Server Error' }, 500));
    const result = await apiGet('/api/projects');
    expect(result).toMatchObject({ ok: false, error: apiErrorWords.serverError });
  });

  it('gives a plain message when a success body cannot be read', async () => {
    fetchMock.mockResolvedValue(new Response('<html>not json</html>', { status: 200 }));
    const result = await apiGet('/api/projects');
    expect(result).toMatchObject({ ok: false, error: apiErrorWords.badResponse });
  });

  it('stops waiting after 20 seconds with a plain timeout message', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(hangingFetch);
    const pending = apiGet('/api/projects');
    await vi.advanceTimersByTimeAsync(19_999);
    expect(sentInit().signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({ ok: false, error: apiErrorWords.timeout, kind: 'timeout' });
  });

  it('honours a per-call timeout on apiGet and apiSend', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(hangingFetch);
    const pendingGet = apiGet('/api/projects', { timeoutMs: 90_000 });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(sentInit().signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(69_999);
    expect(sentInit().signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pendingGet).toEqual({ ok: false, error: apiErrorWords.timeout, kind: 'timeout' });

    fetchMock.mockClear();
    const pendingSend = apiSend('POST', '/api/projects/p1/policy/confirm', undefined, { timeoutMs: 90_000 });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(sentInit().signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(70_000);
    expect(await pendingSend).toEqual({ ok: false, error: apiErrorWords.timeout, kind: 'timeout' });
  });

  it('turns HTTP 429 into kind budget with the plain line and server message', async () => {
    const serverMessage = 'Raise CIVIC_SPEND_LIMIT_USD in .env to continue.';
    fetchMock.mockResolvedValue(jsonResponse({ error: serverMessage }, 429));
    const result = await apiSend('POST', '/api/projects/p1/issues/CZ-001/ask', { question: 'Why?' });
    expect(result).toEqual({
      ok: false,
      kind: 'budget',
      error: `You've reached the AI spending limit for Civic Zero. ${serverMessage}`,
    });
  });

  it('turns HTTP 429 with no error field into kind budget with the plain line alone', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 429));
    const result = await apiGet('/api/spend');
    expect(result).toEqual({
      ok: false,
      kind: 'budget',
      error: "You've reached the AI spending limit for Civic Zero.",
    });
  });

  it("gives a plain message, and never throws, when a body can't be sent as JSON", async () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const unsendable = { ok: false, error: apiErrorWords.unsendable, kind: 'unsendable' };
    await expect(apiSend('POST', '/api/projects', circular)).resolves.toEqual(unsendable);
    await expect(apiSend('POST', '/api/projects', { count: 1n })).resolves.toEqual(unsendable);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('gives a plain message when the server cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const result = await apiGet('/api/projects');
    expect(result).toEqual({ ok: false, error: apiErrorWords.network, kind: 'network' });
  });
});
