import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@config/env';
import { answerQuestion, confirmReading, uploadPolicy } from './policyApi';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ jobId: 'j-1' }), { status: 200 }));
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

  it('confirms the reading with an empty POST', async () => {
    await confirmReading('p1');
    const [url, init] = sent();
    expect(url).toBe(`${apiUrl}/api/projects/p1/policy/confirm`);
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeUndefined();
  });
});
