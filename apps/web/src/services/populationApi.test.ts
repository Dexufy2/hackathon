import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { checkPrivateColumns, choosePublicStates, getDataPack, mapPrivateColumns, uploadPopulationCsv } from './populationApi';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ states: [] }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

/** Reads the url and init object of the only fetch call. */
function sent(): [unknown, RequestInit | undefined] {
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  return [url, init];
}

describe('populationApi', () => {
  it('sends the picked states as a PUT', async () => {
    expect(await choosePublicStates('p1', ['SWK', 'SBH'])).toEqual({ ok: true, data: { states: [] } });
    const [url, init] = sent();
    expect(url).toBe(`${apiUrl}/api/projects/p1/population/public`);
    expect(init?.method).toBe('PUT');
    expect(init?.body).toBe(JSON.stringify({ states: ['SWK', 'SBH'] }));
  });

  it('uploads the CSV as the form field "file"', async () => {
    const csv = new File(['income,age\n1200,67'], 'households.csv', { type: 'text/csv' });
    await uploadPopulationCsv('p1', csv);
    const [url, init] = sent();
    expect(url).toBe(`${apiUrl}/api/projects/p1/population/csv`);
    expect(init?.method).toBe('POST');
    expect((init?.body as FormData).get('file')).toBe(csv);
  });

  it('sends the column mapping as a PUT', async () => {
    await mapPrivateColumns('p1', { income: 'monthlyIncome' });
    const [url, init] = sent();
    expect(url).toBe(`${apiUrl}/api/projects/p1/population/private`);
    expect(init?.method).toBe('PUT');
    expect(init?.body).toBe(JSON.stringify({ mapping: { income: 'monthlyIncome' } }));
  });

  it('sends a column mapping to check, which saves nothing, as a POST', async () => {
    await checkPrivateColumns('p1', { income: 'householdIncome' });
    const [url, init] = sent();
    expect(url).toBe(`${apiUrl}/api/projects/p1/population/private/check`);
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ mapping: { income: 'householdIncome' } }));
  });

  it('reads the data pack', async () => {
    await getDataPack();
    const [url, init] = sent();
    expect(url).toBe(`${apiUrl}/api/datapack`);
    expect(init?.method).toBe('GET');
  });
});
