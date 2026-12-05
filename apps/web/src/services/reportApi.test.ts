import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { getReport, startReport } from './reportApi';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ sections: [], stale: false }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('reportApi', () => {
  it.each([
    ['getReport', () => getReport('p1'), 'GET'],
    ['startReport', () => startReport('p1'), 'POST'],
  ] as const)('%s calls the report route', async (_name, call, method) => {
    expect(await call()).toEqual({ ok: true, data: { sections: [], stale: false } });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${apiUrl}/api/projects/p1/report`);
    expect(init?.method).toBe(method);
    expect(init?.body).toBeUndefined();
  });
});
