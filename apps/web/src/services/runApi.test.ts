import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { getRun, startDiscovery, startTestRun } from './runApi';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ jobId: 'j-1' }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('runApi', () => {
  it.each([
    ['startTestRun', () => startTestRun('p1'), 'POST', '/api/projects/p1/runs'],
    ['getRun', () => getRun('p1', 'r-1'), 'GET', '/api/projects/p1/runs/r-1'],
    ['startDiscovery', () => startDiscovery('p1', 2), 'POST', '/api/projects/p1/versions/2/discover'],
  ] as const)('%s calls its route with no body', async (_name, call, method, path) => {
    expect(await call()).toEqual({ ok: true, data: { jobId: 'j-1' } });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${apiUrl}${path}`);
    expect(init?.method).toBe(method);
    expect(init?.body).toBeUndefined();
  });
});
