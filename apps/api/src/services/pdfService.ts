import { extractText, getDocumentProxy } from 'unpdf';
import { fail, ok, type Result } from '@civic/core';
import { parseError } from '../utils/errorParser.js';

// Reads an uploaded PDF's text page by page with unpdf. Text PDFs only: a scan is refused before any AI call.

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MIN_VISIBLE_CHARS = 40;
const READ_TIMEOUT_MS = 20_000;
const PDF_SIGNATURE = '%PDF-';
const NOT_PDF = 'Please upload a PDF.';
const TOO_LARGE = 'This PDF is too large. The limit is 10 MB.';
const SCANNED = 'This PDF looks like a scan. Please upload a PDF with selectable text.';
const UNREADABLE = "This PDF couldn't be opened. Check that it isn't damaged or password-protected, then try again.";
const TOO_SLOW = 'Reading this PDF took too long. Try a smaller file.';

/** Tells whether the bytes start with the PDF signature, %PDF-. */
function hasPdfSignature(bytes: Uint8Array): boolean {
  return new TextDecoder().decode(bytes.subarray(0, PDF_SIGNATURE.length)) === PDF_SIGNATURE;
}

/** Extracts each page's text from a private copy of the bytes, then frees the document. */
async function readPages(bytes: Uint8Array): Promise<string[]> {
  // pdf.js may take over the buffer it is given; verbosity 0 keeps its font warnings out of the log.
  const pdf = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 });
  try {
    return (await extractText(pdf, { mergePages: false })).text;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** Waits for the work, or rejects with a TimeoutError after ms; the timer is always cleared. */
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

/** Counts the characters across all pages that are not whitespace. */
function countVisible(pages: string[]): number {
  return pages.join('').replace(/\s/g, '').length;
}

/** Reads a PDF's text page by page; refuses non-PDFs, files over 10 MB, scans and damaged files. Never throws. */
export async function extractPdfText(bytes: Uint8Array): Promise<Result<{ pages: string[] }>> {
  if (!hasPdfSignature(bytes)) return fail(NOT_PDF, 'not_pdf');
  if (bytes.byteLength > MAX_PDF_BYTES) return fail(TOO_LARGE, 'too_large');
  try {
    const pages = await withTimeout(readPages(bytes), READ_TIMEOUT_MS);
    return countVisible(pages) < MIN_VISIBLE_CHARS ? fail(SCANNED, 'scanned_pdf') : ok({ pages });
  } catch (cause) {
    return parseError(cause).kind === 'timeout' ? fail(TOO_SLOW, 'timeout') : fail(UNREADABLE, 'invalid_pdf');
  }
}
