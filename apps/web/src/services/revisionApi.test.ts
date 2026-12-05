import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { decideChange, retestVersion, startVersion } from './revisionApi';

const fetchMock = vi.fn<typeof fetch>();
const EDIT = { edits: [{ clauseId: '10', newText: 'Acknowledge in the app or at a counter.' }], intents: ['add_route' as const] };

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ jobId: 'j-1' }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('revisionApi', () => {
  it.each([
    ['startVersion', () => startVersion('p1', EDIT), '/api/projects/p1/versions', EDIT],
    ['retestVersion', () => retestVersion('p1', 2), '/api/projects/p1/versions/2/retest', undefined],
    [
      'decideChange', () => decideChange('p1', 0, { citizenId: 'H5', decision: 'approve' }), '/api/projects/p1/retests/0/decide',
      { citizenId: 'H5', decision: 'approve' },
    ],
  ] as const)('%s POSTs to its route', async (_name, call, path, body) => {
    expect(await call()).toEqual({ ok: true, data: { jobId: 'j-1' } });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${apiUrl}${path}`);
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(body === undefined ? undefined : JSON.stringify(body));
  });
});
