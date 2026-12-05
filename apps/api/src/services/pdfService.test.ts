import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { splitClauses } from '@civic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { extractPdfText } from './pdfService.js';

/** Reads a fixture file from apps/api/fixtures. */
function readFixture(name: string): Promise<Buffer> {
  return readFile(fileURLToPath(new URL(`../../fixtures/${name}`, import.meta.url)));
}

describe('extractPdfText', () => {
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { logged = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { logged.mockRestore(); });

  it('refuses a scanned PDF before any AI call', async () => {
    const r = await extractPdfText(await readFixture('scanned.pdf'));
    expect(r).toEqual({ ok: false, error: 'This PDF looks like a scan. Please upload a PDF with selectable text.', kind: 'scanned_pdf' });
  });

  it('reads the SKAS policy page by page into clauses 1 to 13, with 8 to 13 on page 2', async () => {
    const r = await extractPdfText(await readFixture('skas-2026/policy.pdf'));
    if (!r.ok) throw new Error(r.error);
    expect(r.data.pages).toHaveLength(2);
    const clauses = splitClauses(r.data.pages);
    expect(clauses.map((c) => c.id)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13']);
    expect(clauses.filter((c) => c.page === 2).map((c) => c.id)).toEqual(['8', '9', '10', '11', '12', '13']);
  });

  it('refuses a file that is not a PDF', async () => {
    const r = await extractPdfText(new TextEncoder().encode('name,income\nAli,4200\n'));
    expect(r).toEqual({ ok: false, error: 'Please upload a PDF.', kind: 'not_pdf' });
  });

  it('refuses a PDF over 10 MB without reading it', async () => {
    const big = new Uint8Array(10 * 1024 * 1024 + 1);
    big.set(new TextEncoder().encode('%PDF-1.7\n'));
    const r = await extractPdfText(big);
    expect(r).toEqual({ ok: false, error: 'This PDF is too large. The limit is 10 MB.', kind: 'too_large' });
  });

  it('returns a failure, not a rejection, for a damaged PDF', async () => {
    const r = await extractPdfText(new TextEncoder().encode('%PDF-1.7\nthis is not really a pdf'));
    expect(r).toMatchObject({ ok: false, kind: 'invalid_pdf' });
  });
});
