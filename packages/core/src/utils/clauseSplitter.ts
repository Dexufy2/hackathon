import type { Clause } from '../types/policy.js';

type Line = { text: string; page: number };

const NUMBERED_START = /^\s*(\d+(?:\.\d+)*)[.)]?\s+\S/;
const WORD_START = /^\s*(?:Fasal|Perkara|Clause|Section)\s+(\d+(?:\.\d+)*)\b/i;

/** Flattens pages into trimmed, non-empty lines that remember their 1-based page. */
function toLines(pages: string[]): Line[] {
  return pages.flatMap((page, index) =>
    page.split(/\r?\n/).map(text => ({ text: text.trim(), page: index + 1 })).filter(line => line.text !== ''));
}

/** Tells whether a number is the next sibling of the previous clause or one of its ancestors, or its first child. */
function continuesSequence(previous: string | undefined, candidate: string): boolean {
  if (previous === undefined) return candidate === '1';
  const prev = previous.split('.').map(Number);
  const next = candidate.split('.').map(Number);
  if (next.length === prev.length + 1) return next.slice(0, -1).join('.') === prev.join('.') && next[next.length - 1] === 1;
  if (next.length > prev.length) return false;
  const bumped = [...prev.slice(0, next.length - 1), (prev[next.length - 1] ?? 0) + 1];
  return bumped.join('.') === next.join('.');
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
