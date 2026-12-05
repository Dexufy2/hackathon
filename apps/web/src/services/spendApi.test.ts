import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { getSpend } from './spendApi';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ spentUsd: 0.35, limitUsd: 10 }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('spendApi', () => {
  it('reads the spend so far and the limit', async () => {
    expect(await getSpend()).toEqual({ ok: true, data: { spentUsd: 0.35, limitUsd: 10 } });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${apiUrl}/api/spend`);
    expect(init?.method).toBe('GET');
  });
});
