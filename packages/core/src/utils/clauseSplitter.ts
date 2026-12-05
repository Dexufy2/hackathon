import type { Clause } from '../types/policy.js';

type Line = { text: string; page: number };

const NUMBERED_START = /^\s*(\d+(?:\.\d+)*)[.)]?\s+\S/;
const WORD_START = /^\s*(?:Fasal|Perkara|Clause|Section)\s+(\d+(?:\.\d+)*)\b/i;

/** Flattens pages into trimmed, non-empty lines that remember their 1-based page. */
function toLines(pages: string[]): Line[] {
  return pages.flatMap((page, index) =>
    page.split(/\r?\n/).map(text => ({ text: text.trim(), page: index + 1 })).filter(line => line.text !== ''));
}

const MAX_GAP = 3;

/** Tells whether a candidate is the first child (x.1) of the previous clause. */
function isFirstChild(prev: number[], next: number[]): boolean {
  return next.length === prev.length + 1 && next[next.length - 1] === 1 && next.slice(0, -1).join('.') === prev.join('.');
}

/** Tells whether a candidate is a later sibling, or ancestor sibling, up to MAX_GAP ahead. */
function isNearSibling(prev: number[], next: number[]): boolean {
  if (next.length > prev.length) return false;
  const level = next.length - 1;
  const jump = (next[level] ?? 0) - (prev[level] ?? 0);
  return prev.slice(0, level).join('.') === next.slice(0, level).join('.') && jump >= 1 && jump <= MAX_GAP;
}

/** Tells whether a number plausibly follows the previous clause; the first clause may be 1 to 3. */
function continuesSequence(previous: string | undefined, candidate: string): boolean {
  if (previous === undefined) return /^[1-3]$/.test(candidate);
  const prev = previous.split('.').map(Number);
  const next = candidate.split('.').map(Number);
  return isFirstChild(prev, next) || isNearSibling(prev, next);
}

/** Returns the clause number a line starts, or undefined when it is body text. */
function readClauseStart(line: string, previous: string | undefined): string | undefined {
  const word = WORD_START.exec(line)?.[1];
  if (word) return word;
  const numbered = NUMBERED_START.exec(line)?.[1];
  return numbered && continuesSequence(previous, numbered) ? numbered : undefined;
}

/** Splits lines into clauses at each recognised clause number. */
function splitNumbered(lines: Line[]): Clause[] {
  const clauses: Clause[] = [];
  const heading: string[] = [];
  let current: { id: string; page: number; lines: string[] } | undefined;
  const close = (): void => {
    if (current) clauses.push({ id: current.id, page: current.page, text: current.lines.join('\n') });
  };
  for (const line of lines) {
    const id = readClauseStart(line.text, current?.id);
    if (id) {
      close();
      current = { id, page: line.page, lines: [line.text] };
    } else if (current) current.lines.push(line.text);
    else heading.push(line.text);
  }
  close();
  const first = clauses[0];
  if (first && heading.length > 0) first.heading = heading.join(' ');
  return clauses;
}

/** Splits pages into blank-line separated paragraphs numbered P1, P2 and so on. */
function splitParagraphs(pages: string[]): Clause[] {
  const paragraphs = pages.flatMap((page, index) =>
    page.split(/\r?\n\s*\r?\n/).map(text => ({ text: text.trim(), page: index + 1 })).filter(p => p.text !== ''));
  return paragraphs.map((p, index) => ({ id: `P${index + 1}`, text: p.text, page: p.page }));
}

/** Turns PDF page text into numbered clauses, or paragraphs when nothing is numbered. */
export function splitClauses(pages: string[]): Clause[] {
  const numbered = splitNumbered(toLines(pages));
  return numbered.length > 0 ? numbered : splitParagraphs(pages);
}
