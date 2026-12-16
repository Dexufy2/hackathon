import { PDFDocument } from 'pdf-lib';
import { extractText, getDocumentProxy, getResolvedPDFJS } from 'unpdf';
import { z } from 'zod';
import { fail, ok, type AiCall, type Result } from '@civic/core';
import { config } from '../config/env.js';
import { parseError } from '../utils/errorParser.js';
import { callForJson } from './bedrockService.js';
import type { JobListener } from './jobService.js';
import {
  cleanExtractedPages,
  countVisibleChars,
  extractImagesFromOperatorList,
  prioritizeVisionPages,
  triagePdfPages,
  type PdfPageInspection,
  type PdfTextSpan,
} from './pdfTriage.js';

// Tiered PDF reader:
// 1. Fast local extraction with unpdf + deterministic noise/header/footer/TOC stripping (zero AI cost).
// 2. Per-page triage for scanned/low-text pages, large unique images, or garbled multi-column tables.
// 3. Targeted Claude Haiku 4.5 vision fallback ONLY for flagged pages, sliced with pdf-lib in batches of 3.

// 10 MB, for large scanned PDFs on a local run. The hosted web app stops any upload over 4 MiB before it is sent, because
// the deployed Lambda takes a 6 MB request and the file arrives base64-encoded.
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_VISION_PAGES = 24;
export const VISION_BATCH_SIZE = 3;
export const VISION_MAX_TOKENS = 8192;

const MIN_VISIBLE_CHARS = 40;
const READ_TIMEOUT_MS = 20_000;
const PDF_SIGNATURE = '%PDF-';

const NOT_PDF = 'Please upload a PDF.';
const TOO_LARGE = 'This PDF is too large. The limit is 10 MB.';
const EMPTY_PDF = 'This PDF has no readable text. Please upload a policy document with text or legible scans.';
const UNREADABLE = "This PDF couldn't be opened. Check that it isn't damaged or password-protected, then try again.";
const TOO_SLOW = 'Reading this PDF took too long. Try a smaller file.';

export interface PdfExtractOptions {
  name?: string;
  emit?: JobListener;
  /** Called once per billed Haiku vision attempt (both succeeded calls and failed billed attempts). */
  onSpend?: (call: AiCall) => void;
}

export interface PdfExtractResult {
  pages: string[];
  visionPages: number[];
  skippedVisionPages: number[];
  calls: AiCall[];
}

const VisionTranscriptionSchema = z.object({
  pages: z.array(
    z.object({
      pageNumber: z.number().int().min(1),
      content: z.string(),
    }),
  ),
});

const VISION_SYSTEM = `You transcribe pages from a government policy PDF verbatim for an automated policy analysis pipeline.

Rules:
1. Transcribe every attached page completely and accurately in its original language (Bahasa Melayu or English). Never translate or paraphrase clause text.
2. Preserve headings, clause/section numbering (e.g. 1., 1.1, Bahagian A, Jadual 1, Lampiran A), and bullet/numbered lists.
3. Convert every table into a clean GitHub-flavored Markdown pipe table (| col1 | col2 |\\n| --- | --- |\\n| val1 | val2 |) with no broken rows.
4. For flowcharts, process diagrams, or informative charts/images, include a concise description in square brackets like [Diagram: ...]. Ignore decorative logos, crests, stamps, or watermarks.
5. Omit repeated page headers, footers, and standalone page numbers.
6. Return one entry per attached page using the exact original document pageNumber requested in the prompt. Answer only by calling the tool.`;

/** Tells whether the bytes start with the PDF signature, %PDF-. */
export function hasPdfSignature(bytes: Uint8Array): boolean {
  return bytes.byteLength >= PDF_SIGNATURE.length &&
    new TextDecoder().decode(bytes.subarray(0, PDF_SIGNATURE.length)) === PDF_SIGNATURE;
}

/** Extracts positioned text spans from a pdf.js getTextContent() result. */
function readTextSpans(items: unknown[]): PdfTextSpan[] {
  const spans: PdfTextSpan[] = [];
  for (const item of items) {
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as { str?: unknown; transform?: unknown; width?: unknown; height?: unknown };
    if (typeof rec.str !== 'string' || !Array.isArray(rec.transform) || rec.transform.length < 6) continue;
    const x = Number(rec.transform[4]);
    const y = Number(rec.transform[5]);
    const width = typeof rec.width === 'number' && Number.isFinite(rec.width) ? rec.width : 0;
    const height = typeof rec.height === 'number' && Number.isFinite(rec.height) ? rec.height : 0;
    if (Number.isFinite(x) && Number.isFinite(y)) {
      spans.push({ text: rec.str, x, y, width, height });
    }
  }
  return spans;
}

interface LocalInspection {
  rawPages: string[];
  cleanedPages: string[];
  inspections: PdfPageInspection[];
}

/** Extracts page text, operator-list image boxes, and text spans locally via unpdf, then frees the document. */
async function inspectLocally(bytes: Uint8Array): Promise<LocalInspection> {
  // pdf.js may detach the buffer it is given; pass a private copy with verbosity 0.
  const pdf = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 });
  try {
    const extracted = await extractText(pdf, { mergePages: false });
    const rawPages = extracted.text;
    const cleaned = cleanExtractedPages(rawPages);
    const tocSet = new Set(cleaned.tocPages);
    const pdfjs = await getResolvedPDFJS();
    const ops = pdfjs.OPS;

    const inspections: PdfPageInspection[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const opList = await page.getOperatorList();
      const images = extractImagesFromOperatorList(opList, ops, viewport.width, viewport.height);
      const textContent = await page.getTextContent();
      const textSpans = readTextSpans(textContent.items as unknown[]);

      inspections.push({
        pageNumber,
        rawText: rawPages[pageNumber - 1] ?? '',
        cleanedText: cleaned.pages[pageNumber - 1] ?? '',
        isToc: tocSet.has(pageNumber),
        pageWidth: viewport.width,
        pageHeight: viewport.height,
        images,
        textSpans,
      });
    }

    return { rawPages, cleanedPages: cleaned.pages, inspections };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** Waits for work or rejects with TimeoutError after ms; the timer is always cleared. */
async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error(`PDF reading took over ${ms} ms`), { name: 'TimeoutError' })), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Slices a list of 1-based page numbers into batches of at most VISION_BATCH_SIZE. */
function batchPageNumbers(pages: number[]): number[][] {
  const batches: number[][] = [];
  for (let i = 0; i < pages.length; i += VISION_BATCH_SIZE) {
    batches.push(pages.slice(i, i + VISION_BATCH_SIZE));
  }
  return batches;
}

/** Builds the transcription prompt mapping attached batch page positions to original document page numbers. */
function buildVisionPrompt(batch: number[]): string {
  const mapping = batch.map((origPage, idx) => `- Attached page ${idx + 1} -> pageNumber ${origPage}`).join('\n');
  return `Transcribe all ${batch.length} attached PDF ${batch.length === 1 ? 'page' : 'pages'} verbatim.\nUse these exact original document page numbers in your response:\n${mapping}`;
}

/** Maps Haiku transcription entries back to original 1-based page numbers, tolerating batch-relative numbering. */
function mapBatchTranscriptions(
  batch: number[],
  returned: Array<{ pageNumber: number; content: string }>,
): Map<number, string> {
  const mapped = new Map<number, string>();
  const batchSet = new Set(batch);
  const allMatchOriginal = returned.length > 0 && returned.every((p) => batchSet.has(p.pageNumber));

  if (allMatchOriginal) {
    for (const entry of returned) mapped.set(entry.pageNumber, entry.content.trim());
    return mapped;
  }

  for (let i = 0; i < returned.length; i += 1) {
    const entry = returned[i]!;
    if (batchSet.has(entry.pageNumber)) {
      mapped.set(entry.pageNumber, entry.content.trim());
    } else if (entry.pageNumber >= 1 && entry.pageNumber <= batch.length) {
      mapped.set(batch[entry.pageNumber - 1]!, entry.content.trim());
    } else if (i < batch.length) {
      mapped.set(batch[i]!, entry.content.trim());
    }
  }
  return mapped;
}

/** Slices only the specified 1-based pages from a loaded PDFDocument into a new PDF buffer. */
async function slicePdfPages(source: PDFDocument, pageNumbers: number[]): Promise<Uint8Array> {
  const target = await PDFDocument.create();
  const indices = pageNumbers.map((p) => p - 1);
  const copied = await target.copyPages(source, indices);
  for (const page of copied) target.addPage(page);
  return target.save();
}

/** Transcribes flagged PDF pages in batches of 3 via Claude Haiku 4.5 Converse document blocks, splitting on max_tokens. */
async function transcribeFlaggedPages(
  bytes: Uint8Array,
  flaggedPages: number[],
  options?: PdfExtractOptions,
): Promise<Result<{ byPage: Map<number, string>; calls: AiCall[] }>> {
  let sourceDoc: PDFDocument;
  try {
    sourceDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  } catch {
    return fail(UNREADABLE, 'invalid_pdf');
  }

  const batches = batchPageNumbers(flaggedPages);
  const baseName = options?.name ?? 'policy';
  const byPage = new Map<number, string>();
  const calls: AiCall[] = [];
  let failure: Result<never> | undefined;
  let next = 0;

  const transcribeBatch = async (batch: number[]): Promise<Result<void>> => {
    let batchBytes: Uint8Array;
    try {
      batchBytes = await slicePdfPages(sourceDoc, batch);
    } catch {
      return fail(UNREADABLE, 'invalid_pdf');
    }

    const label =
      batch.length === 1
        ? `${baseName} page ${batch[0]}`
        : `${baseName} pages ${batch[0]}-${batch[batch.length - 1]}`;

    const result = await callForJson({
      purpose: 'pdf page transcription',
      tier: 'fast',
      system: VISION_SYSTEM,
      prompt: buildVisionPrompt(batch),
      schema: VisionTranscriptionSchema,
      toolName: 'record_page_transcriptions',
      maxTokens: VISION_MAX_TOKENS,
      document: {
        name: label,
        format: 'pdf',
        bytes: batchBytes,
        pageCount: batch.length,
      },
      onSpend: options?.onSpend,
    });

    if (!result.ok) {
      if (result.kind === 'max_tokens') {
        if (batch.length > 1) {
          const mid = Math.ceil(batch.length / 2);
          options?.emit?.({
            type: 'progress',
            message: `AI vision output limit reached on ${batch.length} pages; splitting into smaller batches.`,
          });
          const leftResult = await transcribeBatch(batch.slice(0, mid));
          if (!leftResult.ok) return leftResult;
          return transcribeBatch(batch.slice(mid));
        }

        // Single-page max_tokens: leave byPage unset so the merge step falls back to local text.
        console.warn(`[civic-zero] AI vision output limit reached on page ${batch[0]}; falling back to locally extracted text.`);
        options?.emit?.({
          type: 'progress',
          message: `AI vision output limit reached on page ${batch[0]}; falling back to locally extracted text.`,
        });
        return ok(undefined);
      }
      return result;
    }

    calls.push(result.data.call);
    options?.onSpend?.(result.data.call);
    const batchMap = mapBatchTranscriptions(batch, result.data.data.pages);
    for (const [pageNum, content] of batchMap) byPage.set(pageNum, content);

    options?.emit?.({
      type: 'progress',
      message: `Transcribed ${batch.length} visual ${batch.length === 1 ? 'page' : 'pages'} with AI vision.`,
    });
    return ok(undefined);
  };

  const worker = async (): Promise<void> => {
    while (next < batches.length && !failure) {
      const batch = batches[next++]!;
      const res = await transcribeBatch(batch);
      if (!res.ok) {
        failure ??= res;
        return;
      }
    }
  };

  const concurrency = Math.min(config.aiConcurrency, batches.length);
  await Promise.all(Array.from({ length: concurrency }, worker));
  if (failure) return failure;
  return ok({ byPage, calls });
}

/** Reads a PDF using local-first extraction + deterministic noise stripping + targeted Haiku vision fallback. Never throws. */
export async function extractPdfText(
  bytes: Uint8Array,
  options?: PdfExtractOptions,
): Promise<Result<PdfExtractResult>> {
  if (!hasPdfSignature(bytes)) return fail(NOT_PDF, 'not_pdf');
  if (bytes.byteLength > MAX_PDF_BYTES) return fail(TOO_LARGE, 'too_large');

  let local: LocalInspection;
  try {
    local = await withTimeout(inspectLocally(bytes), READ_TIMEOUT_MS);
  } catch (cause) {
    return parseError(cause).kind === 'timeout' ? fail(TOO_SLOW, 'timeout') : fail(UNREADABLE, 'invalid_pdf');
  }

  const triage = triagePdfPages(local.inspections);

  if (triage.flaggedPages.length === 0) {
    const visible = countVisibleChars(local.cleanedPages.join(''));
    if (visible < MIN_VISIBLE_CHARS) return fail(EMPTY_PDF, 'empty_document');
    return ok({ pages: local.cleanedPages, visionPages: [], skippedVisionPages: [], calls: [] });
  }

  const { selectedPages, skippedPages } = prioritizeVisionPages(
    local.inspections,
    triage,
    MAX_VISION_PAGES,
  );

  if (skippedPages.length > 0) {
    const capMessage = `Capped AI vision to ${selectedPages.length} of ${triage.flaggedPages.length} flagged pages (prioritized by lowest text density and table complexity); remaining ${skippedPages.length} pages use local text.`;
    console.info(`[pdfService] ${capMessage}`);
    options?.emit?.({ type: 'progress', message: capMessage });
  } else {
    options?.emit?.({
      type: 'progress',
      message: `Using AI vision on ${selectedPages.length} of ${local.cleanedPages.length} ${selectedPages.length === 1 ? 'page' : 'pages'} with scans, images, or complex tables.`,
    });
  }

  const vision = await transcribeFlaggedPages(bytes, selectedPages, options);
  if (!vision.ok) return vision;

  // Merge locally-extracted cleaned pages with Haiku transcriptions in exact 1-based page order.
  const merged = local.cleanedPages.map((localText, idx) => {
    const pageNumber = idx + 1;
    if (!vision.data.byPage.has(pageNumber)) return localText;
    const transcribed = vision.data.byPage.get(pageNumber) ?? '';
    return transcribed !== '' ? transcribed : localText;
  });

  if (countVisibleChars(merged.join('')) < MIN_VISIBLE_CHARS) {
    return fail(EMPTY_PDF, 'empty_document');
  }

  return ok({
    pages: merged,
    visionPages: selectedPages,
    skippedVisionPages: skippedPages,
    calls: vision.data.calls,
  });
}
