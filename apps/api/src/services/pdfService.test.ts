import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { splitClauses, type AiCall } from '@civic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../config/env.js';
import { setSendForTests } from './bedrockService.js';
import { extractPdfText, MAX_PDF_BYTES, MAX_VISION_PAGES, VISION_BATCH_SIZE, VISION_MAX_TOKENS } from './pdfService.js';

// Tiny valid 1x1 solid PNG (67 bytes) for embedding into hybrid test PDFs.
const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** Reads a fixture file from apps/api/fixtures. */
function readFixture(name: string): Promise<Buffer> {
  return readFile(fileURLToPath(new URL(`../../fixtures/${name}`, import.meta.url)));
}

/** Builds a Bedrock Converse tool reply for record_page_transcriptions. */
function visionReply(pages: Array<{ pageNumber: number; content: string }>): ConverseCommandOutput {
  return {
    output: {
      message: {
        role: 'assistant',
        content: [{ toolUse: { toolUseId: 't-vis', name: 'record_page_transcriptions', input: { pages } as never } }],
      },
    },
    stopReason: 'tool_use',
    usage: { inputTokens: 1500, outputTokens: 300, totalTokens: 1800 },
    metrics: { latencyMs: 12 },
    $metadata: {},
  };
}

/** Builds a hybrid 3-page PDF: page 1 digital text, page 2 large unique image, page 3 digital text. */
async function buildHybridPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const png = await doc.embedPng(ONE_PX_PNG);

  const p1 = doc.addPage([595, 842]);
  p1.drawText('1. Eligibility covers Sarawakian households earning RM5,000 or below per month under SKAS 2026.', { x: 50, y: 760, size: 11, font });

  const p2 = doc.addPage([595, 842]);
  p2.drawText('2. Refer to the eligibility flowchart below for household payment tiers and application routes.', { x: 50, y: 760, size: 11, font });
  p2.drawImage(png, { x: 60, y: 200, width: 450, height: 350 });

  const p3 = doc.addPage([595, 842]);
  p3.drawText('3. Recipients must acknowledge their claim request once via the S Pay Global app before mid-December.', { x: 50, y: 760, size: 11, font });

  return doc.save();
}

/** Builds a PDF with N scanned-looking blank/image pages for batching and cap tests. */
async function buildScannedPagesPdf(count: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const png = await doc.embedPng(ONE_PX_PNG);
  for (let i = 0; i < count; i += 1) {
    const page = doc.addPage([595, 842]);
    page.drawImage(png, { x: 20, y: 20, width: 550, height: 800 });
  }
  return doc.save();
}

describe('extractPdfText', () => {
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { logged = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); logged.mockRestore(); });

  it('reads the digital SKAS policy locally into clauses 1 to 13 with zero Haiku vision calls', async () => {
    const send = vi.fn();
    setSendForTests(send);
    const r = await extractPdfText(await readFixture('skas-2026/policy.pdf'), { name: 'policy.pdf' });
    if (!r.ok) throw new Error(r.error);
    expect(send).not.toHaveBeenCalled();
    expect(r.data.visionPages).toEqual([]);
    expect(r.data.skippedVisionPages).toEqual([]);
    expect(r.data.calls).toEqual([]);
    expect(r.data.pages).toHaveLength(2);
    const clauses = splitClauses(r.data.pages);
    expect(clauses.map((c) => c.id)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13']);
    expect(clauses.filter((c) => c.page === 2).map((c) => c.id)).toEqual(['8', '9', '10', '11', '12', '13']);
  });

  it('transcribes fixtures/scanned.pdf via Claude Haiku 4.5 vision fallback and records spend', async () => {
    const send = vi.fn().mockResolvedValue(
      visionReply([{ pageNumber: 1, content: '1. Scanned policy: households earning below RM4,500 receive RM900.' }]),
    );
    const onSpend = vi.fn<(call: AiCall) => void>();
    setSendForTests(send);

    const r = await extractPdfText(await readFixture('scanned.pdf'), { name: 'scanned.pdf', onSpend });
    if (!r.ok) throw new Error(r.error);

    expect(send).toHaveBeenCalledTimes(1);
    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(VISION_BATCH_SIZE).toBe(3);
    expect(VISION_MAX_TOKENS).toBe(8192);
    expect(input.modelId).toBe(config.models.fast);
    expect(input.inferenceConfig?.maxTokens).toBe(8192);
    expect(input.messages?.[0]?.content?.[0]).toMatchObject({
      document: { format: 'pdf', source: { bytes: expect.any(Uint8Array) } },
    });
    expect(r.data.visionPages).toEqual([1]);
    expect(r.data.pages).toEqual(['1. Scanned policy: households earning below RM4,500 receive RM900.']);
    expect(r.data.calls).toHaveLength(1);
    expect(r.data.calls[0]?.purpose).toBe('pdf page transcription');
    expect(onSpend).toHaveBeenCalledTimes(1);
  });

  it('slices ONLY flagged pages with pdf-lib in a hybrid PDF and merges back in exact 1-based page order', async () => {
    const hybridBytes = await buildHybridPdf();
    const send = vi.fn().mockResolvedValue(
      visionReply([
        {
          pageNumber: 2,
          content: '2. Eligibility flowchart.\n[Diagram: Households earning <= RM5,000 receive RM1,100 via S Pay Global.]',
        },
      ]),
    );
    setSendForTests(send);

    const r = await extractPdfText(hybridBytes, { name: 'hybrid.pdf' });
    if (!r.ok) throw new Error(r.error);

    expect(r.data.visionPages).toEqual([2]);
    expect(send).toHaveBeenCalledTimes(1);

    // Inspect the actual sliced PDF bytes sent to Bedrock: must contain ONLY 1 page (page 2).
    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    const sentBytes = input.messages?.[0]?.content?.[0]?.document?.source?.bytes as Uint8Array;
    const slicedDoc = await PDFDocument.load(sentBytes);
    expect(slicedDoc.getPageCount()).toBe(1);

    // Pages 1 and 3 stay locally extracted; page 2 has Haiku's transcription in exact original order.
    expect(r.data.pages).toHaveLength(3);
    expect(r.data.pages[0]).toContain('1. Eligibility covers Sarawakian households');
    expect(r.data.pages[1]).toContain('[Diagram: Households earning <= RM5,000 receive RM1,100 via S Pay Global.]');
    expect(r.data.pages[2]).toContain('3. Recipients must acknowledge their claim request');
  });

  it('batches flagged vision pages into groups of 3 using pdf-lib', async () => {
    const scanned10 = await buildScannedPagesPdf(10);
    const batchPageCounts: number[] = [];
    const send = vi.fn(async (input: ConverseCommandInput) => {
      const sentBytes = input.messages?.[0]?.content?.[0]?.document?.source?.bytes as Uint8Array;
      const sliced = await PDFDocument.load(sentBytes);
      batchPageCounts.push(sliced.getPageCount());
      const prompt = input.messages?.[0]?.content?.[1]?.text ?? '';
      const matches = [...prompt.matchAll(/pageNumber (\d+)/g)].map((m) => Number(m[1]));
      return visionReply(matches.map((n) => ({ pageNumber: n, content: `${n}. Transcribed clause for scanned page ${n}.` })));
    });
    setSendForTests(send);

    const r = await extractPdfText(scanned10, { name: 'ten-scans.pdf' });
    if (!r.ok) throw new Error(r.error);

    expect(send).toHaveBeenCalledTimes(4);
    expect(batchPageCounts.sort((a, b) => b - a)).toEqual([3, 3, 3, 1]);
    expect(r.data.pages).toHaveLength(10);
    expect(r.data.pages[0]).toBe('1. Transcribed clause for scanned page 1.');
    expect(r.data.pages[9]).toBe('10. Transcribed clause for scanned page 10.');
  });

  it('caps vision to MAX_VISION_PAGES (24) prioritized pages on a 36-flagged-page hybrid PDF and keeps local text for skipped pages', async () => {
    expect(MAX_VISION_PAGES).toBe(24);

    // Build a 36-page hybrid PDF:
    // - Pages 1..16: digital text + unique-sized large image (varying areaRatio 0.16..0.38 -> large_unique_image)
    // - Pages 17..36: scanned image pages with no text (20 pages -> scanned_or_low_text, highest priority)
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const png = await doc.embedPng(ONE_PX_PNG);

    for (let i = 1; i <= 16; i += 1) {
      const page = doc.addPage([595, 842]);
      page.drawText(
        `${i}. Local digital clause for page ${i}: Sarawakian households earning RM5,000 or below qualify for annual cash assistance under SKAS 2026.`,
        { x: 50, y: 760, size: 11, font },
      );
      // Embed per page so each image gets a distinct XObject key and unique geometric signature.
      const uniquePng = await doc.embedPng(ONE_PX_PNG);
      const w = 260 + i * 10;
      const h = 240 + i * 12;
      page.drawImage(uniquePng, { x: 40 + i, y: 150, width: w, height: h });
    }
    for (let i = 17; i <= 36; i += 1) {
      const page = doc.addPage([595, 842]);
      page.drawImage(png, { x: 20, y: 20, width: 550, height: 800 });
    }
    const hybridBytes = await doc.save();

    const slicedBatchCounts: number[] = [];
    const send = vi.fn(async (input: ConverseCommandInput) => {
      const sentBytes = input.messages?.[0]?.content?.[0]?.document?.source?.bytes as Uint8Array;
      const sliced = await PDFDocument.load(sentBytes);
      slicedBatchCounts.push(sliced.getPageCount());
      const prompt = input.messages?.[0]?.content?.[1]?.text ?? '';
      const matches = [...prompt.matchAll(/pageNumber (\d+)/g)].map((m) => Number(m[1]));
      return visionReply(matches.map((n) => ({ pageNumber: n, content: `${n}. Vision transcribed page ${n}.` })));
    });
    setSendForTests(send);

    const events: string[] = [];
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    try {
      const r = await extractPdfText(hybridBytes, {
        name: 'large-hybrid.pdf',
        emit: (e) => {
          if (e.type === 'progress') events.push(e.message);
        },
      });
      if (!r.ok) throw new Error(r.error);

      // Strictly 24 pages sent to vision (20 scanned pages 17..36 + top 4 largest unique images 13..16)
      expect(r.data.visionPages).toEqual([
        13, 14, 15, 16,
        17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36,
      ]);
      expect(r.data.skippedVisionPages).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      expect(send).toHaveBeenCalledTimes(8);
      expect(slicedBatchCounts).toEqual([3, 3, 3, 3, 3, 3, 3, 3]);

      // Overflow pages 1..12 keep their local extracted text in exact page order
      expect(r.data.pages).toHaveLength(36);
      expect(r.data.pages[0]).toContain('1. Local digital clause for page 1');
      expect(r.data.pages[11]).toContain('12. Local digital clause for page 12');
      // Selected pages 13..36 use Haiku transcriptions
      expect(r.data.pages[12]).toBe('13. Vision transcribed page 13.');
      expect(r.data.pages[35]).toBe('36. Vision transcribed page 36.');

      expect(events.some((m) => m.includes('Capped AI vision to 24 of 36 flagged pages'))).toBe(true);
      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('Capped AI vision to 24 of 36 flagged pages'));
    } finally {
      infoSpy.mockRestore();
    }
  });

  it('fails cleanly with empty_document when Haiku returns empty text for a blank PDF', async () => {
    setSendForTests(vi.fn().mockResolvedValue(visionReply([{ pageNumber: 1, content: '   ' }])));
    const r = await extractPdfText(await readFixture('scanned.pdf'), { name: 'blank.pdf' });
    expect(r).toMatchObject({ ok: false, kind: 'empty_document' });
  });

  it('refuses a file that is not a PDF', async () => {
    const r = await extractPdfText(new TextEncoder().encode('name,income\nAli,4200\n'));
    expect(r).toEqual({ ok: false, error: 'Please upload a PDF.', kind: 'not_pdf' });
  });

  it('refuses a PDF over 10 MB without reading it', async () => {
    expect(MAX_PDF_BYTES).toBe(10 * 1024 * 1024);
    const big = new Uint8Array(10 * 1024 * 1024 + 1);
    big.set(new TextEncoder().encode('%PDF-1.7\n'));
    const r = await extractPdfText(big);
    expect(r).toEqual({ ok: false, error: 'This PDF is too large. The limit is 10 MB.', kind: 'too_large' });
  });

  it('splits a vision batch in half recursively on max_tokens and merges all pages in order', async () => {
    const scanned3 = await buildScannedPagesPdf(3);
    const batchPageCounts: number[] = [];
    const send = vi.fn(async (input: ConverseCommandInput) => {
      const sentBytes = input.messages?.[0]?.content?.[0]?.document?.source?.bytes as Uint8Array;
      const sliced = await PDFDocument.load(sentBytes);
      const count = sliced.getPageCount();
      batchPageCounts.push(count);
      if (count === 3) {
        return {
          output: { message: { role: 'assistant', content: [] } },
          stopReason: 'max_tokens',
          usage: { inputTokens: 1500, outputTokens: 8192, totalTokens: 9692 },
          metrics: { latencyMs: 12 },
          $metadata: {},
        } satisfies ConverseCommandOutput;
      }
      const prompt = input.messages?.[0]?.content?.[1]?.text ?? '';
      const matches = [...prompt.matchAll(/pageNumber (\d+)/g)].map((m) => Number(m[1]));
      return visionReply(matches.map((n) => ({ pageNumber: n, content: `${n}. Split vision page ${n}.` })));
    });
    setSendForTests(send);

    const events: string[] = [];
    const r = await extractPdfText(scanned3, {
      name: 'split-vision.pdf',
      emit: (e) => { if (e.type === 'progress') events.push(e.message); },
    });
    if (!r.ok) throw new Error(r.error);

    expect(batchPageCounts).toEqual([3, 2, 1]);
    expect(r.data.pages).toEqual([
      '1. Split vision page 1.',
      '2. Split vision page 2.',
      '3. Split vision page 3.',
    ]);
    expect(events.some((m) => m.includes('AI vision output limit reached on 3 pages; splitting into smaller batches.'))).toBe(true);
  });

  it('falls back to locally extracted text when a single-page vision batch hits max_tokens', async () => {
    const hybridBytes = await buildHybridPdf();
    const send = vi.fn().mockResolvedValue({
      output: { message: { role: 'assistant', content: [] } },
      stopReason: 'max_tokens',
      usage: { inputTokens: 1500, outputTokens: 8192, totalTokens: 9692 },
      metrics: { latencyMs: 12 },
      $metadata: {},
    } satisfies ConverseCommandOutput);
    setSendForTests(send);

    const events: string[] = [];
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const r = await extractPdfText(hybridBytes, {
        name: 'hybrid-max-tokens.pdf',
        emit: (e) => { if (e.type === 'progress') events.push(e.message); },
      });
      if (!r.ok) throw new Error(r.error);

      expect(send).toHaveBeenCalledTimes(1);
      expect(r.data.pages).toHaveLength(3);
      expect(r.data.pages[1]).toContain('2. Refer to the eligibility flowchart below');
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('AI vision output limit reached on page 2; falling back to locally extracted text.'));
      expect(events.some((m) => m.includes('AI vision output limit reached on page 2; falling back to locally extracted text.'))).toBe(true);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('returns a failure, not a rejection, for a damaged PDF', async () => {
    const r = await extractPdfText(new TextEncoder().encode('%PDF-1.7\nthis is not really a pdf'));
    expect(r).toMatchObject({ ok: false, kind: 'invalid_pdf' });
  });
});
