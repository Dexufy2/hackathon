import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBundledFile } from './sampleFileApi';

describe('fetchBundledFile', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns a File when the response is ok and non-empty', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      blob: async () => new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    } as unknown as Response));
    const result = await fetchBundledFile('/samples/skas.pdf', 'skas.pdf', 'application/pdf');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toBeInstanceOf(File);
      expect(result.data.name).toBe('skas.pdf');
      expect(result.data.type).toBe('application/pdf');
      expect(result.data.size).toBeGreaterThan(0);
    }
  });

  it('returns fail when the response status is not ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })));
    const result = await fetchBundledFile('/samples/missing.pdf', 'missing.pdf', 'application/pdf');
    expect(result).toEqual({ ok: false, error: 'The file answered 404.' });
  });

  it('returns fail when the fetched blob is empty', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob([]) } as unknown as Response));
    const result = await fetchBundledFile('/samples/empty.pdf', 'empty.pdf', 'application/pdf');
    expect(result).toEqual({ ok: false, error: 'The file was empty.' });
  });

  it('returns fail when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    const result = await fetchBundledFile('/samples/skas.pdf', 'skas.pdf', 'application/pdf');
    expect(result).toEqual({ ok: false, error: 'The file could not be fetched.' });
  });
});
