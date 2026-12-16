import type { Readable } from 'node:stream';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { fail, ok, type Result } from '@civic/core';

// Parses uploaded .docx files locally with mammoth and converts HTML into clean structured Markdown.

// 4 MB: an upload reaches the deployed Lambda base64-encoded inside a 6 MB request, so a larger file fails there anyway.
export const MAX_DOCX_BYTES = 4 * 1024 * 1024;
// A .docx is a zip: a small file can unpack to gigabytes (a "zip bomb"). Real policies unpack to a few MB.
export const MAX_DOCX_UNZIPPED_BYTES = 40 * 1024 * 1024;
const MIN_VISIBLE_CHARS = 40;

const INVALID_DOCX = "This Word document couldn't be opened. Check that it is a valid, unencrypted .docx file and try again.";
const TOO_LARGE = 'This document is too large. The limit is 4 MB.';
const UNZIPS_TOO_BIG = 'This Word document unpacks to too much data to read. Upload the policy on its own, or save it as a PDF.';
const EMPTY_DOCX = 'This Word document has no readable text. Please upload a document with policy text.';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
};

const VOID_TAGS = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'col']);

interface TextNode { kind: 'text'; text: string }
interface ElementNode { kind: 'element'; tag: string; attrs: string; children: HtmlNode[] }
type HtmlNode = TextNode | ElementNode;

/** Checks the 4-byte ZIP local file header signature (PK\x03\x04). */
export function hasZipSignature(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** Decodes standard named, decimal, and hexadecimal HTML entities. */
export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/** Parses mammoth's HTML fragment into a lightweight node tree. */
function parseHtml(html: string): HtmlNode[] {
  const root: ElementNode = { kind: 'element', tag: 'root', attrs: '', children: [] };
  const stack: ElementNode[] = [root];
  const tokenRegex = /<(\/)?([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|([^<]+)/g;

  for (const match of html.matchAll(tokenRegex)) {
    const [, closing, rawTag, rawAttrs, rawText] = match;
    const parent = stack[stack.length - 1]!;

    if (rawText !== undefined) {
      parent.children.push({ kind: 'text', text: decodeHtmlEntities(rawText) });
      continue;
    }

    const tag = rawTag!.toLowerCase();
    if (closing) {
      // Pop back to the matching open tag if present.
      for (let i = stack.length - 1; i >= 1; i -= 1) {
        if (stack[i]!.tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const attrs = rawAttrs ?? '';
    const selfClosing = attrs.trimEnd().endsWith('/') || VOID_TAGS.has(tag);
    const node: ElementNode = { kind: 'element', tag, attrs, children: [] };
    parent.children.push(node);
    if (!selfClosing) stack.push(node);
  }

  return root.children;
}

/** Extracts inline text from a node list, collapsing runs of horizontal whitespace. */
function renderInline(nodes: HtmlNode[], insideCell = false): string {
  const parts: string[] = [];
  for (const node of nodes) {
    if (node.kind === 'text') {
      parts.push(node.text);
      continue;
    }
    if (node.tag === 'br') {
      parts.push(insideCell ? ' ' : '\n');
      continue;
    }
    if (node.tag === 'img') continue;
    if (insideCell && ['p', 'div', 'li'].includes(node.tag)) {
      const inner = renderInline(node.children, true).trim();
      if (inner) parts.push(` ${inner} `);
      continue;
    }
    parts.push(renderInline(node.children, insideCell));
  }
  const joined = parts.join('');
  if (insideCell) {
    return joined.replace(/\s+/g, ' ').trim();
  }
  return joined
    .replace(/[ \t\r]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
}

/** Collects all <tr> elements within a <table>, preserving row order across thead/tbody/tfoot. */
function collectRows(node: ElementNode): ElementNode[] {
  const rows: ElementNode[] = [];
  for (const child of node.children) {
    if (child.kind !== 'element') continue;
    if (child.tag === 'tr') rows.push(child);
    else if (child.tag === 'thead' || child.tag === 'tbody' || child.tag === 'tfoot') {
      rows.push(...collectRows(child));
    }
  }
  return rows;
}

/** Renders an HTML <table> node as a clean Markdown pipe table. */
function renderTable(table: ElementNode): string {
  const rowNodes = collectRows(table);
  const rows: string[][] = [];
  for (const tr of rowNodes) {
    const cells: string[] = [];
    for (const child of tr.children) {
      if (child.kind === 'element' && (child.tag === 'th' || child.tag === 'td')) {
        const text = renderInline(child.children, true).replace(/\|/g, '\\|');
        cells.push(text);
      }
    }
    if (cells.length > 0) rows.push(cells);
  }
  if (rows.length === 0) return '';

  const colCount = Math.max(...rows.map((r) => r.length));
  const formatRow = (cells: string[]): string => {
    const padded = Array.from({ length: colCount }, (_, i) => cells[i] ?? '');
    return `| ${padded.join(' | ')} |`;
  };

  const header = formatRow(rows[0]!);
  const separator = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
  const body = rows.slice(1).map(formatRow);
  return [header, separator, ...body].join('\n');
}

/** Renders an HTML <ol> or <ul> list recursively. */
function renderList(list: ElementNode, depth: number): string {
  const ordered = list.tag === 'ol';
  const startMatch = /\bstart\s*=\s*["']?(\d+)["']?/i.exec(list.attrs);
  let counter = startMatch ? Number.parseInt(startMatch[1]!, 10) : 1;
  const indent = '  '.repeat(depth);
  const lines: string[] = [];

  for (const child of list.children) {
    if (child.kind !== 'element' || child.tag !== 'li') continue;
    const inlineParts: string[] = [];
    const nestedLists: string[] = [];

    for (const itemChild of child.children) {
      if (itemChild.kind === 'element' && (itemChild.tag === 'ol' || itemChild.tag === 'ul')) {
        const rendered = renderList(itemChild, depth + 1);
        if (rendered) nestedLists.push(rendered);
      } else if (itemChild.kind === 'element' && itemChild.tag === 'table') {
        const rendered = renderTable(itemChild);
        if (rendered) nestedLists.push(rendered);
      } else if (itemChild.kind === 'element' && itemChild.tag === 'p') {
        const text = renderInline(itemChild.children);
        if (text) inlineParts.push(text);
      } else {
        const text = renderInline([itemChild]);
        if (text) inlineParts.push(text);
      }
    }

    const prefix = ordered ? `${counter}. ` : '- ';
    counter += 1;
    const mainText = inlineParts.join(' ').replace(/\s+/g, ' ').trim();
    if (mainText) lines.push(`${indent}${prefix}${mainText}`);
    for (const nested of nestedLists) lines.push(nested);
  }

  return lines.join('\n');
}

/** Renders block-level HTML nodes into clean Markdown blocks. */
function renderBlocks(nodes: HtmlNode[]): string[] {
  const blocks: string[] = [];
  for (const node of nodes) {
    if (node.kind === 'text') {
      const trimmed = node.text.replace(/\s+/g, ' ').trim();
      if (trimmed) blocks.push(trimmed);
      continue;
    }

    const headingMatch = /^h([1-6])$/.exec(node.tag);
    if (headingMatch) {
      const level = Number.parseInt(headingMatch[1]!, 10);
      const text = renderInline(node.children).replace(/\n+/g, ' ').trim();
      if (text) blocks.push(`${'#'.repeat(level)} ${text}`);
      continue;
    }

    if (node.tag === 'table') {
      const tableMd = renderTable(node);
      if (tableMd) blocks.push(tableMd);
      continue;
    }

    if (node.tag === 'ol' || node.tag === 'ul') {
      const listMd = renderList(node, 0);
      if (listMd) blocks.push(listMd);
      continue;
    }

    if (node.tag === 'p' || node.tag === 'blockquote') {
      const text = renderInline(node.children);
      if (text) blocks.push(text);
      continue;
    }

    if (node.tag === 'div' || node.tag === 'section' || node.tag === 'article' || node.tag === 'main' || node.tag === 'body') {
      blocks.push(...renderBlocks(node.children));
      continue;
    }

    const text = renderInline(node.children);
    if (text) blocks.push(text);
  }
  return blocks;
}

/** Converts mammoth HTML deterministically into clean structured Markdown. */
export function htmlToMarkdown(html: string): string {
  const nodes = parseHtml(html);
  const blocks = renderBlocks(nodes);
  return blocks
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Streams one zip part, adding its bytes to the running total; resolves false and stops as soon as the total passes the limit. */
function countPart(part: JSZip.JSZipObject, total: { bytes: number }): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const stream = part.nodeStream('nodebuffer') as Readable;
    stream.on('data', (chunk: Buffer) => {
      total.bytes += chunk.length;
      if (total.bytes > MAX_DOCX_UNZIPPED_BYTES) {
        stream.destroy();
        resolve(false);
      }
    });
    stream.on('end', () => resolve(true));
    stream.on('error', reject);
  });
}

/** Unzips every part as a stream, never holding it in memory, and tells whether the whole stays under the limit. Throws on a broken zip. */
async function fitsWhenUnzipped(bytes: Uint8Array): Promise<boolean> {
  const zip = await JSZip.loadAsync(bytes);
  const total = { bytes: 0 };
  for (const part of Object.values(zip.files)) {
    if (!part.dir && !(await countPart(part, total))) return false;
  }
  return true;
}

/** Validates and parses a .docx buffer locally into Markdown pages (zero AI cost). Never throws. */
export async function extractDocxText(bytes: Uint8Array): Promise<Result<{ pages: string[] }>> {
  if (bytes.byteLength > MAX_DOCX_BYTES) return fail(TOO_LARGE, 'too_large');
  if (!hasZipSignature(bytes)) return fail(INVALID_DOCX, 'invalid_docx');

  try {
    if (!(await fitsWhenUnzipped(bytes))) return fail(UNZIPS_TOO_BIG, 'too_large');
    const converted = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) });
    const markdown = htmlToMarkdown(converted.value);
    const visible = markdown.replace(/\s/g, '').length;
    if (visible < MIN_VISIBLE_CHARS) return fail(EMPTY_DOCX, 'empty_document');
    return ok({ pages: [markdown] });
  } catch {
    return fail(INVALID_DOCX, 'invalid_docx');
  }
}
