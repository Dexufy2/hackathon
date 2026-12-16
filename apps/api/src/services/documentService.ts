import { fail, ok, type AiCall, type Result } from '@civic/core';
import { extractDocxText, hasZipSignature, MAX_DOCX_BYTES } from './docxService.js';
import { screenWithGuardrail } from './guardrailService.js';
import type { JobListener } from './jobService.js';
import { extractPdfText, hasPdfSignature, MAX_PDF_BYTES } from './pdfService.js';

// Unified policy document validation and ingestion across .pdf, .docx, .txt, and .md uploads.

export type PolicyFileFormat = 'pdf' | 'docx' | 'txt' | 'md';

export interface PolicyUpload {
  name: string;
  bytes: Uint8Array;
}

export interface IngestOptions {
  emit?: JobListener;
  /** Called once per billed AI call made during ingestion (e.g. Haiku PDF vision fallback). */
  onSpend?: (call: AiCall) => void;
}

export interface IngestResult {
  pages: string[];
  format: PolicyFileFormat;
  visionPages: number[];
  skippedVisionPages: number[];
  calls: AiCall[];
}

// 4 MB like Word: the deployed Lambda takes a 6 MB request, and the upload arrives base64-encoded.
export const MAX_TEXT_BYTES = 4 * 1024 * 1024;
// Real policies run 3,000 to 40,000 characters; anything far past that is not one policy, and would waste a reading run.
export const MAX_POLICY_CHARS = 300_000;
const MIN_VISIBLE_CHARS = 40;

const UNSUPPORTED_FILE = 'Unsupported file type. Please upload a PDF (.pdf), Word (.docx), text (.txt), or Markdown (.md) file.';
const NOT_PDF = 'Please upload a PDF.';
const PDF_TOO_LARGE = 'This PDF is too large. The limit is 4 MB.';
const DOCX_TOO_LARGE = 'This document is too large. The limit is 4 MB.';
const TEXT_TOO_LARGE = 'This text file is too large. The limit is 4 MB.';
const TOO_MUCH_TEXT = 'This document has too much text to read. The limit is 300,000 characters, far more than a policy needs. Upload the policy on its own.';
const INVALID_DOCX = "This Word document couldn't be opened. Check that it is a valid, unencrypted .docx file and try again.";
const INVALID_TEXT = 'This file is not valid UTF-8 text. Please save it as plain UTF-8 text and try again.';
const EMPTY_TEXT = 'This document has too little readable text. Please upload a policy document with policy text.';

/** Resolves a supported policy format from a filename extension. */
export function detectPolicyFormat(name: string): PolicyFileFormat | undefined {
  const lower = name.trim().toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.txt')) return 'txt';
  if (lower.endsWith('.md')) return 'md';
  return undefined;
}

/** Decodes strict UTF-8 text, rejecting null bytes and invalid byte sequences. */
function decodeStrictUtf8(bytes: Uint8Array): Result<string> {
  if (bytes.includes(0)) return fail(INVALID_TEXT, 'invalid_text');
  try {
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return ok(raw.replace(/^\uFEFF/, ''));
  } catch {
    return fail(INVALID_TEXT, 'invalid_text');
  }
}

/** Fast, synchronous upload validation safe to run inside HTTP handlers (no AI calls). */
export function validatePolicyUpload(name: string, bytes: Uint8Array): Result<{ format: PolicyFileFormat }> {
  const format = detectPolicyFormat(name);
  if (!format) return fail(UNSUPPORTED_FILE, 'unsupported_file');

  if (format === 'pdf') {
    if (bytes.byteLength > MAX_PDF_BYTES) return fail(PDF_TOO_LARGE, 'too_large');
    if (!hasPdfSignature(bytes)) return fail(NOT_PDF, 'not_pdf');
    return ok({ format });
  }

  if (format === 'docx') {
    if (bytes.byteLength > MAX_DOCX_BYTES) return fail(DOCX_TOO_LARGE, 'too_large');
    if (!hasZipSignature(bytes)) return fail(INVALID_DOCX, 'invalid_docx');
    return ok({ format });
  }

  if (bytes.byteLength > MAX_TEXT_BYTES) return fail(TEXT_TOO_LARGE, 'too_large');
  const decoded = decodeStrictUtf8(bytes);
  if (!decoded.ok) return decoded;
  if (decoded.data.replace(/\s/g, '').length < MIN_VISIBLE_CHARS) {
    return fail(EMPTY_TEXT, 'empty_document');
  }
  return ok({ format });
}

/** Splits normalized plain text / Markdown on form-feed (\f) boundaries when present. */
function splitTextPages(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!normalized.includes('\f')) return [normalized.trim()];
  const pages = normalized.split('\f').map((page) => page.trim()).filter((page) => page !== '');
  return pages.length > 0 ? pages : [normalized.trim()];
}

/** Refuses extracted text longer than any real policy, before it reaches the AI reader. */
function withinTextLimit(result: IngestResult): Result<IngestResult> {
  const chars = result.pages.reduce((sum, page) => sum + page.length, 0);
  return chars > MAX_POLICY_CHARS ? fail(TOO_MUCH_TEXT, 'too_large') : ok(result);
}

/** Validates and extracts pages from a .pdf, .docx, .txt, or .md policy upload, at most 300,000 characters, then has the
 * guardrail screen the text for a prompt attack (kind blocked). Never throws. */
export async function ingestPolicyDocument(
  upload: PolicyUpload,
  options?: IngestOptions,
): Promise<Result<IngestResult>> {
  const extracted = await extractPages(upload, options);
  if (!extracted.ok) return extracted;
  const limited = withinTextLimit(extracted.data);
  if (!limited.ok) return limited;
  const screened = await screenWithGuardrail(limited.data.pages.join('\n\n'), 'INPUT', 'policy upload');
  return screened.ok ? limited : screened;
}

/** Extracts the pages of a validated upload with the reader its format needs. */
async function extractPages(upload: PolicyUpload, options?: IngestOptions): Promise<Result<IngestResult>> {
  const validated = validatePolicyUpload(upload.name, upload.bytes);
  if (!validated.ok) return validated;

  const { format } = validated.data;
  if (format === 'pdf') {
    const pdf = await extractPdfText(upload.bytes, {
      name: upload.name,
      emit: options?.emit,
      onSpend: options?.onSpend,
    });
    if (!pdf.ok) return pdf;
    return ok({
      pages: pdf.data.pages,
      format,
      visionPages: pdf.data.visionPages,
      skippedVisionPages: pdf.data.skippedVisionPages,
      calls: pdf.data.calls,
    });
  }

  if (format === 'docx') {
    const docx = await extractDocxText(upload.bytes);
    if (!docx.ok) return docx;
    return ok({
      pages: docx.data.pages,
      format,
      visionPages: [],
      skippedVisionPages: [],
      calls: [],
    });
  }

  const decoded = decodeStrictUtf8(upload.bytes);
  if (!decoded.ok) return decoded;
  const pages = splitTextPages(decoded.data);
  if (pages.join('').replace(/\s/g, '').length < MIN_VISIBLE_CHARS) {
    return fail(EMPTY_TEXT, 'empty_document');
  }
  return ok({
    pages,
    format,
    visionPages: [],
    skippedVisionPages: [],
    calls: [],
  });
}
