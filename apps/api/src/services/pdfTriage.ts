// Pure, deterministic PDF noise stripping and per-page visual/table triage.
// Decides which pages can be used directly from local text extraction and which need AI vision fallback.

export type Matrix6 = [number, number, number, number, number, number];

export interface PdfImageBox {
  /** XObject identifier or inline signature from the PDF operator list. */
  key: string;
  /** Geometric signature (size + position bucket) used to catch repeated logos/watermarks with page-scoped XObject names. */
  signature?: string;
  /** Rendered width in PDF points (1/72 inch). */
  width: number;
  /** Rendered height in PDF points (1/72 inch). */
  height: number;
  /** Rendered image area divided by page area, in [0, 1]. */
  areaRatio: number;
}

export interface PdfTextSpan {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfPageInspection {
  /** 1-based page number. */
  pageNumber: number;
  /** Raw locally extracted text. */
  rawText: string;
  /** Locally extracted text after noise/header/footer/TOC stripping. */
  cleanedText: string;
  /** True when the page was stripped as a Table of Contents page. */
  isToc: boolean;
  /** Page width in PDF points. */
  pageWidth: number;
  /** Page height in PDF points. */
  pageHeight: number;
  /** Images painted on this page with their CTM-computed rendered dimensions. */
  images: PdfImageBox[];
  /** Optional positioned text spans for multi-column table layout detection. */
  textSpans?: PdfTextSpan[];
}

export type TriageReason = 'scanned_or_low_text' | 'large_unique_image' | 'garbled_table';

export interface CleanedPagesResult {
  pages: string[];
  /** 1-based page numbers detected and stripped as Table of Contents pages. */
  tocPages: number[];
}

export interface PdfTriageResult {
  /** Sorted 1-based page numbers flagged for vision transcription. */
  flaggedPages: number[];
  /** Reasons each flagged page was selected. */
  reasons: Record<number, TriageReason[]>;
  /** Deterministic priority score per flagged page (higher = more urgent for AI vision). */
  priorities: Record<number, number>;
}

export interface PrioritizedVisionPages {
  /** Top prioritized 1-based page numbers to send to vision, sorted ascending. */
  selectedPages: number[];
  /** Remaining overflow 1-based page numbers that fall back to local text, sorted ascending. */
  skippedPages: number[];
}

export interface PdfOperatorOps {
  save: number;
  restore: number;
  transform: number;
  paintImageXObject: number;
  paintInlineImageXObject: number;
  paintImageMaskXObject: number;
  paintImageXObjectRepeat?: number;
  paintImageMaskXObjectRepeat?: number;
}

const MIN_PAGES_FOR_HEADER_FOOTER = 3;
const HEADER_FOOTER_RATIO = 0.4;
const HEADER_FOOTER_BAND = 2;

const LOW_TEXT_VISIBLE_CHARS = 80;
const MIN_DOC_VISIBLE_CHARS = 40;

const TINY_IMAGE_AREA_RATIO = 0.06;
const TINY_IMAGE_MAX_WIDTH = 140;
const TINY_IMAGE_MAX_HEIGHT = 90;

const MAX_BANNER_ASPECT_RATIO = 5;
const FULL_PAGE_SCAN_AREA_RATIO = 0.6;

const LARGE_IMAGE_AREA_RATIO = 0.15;
const LARGE_IMAGE_MIN_WIDTH = 260;
const LARGE_IMAGE_MIN_HEIGHT = 180;

const REPEATED_IMAGE_MIN_PAGES = 3;
const REPEATED_IMAGE_RATIO = 0.2;

const MIN_COLUMN_GAP_PT = 24;
const BULLET_OR_CLAUSE_PREFIX = /^(?:\d+(?:\.\d+)*[.)]?|\([a-z0-9]+\)|[a-z][.)]|[ivxlcdm]+[.)]|[•·▪▫–—-])$/i;

const STANDALONE_PAGE_NUMBER =
  /^(?:[-–—]\s*)?\d{1,4}(?:\s*[-–—])?$|^(?:page|muka\s+surat|halaman|ms\.?)\s*\d{1,4}(?:\s*(?:of|daripada|\/)\s*\d{1,4})?$|^\d{1,4}\s*(?:\/|of|daripada)\s*\d{1,4}$/i;

const TOC_HEADING =
  /^(?:#{1,6}\s+)?(?:isi\s+kandungan|kandungan|senarai\s+jadual|senarai\s+rajah|senarai\s+lampiran|table\s+of\s+contents|contents)\s*:?$/i;

const TOC_DOTTED_OR_SPACED_ENTRY = /(?:\.{3,}|…+)\s*[ivxlcdm\d]{1,4}\s*$|(?:\S[ \t]{2,})\d{1,3}\s*$/i;
const TOC_UNDER_HEADING_ENTRY = /^(?:(?:\d+(?:\.\d+)*|[A-Z]|[IVXLCDM]+)[.)]?\s+)?\S.{1,100}?\s+\d{1,3}\s*$/i;

const TABLE_CUE = /\b(?:jadual|lampiran|table|schedule|kadar\s+bantuan|ringkasan\s+kadar)\b/i;
const MARKDOWN_PIPE_TABLE = /^\|.+\|\s*$/m;
const CELL_VALUE_LINE = /^(?:RM\s?[\d,]+(?:\.\d{2})?|[<>]=?\s*RM?\s?[\d,]+|\d+(?:\.\d+)?%?|Kategori\s*\d+|B\d{1,2}|M\d{1,2}|T\d{1,2}|Ya|Tidak|Yes|No|N\/A|-)$/i;

/** Counts non-whitespace characters in text. */
export function countVisibleChars(text: string): number {
  return text.replace(/\s/g, '').length;
}

/** Normalizes a line for repeated header/footer frequency counting. */
function normalizeBandLine(line: string): string {
  return line.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Multiplies two 2D PDF affine transformation matrices. */
export function multiplyMatrix(c: Matrix6, m: Matrix6): Matrix6 {
  return [
    c[0] * m[0] + c[2] * m[1],
    c[1] * m[0] + c[3] * m[1],
    c[0] * m[2] + c[2] * m[3],
    c[1] * m[2] + c[3] * m[3],
    c[0] * m[4] + c[2] * m[5] + c[4],
    c[1] * m[4] + c[3] * m[5] + c[5],
  ];
}

/** Tracks PDF CTM state across an operator list to compute rendered image boxes. */
export function extractImagesFromOperatorList(
  opList: { fnArray: number[]; argsArray: unknown[] },
  ops: PdfOperatorOps,
  pageWidth: number,
  pageHeight: number,
): PdfImageBox[] {
  const pageArea = Math.max(1, pageWidth * pageHeight);
  let ctm: Matrix6 = [1, 0, 0, 1, 0, 0];
  const stack: Matrix6[] = [];
  const images: PdfImageBox[] = [];

  const imageOps = new Set<number>([
    ops.paintImageXObject,
    ops.paintInlineImageXObject,
    ops.paintImageMaskXObject,
  ]);
  if (ops.paintImageXObjectRepeat !== undefined) imageOps.add(ops.paintImageXObjectRepeat);
  if (ops.paintImageMaskXObjectRepeat !== undefined) imageOps.add(ops.paintImageMaskXObjectRepeat);

  for (let i = 0; i < opList.fnArray.length; i += 1) {
    const fn = opList.fnArray[i]!;
    const args = opList.argsArray[i];

    if (fn === ops.save) {
      stack.push([...ctm] as Matrix6);
      continue;
    }
    if (fn === ops.restore) {
      const prev = stack.pop();
      if (prev) ctm = prev;
      continue;
    }
    if (fn === ops.transform && Array.isArray(args) && args.length >= 6) {
      const m = args.slice(0, 6).map(Number) as Matrix6;
      if (m.every(Number.isFinite)) ctm = multiplyMatrix(ctm, m);
      continue;
    }
    if (imageOps.has(fn)) {
      const width = Math.hypot(ctm[0], ctm[1]);
      const height = Math.hypot(ctm[2], ctm[3]);
      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) continue;

      const areaRatio = Math.min(1, (width * height) / pageArea);
      const rawKey = Array.isArray(args) && typeof args[0] === 'string' ? args[0] : `inline:${Math.round(width)}x${Math.round(height)}`;
      const bucketW = Math.round(width / 4) * 4;
      const bucketH = Math.round(height / 4) * 4;
      const bucketX = Math.round(ctm[4] / 12) * 12;
      const bucketY = Math.round(ctm[5] / 12) * 12;
      const signature = `geo:${bucketW}x${bucketH}@${bucketX},${bucketY}`;

      images.push({ key: rawKey, signature, width, height, areaRatio });
    }
  }

  return images;
}

/** Detects whether a page's non-empty lines represent a Table of Contents page. */
function isTocPage(nonEmptyLines: string[]): boolean {
  if (nonEmptyLines.length === 0) return false;

  const hasHeading = nonEmptyLines.slice(0, 4).some((line) => TOC_HEADING.test(line));
  const dottedCount = nonEmptyLines.filter((line) => TOC_DOTTED_OR_SPACED_ENTRY.test(line)).length;

  if (hasHeading) {
    const bodyLines = nonEmptyLines.filter((line) => !TOC_HEADING.test(line));
    if (bodyLines.length === 0) return true;
    const entryCount = bodyLines.filter((line) => TOC_DOTTED_OR_SPACED_ENTRY.test(line) || TOC_UNDER_HEADING_ENTRY.test(line)).length;
    if (entryCount >= 2 && entryCount / bodyLines.length >= 0.45) return true;
    return dottedCount >= 2;
  }

  return nonEmptyLines.length >= 4 && dottedCount / nonEmptyLines.length >= 0.5;
}

/** Strips an inline TOC block (heading + trailing TOC entries) when a TOC shares a page with content. */
function stripInlineTocSection(lines: string[]): string[] {
  const result: string[] = [];
  let inToc = false;
  let strippedEntries = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!inToc && TOC_HEADING.test(trimmed)) {
      // Look ahead to verify at least 2 TOC entry lines follow before stripping.
      let lookEntries = 0;
      for (let j = i + 1; j < Math.min(lines.length, i + 8); j += 1) {
        const candidate = lines[j]!.trim();
        if (!candidate) continue;
        if (TOC_DOTTED_OR_SPACED_ENTRY.test(candidate) || TOC_UNDER_HEADING_ENTRY.test(candidate)) lookEntries += 1;
        else break;
      }
      if (lookEntries >= 2) {
        inToc = true;
        strippedEntries = 0;
        continue;
      }
    }

    if (inToc) {
      if (!trimmed) continue;
      if (TOC_DOTTED_OR_SPACED_ENTRY.test(trimmed) || TOC_UNDER_HEADING_ENTRY.test(trimmed)) {
        strippedEntries += 1;
        continue;
      }
      if (strippedEntries >= 2) {
        inToc = false;
      }
    }

    result.push(line);
  }
  return result;
}

/** Strips repeated headers/footers, standalone page numbers, and Table of Contents pages/sections. */
export function cleanExtractedPages(rawPages: string[]): CleanedPagesResult {
  const pageLines = rawPages.map((page) => page.split(/\r?\n/).map((l) => l.trimEnd()));
  const repeatedHeaders = new Set<string>();
  const repeatedFooters = new Set<string>();

  if (pageLines.length >= MIN_PAGES_FOR_HEADER_FOOTER) {
    const headerCounts = new Map<string, number>();
    const footerCounts = new Map<string, number>();
    const threshold = pageLines.length * HEADER_FOOTER_RATIO;

    for (const lines of pageLines) {
      const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
      const top = new Set(nonEmpty.slice(0, HEADER_FOOTER_BAND).map(normalizeBandLine));
      const bottom = new Set(nonEmpty.slice(-HEADER_FOOTER_BAND).map(normalizeBandLine));
      for (const h of top) headerCounts.set(h, (headerCounts.get(h) ?? 0) + 1);
      for (const f of bottom) footerCounts.set(f, (footerCounts.get(f) ?? 0) + 1);
    }

    for (const [line, count] of headerCounts) {
      if (count >= threshold && !STANDALONE_PAGE_NUMBER.test(line)) repeatedHeaders.add(line);
    }
    for (const [line, count] of footerCounts) {
      if (count >= threshold && !STANDALONE_PAGE_NUMBER.test(line)) repeatedFooters.add(line);
    }
  }

  const tocPages: number[] = [];
  const cleanedPages = pageLines.map((lines, pageIndex) => {
    // Identify indices of non-empty lines so we only strip headers/footers from the top/bottom band.
    const nonEmptyIndices: number[] = [];
    lines.forEach((line, idx) => {
      if (line.trim() !== '') nonEmptyIndices.push(idx);
    });
    const topBand = new Set(nonEmptyIndices.slice(0, HEADER_FOOTER_BAND));
    const bottomBand = new Set(nonEmptyIndices.slice(-HEADER_FOOTER_BAND));

    const filtered = lines.filter((line, idx) => {
      const trimmed = line.trim();
      if (trimmed === '') return true;
      if (STANDALONE_PAGE_NUMBER.test(trimmed)) return false;
      const norm = normalizeBandLine(trimmed);
      if (topBand.has(idx) && repeatedHeaders.has(norm)) return false;
      if (bottomBand.has(idx) && repeatedFooters.has(norm)) return false;
      return true;
    });

    const nonEmptyAfter = filtered.map((l) => l.trim()).filter(Boolean);
    if (isTocPage(nonEmptyAfter)) {
      tocPages.push(pageIndex + 1);
      return '';
    }

    const withoutInlineToc = stripInlineTocSection(filtered);
    return withoutInlineToc.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  });

  return { pages: cleanedPages, tocPages };
}

/** Tells whether an image is a narrow decorative horizontal/vertical banner or divider rule. */
function isNarrowBanner(img: PdfImageBox): boolean {
  if (img.areaRatio >= FULL_PAGE_SCAN_AREA_RATIO) return false;
  const width = Math.max(1, img.width);
  const height = Math.max(1, img.height);
  return width / height > MAX_BANNER_ASPECT_RATIO || height / width > MAX_BANNER_ASPECT_RATIO;
}

/** Tells whether an image is tiny or decorative (e.g. ministry crest, logo, divider, or small icon). */
function isTinyImage(img: PdfImageBox): boolean {
  return (
    img.areaRatio < TINY_IMAGE_AREA_RATIO ||
    (img.width < TINY_IMAGE_MAX_WIDTH && img.height < TINY_IMAGE_MAX_HEIGHT) ||
    isNarrowBanner(img)
  );
}

/** Tells whether a non-tiny, non-repeated image is large enough to be a meaningful diagram/chart/table scan. */
function isLargeImage(img: PdfImageBox): boolean {
  if (isNarrowBanner(img)) return false;
  return img.areaRatio >= LARGE_IMAGE_AREA_RATIO || (img.width >= LARGE_IMAGE_MIN_WIDTH && img.height >= LARGE_IMAGE_MIN_HEIGHT);
}

/** Finds image keys/signatures repeated across multiple pages (headers, watermarks, seals). */
function findRepeatedImages(inspections: PdfPageInspection[]): { keys: Set<string>; signatures: Set<string> } {
  const keys = new Set<string>();
  const signatures = new Set<string>();
  if (inspections.length < 2) return { keys, signatures };

  const keyPages = new Map<string, Set<number>>();
  const sigPages = new Map<string, Set<number>>();

  for (const page of inspections) {
    for (const img of page.images) {
      if (!keyPages.has(img.key)) keyPages.set(img.key, new Set());
      keyPages.get(img.key)!.add(page.pageNumber);

      if (img.signature) {
        if (!sigPages.has(img.signature)) sigPages.set(img.signature, new Set());
        sigPages.get(img.signature)!.add(page.pageNumber);
      }
    }
  }

  const totalPages = inspections.length;
  const isRepeated = (pageCount: number): boolean =>
    pageCount >= 2 && (pageCount >= REPEATED_IMAGE_MIN_PAGES || pageCount / totalPages >= REPEATED_IMAGE_RATIO);

  for (const [k, pages] of keyPages) {
    if (isRepeated(pages.size)) keys.add(k);
  }
  for (const [s, pages] of sigPages) {
    if (isRepeated(pages.size)) signatures.add(s);
  }
  return { keys, signatures };
}

/** Detects multi-column tabular layout from positioned PDF text spans. */
function countMultiColumnRows(spans: PdfTextSpan[] | undefined): number {
  if (!spans || spans.length < 9) return 0;
  const visible = spans.filter((s) => s.text.trim() !== '');
  if (visible.length < 9) return 0;

  // Group spans into horizontal rows within 4pt vertical tolerance.
  const sorted = [...visible].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PdfTextSpan[][] = [];
  for (const span of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow[0]!.y - span.y) <= 4) {
      lastRow.push(span);
    } else {
      rows.push([span]);
    }
  }

  // Count rows with >= 3 distinct short cell-like columns separated by >= 24pt gaps,
  // ignoring leading indented bullet/clause prefixes (e.g. "1.1   Text...").
  let multiColRows = 0;
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let startIdx = 0;
    if (
      row.length >= 2 &&
      BULLET_OR_CLAUSE_PREFIX.test(row[0]!.text.trim()) &&
      row[1]!.x - (row[0]!.x + Math.max(0, row[0]!.width)) >= MIN_COLUMN_GAP_PT
    ) {
      startIdx = 1;
    }
    if (row.length - startIdx < 3) continue;

    const cells: string[] = [row[startIdx]!.text.trim()];
    let prevRight = row[startIdx]!.x + Math.max(0, row[startIdx]!.width);
    for (let i = startIdx + 1; i < row.length; i += 1) {
      const curr = row[i]!;
      const gap = curr.x - prevRight;
      if (gap >= MIN_COLUMN_GAP_PT) {
        cells.push(curr.text.trim());
      } else {
        cells[cells.length - 1] = `${cells[cells.length - 1]} ${curr.text.trim()}`.trim();
      }
      prevRight = Math.max(prevRight, curr.x + Math.max(0, curr.width));
    }

    if (cells.length >= 3 && cells.every((cell) => cell.length <= 45)) {
      multiColRows += 1;
    }
  }

  return multiColRows;
}

/** Detects whether a page likely contains a garbled or flattened multi-column table and scores signal strength. */
function analyzeGarbledTable(page: PdfPageInspection): { flagged: boolean; signalStrength: number } {
  const text = page.cleanedText;
  if (!text || MARKDOWN_PIPE_TABLE.test(text)) return { flagged: false, signalStrength: 0 };

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 4) return { flagged: false, signalStrength: 0 };

  const hasCue = TABLE_CUE.test(text);
  const multiColRows = countMultiColumnRows(page.textSpans);

  // Clean-prose guard: readable full sentences should not be flagged unless coordinate grid is overwhelming.
  const proseLines = lines.filter((l) => l.length >= 50 && /\s/.test(l) && !/\S[ \t]{3,}\S/.test(l));
  const veryShortLines = lines.filter((l) => l.length <= 24);
  const isCleanProse =
    proseLines.length / lines.length >= 0.5 &&
    veryShortLines.length / lines.length < 0.35;
  if (isCleanProse && multiColRows < 8) {
    return { flagged: false, signalStrength: 0 };
  }

  const shortLines = lines.filter((l) => l.length <= 26);
  const cellLikeLines = lines.filter((l) => CELL_VALUE_LINE.test(l));
  const multiSpaceColumns = lines.filter((l) => /\S[ \t]{3,}\S/.test(l));

  // Longest consecutive run of short lines (classic PDF flattened column dump).
  let longestShortRun = 0;
  let currentRun = 0;
  for (const line of lines) {
    if (line.length <= 26) {
      currentRun += 1;
      longestShortRun = Math.max(longestShortRun, currentRun);
    } else {
      currentRun = 0;
    }
  }

  const signalStrength = Math.min(
    900,
    multiColRows * 40 + multiSpaceColumns.length * 30 + cellLikeLines.length * 15 + longestShortRun * 15,
  );

  // Coordinate-based grid detection: dense multi-column rows without Markdown pipe formatting.
  if (multiColRows >= 8) return { flagged: true, signalStrength };
  if (!hasCue) return { flagged: false, signalStrength: 0 };
  if (multiColRows >= 5) return { flagged: true, signalStrength };

  // Text-based flattened-table heuristics when explicit table/appendix cues are present.
  if (multiSpaceColumns.length >= 5) return { flagged: true, signalStrength };
  if (cellLikeLines.length >= 6 && shortLines.length >= 10 && shortLines.length / lines.length >= 0.55) {
    return { flagged: true, signalStrength };
  }
  if (longestShortRun >= 8 && shortLines.length / lines.length >= 0.6) {
    return { flagged: true, signalStrength };
  }

  return { flagged: false, signalStrength: 0 };
}

/** Triages every inspected PDF page and returns ONLY the pages that need Haiku vision fallback. */
export function triagePdfPages(inspections: PdfPageInspection[]): PdfTriageResult {
  const totalDocVisible = inspections.reduce((sum, p) => sum + countVisibleChars(p.cleanedText), 0);
  const repeated = findRepeatedImages(inspections);
  const flaggedPages: number[] = [];
  const reasons: Record<number, TriageReason[]> = {};
  const priorities: Record<number, number> = {};

  for (const page of inspections) {
    if (page.isToc) continue;

    const pageReasons: TriageReason[] = [];
    const reasonScores: number[] = [];
    const visible = countVisibleChars(page.cleanedText);
    const hasNonTinyImage = page.images.some((img) => !isTinyImage(img));

    // 1. Scanned / low-text page (ignore minimal divider pages without non-tiny images in digital PDFs)
    if (visible < LOW_TEXT_VISIBLE_CHARS && (hasNonTinyImage || totalDocVisible < MIN_DOC_VISIBLE_CHARS)) {
      pageReasons.push('scanned_or_low_text');
      reasonScores.push(3000 - Math.min(visible, 1000));
    }

    // 2. Large unique embedded image (ignoring tiny logos/crests, narrow banners, and repeated watermarks/headers)
    let maxUniqueAreaRatio = 0;
    for (const img of page.images) {
      if (isTinyImage(img)) continue;
      if (repeated.keys.has(img.key)) continue;
      if (img.signature && repeated.signatures.has(img.signature)) continue;
      if (isLargeImage(img)) {
        maxUniqueAreaRatio = Math.max(maxUniqueAreaRatio, img.areaRatio);
      }
    }
    if (maxUniqueAreaRatio > 0) {
      pageReasons.push('large_unique_image');
      reasonScores.push(1000 + Math.round(maxUniqueAreaRatio * 1000));
    }

    // 3. Garbled / flattened multi-column table
    const tableAnalysis = analyzeGarbledTable(page);
    if (tableAnalysis.flagged) {
      pageReasons.push('garbled_table');
      reasonScores.push(2000 + tableAnalysis.signalStrength);
    }

    if (pageReasons.length > 0) {
      flaggedPages.push(page.pageNumber);
      reasons[page.pageNumber] = pageReasons;
      priorities[page.pageNumber] = Math.max(...reasonScores);
    }
  }

  flaggedPages.sort((a, b) => a - b);
  return { flaggedPages, reasons, priorities };
}

/** Selects up to maxPages highest-priority flagged pages for vision, returning selected and skipped pages sorted ascending. */
export function prioritizeVisionPages(
  _inspections: PdfPageInspection[],
  triage: PdfTriageResult,
  maxPages: number,
): PrioritizedVisionPages {
  const sortedAll = [...triage.flaggedPages].sort((a, b) => a - b);
  if (maxPages <= 0) {
    return { selectedPages: [], skippedPages: sortedAll };
  }
  if (sortedAll.length <= maxPages) {
    return { selectedPages: sortedAll, skippedPages: [] };
  }

  const ranked = [...sortedAll].sort((a, b) => {
    const scoreDiff = (triage.priorities[b] ?? 0) - (triage.priorities[a] ?? 0);
    return scoreDiff !== 0 ? scoreDiff : a - b;
  });

  const selectedPages = ranked.slice(0, maxPages).sort((a, b) => a - b);
  const skippedPages = ranked.slice(maxPages).sort((a, b) => a - b);
  return { selectedPages, skippedPages };
}
