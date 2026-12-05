import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { findRunJob, getRun, startDiscovery, startTestRun } from './runApi';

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

describe('findRunJob', () => {
  it("asks for the project's running test and gives its job", async () => {
    expect(await findRunJob('p1')).toEqual({ ok: true, data: { jobId: 'j-1' } });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${apiUrl}/api/projects/p1/runs/current`);
    expect(init?.method).toBe('GET');
  });

  it('gives null when the API answers that no test is running', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'No test is running for this project.' }), { status: 404 }));
    expect(await findRunJob('p1')).toEqual({ ok: true, data: null });
  });

  it('fails on an answer that names no job, so a caller never follows a job without an id', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: 'p1' }), { status: 200 }));
    expect(await findRunJob('p1')).toMatchObject({ ok: false, kind: 'bad_response' });
  });

  it("fails when the API can't be asked, so a caller never mistakes that for no test running", async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await findRunJob('p1')).toMatchObject({ ok: false, kind: 'network' });
  });
});
