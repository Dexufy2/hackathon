import type { Clause } from '../types/policy.js';

type Line = { text: string; page: number };

type StructuralMatch = {
  id: string;
  isSectionHeader: boolean;
};

const MARKDOWN_HEADING_PREFIX = /^#{1,6}\s+/;
const NUMBERED_START = /^(\d+(?:\.\d+)*)[.)]?\s+\S/;
const WORD_START = /^(?:Fasal|Perkara|Clause|Section)\s+(\d+(?:\.\d+)*)\b/i;

const SECTION_KEYWORDS = new Set(['bahagian', 'bab', 'part', 'chapter']);
const STRUCTURAL_START =
  /^(Bahagian|Bab|Jadual|Lampiran|Part|Chapter|Schedule|Appendix)\s+([0-9]+(?:\.[0-9]+)*|[IVXLCDM]+|[A-Z])(?=$|[\s:.\-–—)])/i;

const TABLE_SEPARATOR = /^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?$/;

// A page footer, such as "<policy title> Page 3 of 3", "Halaman 2 daripada 5" or a
// bare "Page 4". A line that only ends "page 3" is body text, so the count needs "of" unless the line is the page number.
const PAGE_OF_COUNT = /\b(?:page|halaman|muka surat)\s+\d+\s+(?:of|daripada|dari)\s+\d+$/i;
const PAGE_ONLY = /^(?:page|halaman|muka surat)\s+\d+$/i;
// A whole-line heading that starts the back matter (a references list), once a clause has started: everything after it
// is not policy, up to an appendix or schedule, or up to the next clause.
const BACK_MATTER = /^(?:#{1,6}\s+)?(?:references|reference list|bibliography|sources|rujukan|senarai rujukan|bibliografi|sumber)\s*:?$/i;

/** Strips optional leading Markdown heading hashes for marker matching. */
function stripHeadingHashes(text: string): string {
  return text.replace(MARKDOWN_HEADING_PREFIX, '').trim();
}

/** Normalizes a structural keyword to Title Case (e.g. "BAHGIAN" -> "Bahagian"). */
function toTitleCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** Checks whether a token is a valid Roman numeral (I..MMMCMXCIX), Arabic number, or single uppercase letter. */
function isValidStructuralId(token: string, rawLine: string): boolean {
  if (/^\d+(?:\.\d+)*$/.test(token)) return true;
  if (/^(?=[IVXLCDM]+$)M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/i.test(token)) {
    return true;
  }
  // Single-letter identifiers (A, B, C...) must be uppercase in the source line to avoid matching lowercase prose words.
  const match = STRUCTURAL_START.exec(rawLine);
  const rawToken = match?.[2] ?? '';
  return /^[A-Z]$/.test(rawToken);
}

/** Recognizes structural section, appendix, or schedule headers (BM and English). */
function readStructuralStart(text: string): StructuralMatch | undefined {
  const normalized = stripHeadingHashes(text);
  const match = STRUCTURAL_START.exec(normalized);
  if (!match) return undefined;
  const keyword = match[1];
  const numeral = match[2];
  if (!keyword || !numeral || !isValidStructuralId(numeral, normalized)) return undefined;
  const canonicalKeyword = toTitleCase(keyword);
  const canonicalNumeral = /^\d/.test(numeral) ? numeral : numeral.toUpperCase();
  return {
    id: `${canonicalKeyword} ${canonicalNumeral}`,
    isSectionHeader: SECTION_KEYWORDS.has(keyword.toLowerCase()),
  };
}

/** Checks whether a trimmed line is a Markdown pipe-table line or separator. */
function isPipeTableLine(text: string): boolean {
  return text.startsWith('|') || TABLE_SEPARATOR.test(text);
}

/** Checks whether a line starts a Markdown table (pipe line, separator, or header above a separator). */
function startsOrContinuesTable(line: Line, nextLine: Line | undefined, inTable: boolean): boolean {
  if (isPipeTableLine(line.text)) return true;
  if (inTable && line.text.includes('|')) return true;
  if (nextLine && line.text.includes('|') && TABLE_SEPARATOR.test(nextLine.text)) return true;
  return false;
}

/** Tells whether a trimmed line is a page footer or a bare page number. */
function isPageFooter(text: string): boolean {
  return PAGE_OF_COUNT.test(text) || PAGE_ONLY.test(text);
}

/** Drops page footers from each page, keeping blank lines so paragraphs still split. */
function withoutFooters(pages: string[]): string[] {
  return pages.map(page => page.split(/\r?\n/).filter(raw => !isPageFooter(raw.trim())).join('\n'));
}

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
  const normalized = stripHeadingHashes(line);
  const word = WORD_START.exec(normalized)?.[1];
  if (word) return word;
  const numbered = NUMBERED_START.exec(normalized)?.[1];
  return numbered && continuesSequence(previous, numbered) ? numbered : undefined;
}

// A numbered list inside a clause ("2. ELIGIBILITY" followed by "1. Households…", "2. Seniors…", "3. Singles…") can
// continue the clause numbers too: "3. Singles" both follows sub-item 2 and follows clause 2. The look of the line
// decides: it stays a list item only when it looks like the earlier items of that list and not like the document's
// clause headings (all capitals, or a short title). When it looks like both, it starts a clause.
type HeadingStyle = 'caps' | 'title' | 'item';

/** The list open inside the current clause: its last number and how its items look. */
interface ListState { nested?: number; itemStyles?: HeadingStyle[] }

const ITEM_NUMBER = /^(\d+)[.)]\s+\S/;
const NUMBER_PREFIX = /^\d+(?:\.\d+)*[.)]?\s+/;
const SHORT_TITLE = 60;
// On a tie the more heading-like style wins, so one run-on clause line can't make every heading look like a list item.
const STYLE_PREFERENCE: HeadingStyle[] = ['caps', 'title', 'item'];

/** Reads how a numbered line looks: all capitals, a short title, or a list item that runs on into text. */
function headingStyle(line: string): HeadingStyle {
  const words = stripHeadingHashes(line).replace(NUMBER_PREFIX, '');
  const letters = words.replace(/[^A-Za-z]/g, '');
  if (letters.length > 0 && letters.replace(/[^A-Z]/g, '').length / letters.length >= 0.8) return 'caps';
  return words.length <= SHORT_TITLE && !/[:;.…]/.test(words) ? 'title' : 'item';
}

/** Reads how the document's clause headings look from every top-level clause line so far: the most common style. */
function documentHeadingStyle(headings: HeadingStyle[]): HeadingStyle | undefined {
  let best: HeadingStyle | undefined;
  let bestCount = 0;
  for (const style of STYLE_PREFERENCE) {
    const count = headings.filter(heading => heading === style).length;
    if (count > bestCount) [best, bestCount] = [style, count];
  }
  return best;
}

/** Gives the single-level number a line starts with, as in "3. Singles", or undefined. */
function itemNumber(line: string): number | undefined {
  const match = ITEM_NUMBER.exec(stripHeadingHashes(line));
  return match ? Number(match[1]) : undefined;
}

/** Tells whether a line continues an open numbered list: it has the list's next number and looks like its earlier
 * items. */
function continuesList(line: string, list: ListState): boolean {
  if (WORD_START.test(stripHeadingHashes(line)) || list.nested === undefined) return false;
  return itemNumber(line) === list.nested + 1 && (list.itemStyles ?? []).includes(headingStyle(line));
}

/** Tells whether a line that could start a clause is the next item of the list open inside the current clause: it
 * continues that list and doesn't look like the document's clause headings. */
function isNestedItem(line: string, list: ListState, headings: HeadingStyle | undefined): boolean {
  return continuesList(line, list) && headingStyle(line) !== headings;
}

/** Follows the list inside the current clause after a body line: "1." opens it, the next number continues it, and
 * each item adds how it looks. */
function followList(line: string, list: ListState): ListState {
  const number = itemNumber(line);
  if (number === 1) return { nested: 1, itemStyles: [headingStyle(line)] };
  if (list.nested === undefined || number !== list.nested + 1) return list;
  const style = headingStyle(line);
  const itemStyles = list.itemStyles ?? [];
  return { nested: number, itemStyles: itemStyles.includes(style) ? itemStyles : [...itemStyles, style] };
}

/** Tells whether a line opens the back matter: a whole-line references heading once a clause has started. Before
 * that, a line such as "Rujukan:" is a letterhead field, not a references list. */
function startsBackMatter(line: string, clauseStarted: boolean): boolean {
  return clauseStarted && BACK_MATTER.test(line);
}

/** Gives the numbers that can come next after a clause: the next one at its own level or at any level above it. */
function nextClauseNumbers(previous: string): string[] {
  const parts = previous.split('.').map(Number);
  return parts.map((part, level) => [...parts.slice(0, level), part + 1].join('.'));
}

/** Tells whether a line inside the back matter ends it: an appendix or other structural heading, or the line that
 * starts the next expected clause. Reference lists are numbered too, so a line that continues the references' own
 * list stays a reference, even when it also looks like a clause heading. */
function endsBackMatter(line: string, previous: string | undefined, references: ListState): boolean {
  if (readStructuralStart(line)) return true;
  if (previous === undefined) return false;
  const number = readClauseStart(line, previous);
  return number !== undefined && nextClauseNumbers(previous).includes(number) && !continuesList(line, references);
}

/** Returns a unique clause ID, disambiguating collisions with the active section context. */
function allocateUniqueId(rawId: string, sectionContext: string | undefined, usedIds: Set<string>): string {
  if (!usedIds.has(rawId)) {
    usedIds.add(rawId);
    return rawId;
  }
  const base = sectionContext ? `${sectionContext} - ${rawId}` : rawId;
  if (!usedIds.has(base)) {
    usedIds.add(base);
    return base;
  }
  let suffix = 2;
  while (usedIds.has(`${base} (${suffix})`)) suffix += 1;
  const unique = `${base} (${suffix})`;
  usedIds.add(unique);
  return unique;
}

/** Splits lines into clauses at each recognised structural or clause marker while keeping tables intact. */
function splitNumbered(lines: Line[]): Clause[] {
  const clauses: Clause[] = [];
  const heading: string[] = [];
  const usedIds = new Set<string>();

  let current: { id: string; page: number; lines: string[]; heading?: string } | undefined;
  let pendingSection: { id: string; page: number; line: string } | undefined;
  let currentSection: string | undefined;
  let previousNumber: string | undefined;
  let list: ListState = {};
  const headings: HeadingStyle[] = [];
  let inTable = false;
  let backMatter: ListState | undefined;

  const closeCurrent = (): void => {
    if (!current) return;
    const clause: Clause = { id: current.id, page: current.page, text: current.lines.join('\n') };
    if (current.heading) clause.heading = current.heading;
    clauses.push(clause);
    current = undefined;
  };

  const promotePendingSection = (): void => {
    if (!pendingSection) return;
    const id = allocateUniqueId(pendingSection.id, undefined, usedIds);
    current = { id, page: pendingSection.page, lines: [pendingSection.line] };
    pendingSection = undefined;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const nextLine = lines[i + 1];

    if (backMatter && !endsBackMatter(line.text, previousNumber, backMatter)) {
      backMatter = followList(line.text, backMatter);
      continue;
    }
    backMatter = undefined;
    if (startsBackMatter(line.text, current !== undefined || clauses.length > 0)) {
      backMatter = {};
      inTable = false;
      continue;
    }

    if (startsOrContinuesTable(line, nextLine, inTable)) {
      inTable = true;
      promotePendingSection();
      if (current) current.lines.push(line.text);
      else heading.push(line.text);
      continue;
    }
    inTable = false;

    const structural = readStructuralStart(line.text);
    if (structural) {
      promotePendingSection();
      closeCurrent();
      currentSection = structural.id;
      previousNumber = undefined;
      list = {};

      if (structural.isSectionHeader) {
        pendingSection = { id: structural.id, page: line.page, line: line.text };
      } else {
        const id = allocateUniqueId(structural.id, undefined, usedIds);
        current = { id, page: line.page, lines: [line.text] };
      }
      continue;
    }

    const rawClauseNum = readClauseStart(line.text, previousNumber);
    if (rawClauseNum && !isNestedItem(line.text, list, documentHeadingStyle(headings))) {
      closeCurrent();
      const id = allocateUniqueId(rawClauseNum, currentSection, usedIds);
      const sectionHeading = pendingSection?.line;
      pendingSection = undefined;
      current = { id, page: line.page, lines: [line.text], heading: sectionHeading };
      previousNumber = rawClauseNum;
      list = {};
      if (itemNumber(line.text) !== undefined) headings.push(headingStyle(line.text));
      continue;
    }

    list = followList(line.text, list);
    promotePendingSection();
    if (current) current.lines.push(line.text);
    else heading.push(line.text);
  }

  promotePendingSection();
  closeCurrent();

  const first = clauses[0];
  if (first && heading.length > 0) {
    first.heading = first.heading ? `${heading.join(' ')} — ${first.heading}` : heading.join(' ');
  }
  return clauses;
}

/** Splits pages into blank-line separated paragraphs numbered P1, P2 and so on, keeping Markdown tables intact. */
function splitParagraphs(pages: string[]): Clause[] {
  const paragraphs: { text: string; page: number }[] = [];
  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index] ?? '';
    const blocks = page.split(/\r?\n\s*\r?\n/).map(text => text.trim()).filter(text => text !== '');
    for (const block of blocks) {
      const prev = paragraphs[paragraphs.length - 1];
      const prevLastLine = prev?.text.split(/\r?\n/).pop()?.trim() ?? '';
      const nextFirstLine = block.split(/\r?\n/)[0]?.trim() ?? '';
      if (prev && prev.page === index + 1 && isPipeTableLine(prevLastLine) && isPipeTableLine(nextFirstLine)) {
        prev.text = `${prev.text}\n${block}`;
      } else {
        paragraphs.push({ text: block, page: index + 1 });
      }
    }
  }
  return paragraphs.map((p, index) => ({ id: `P${index + 1}`, text: p.text, page: p.page }));
}

/** Turns PDF page text into numbered clauses, or paragraphs when nothing is numbered; page footers and the back matter
 * after a clause are never part of a clause. */
export function splitClauses(pages: string[]): Clause[] {
  const policy = withoutFooters(pages);
  const numbered = splitNumbered(toLines(policy));
  return numbered.length > 0 ? numbered : splitParagraphs(policy);
}
