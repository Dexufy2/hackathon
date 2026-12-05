import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { createExampleProject, createProject, getProject, listProjects } from './projectApi';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ id: 'p1' }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('projectApi', () => {
  it.each([
    ['createProject', () => createProject('SKAS 2026'), 'POST', '/api/projects', { name: 'SKAS 2026' }],
    ['createExampleProject', () => createExampleProject(), 'POST', '/api/projects/example', undefined],
    ['listProjects', () => listProjects(), 'GET', '/api/projects', undefined],
    ['getProject', () => getProject('p 1'), 'GET', '/api/projects/p%201', undefined],
  ] as const)('%s calls its route and returns the answer as a Result', async (_name, call, method, path, body) => {
    expect(await call()).toEqual({ ok: true, data: { id: 'p1' } });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${apiUrl}${path}`);
    expect(init?.method).toBe(method);
    expect(init?.body).toBe(body === undefined ? undefined : JSON.stringify(body));
  });
});
