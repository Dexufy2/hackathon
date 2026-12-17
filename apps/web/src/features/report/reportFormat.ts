import { readableIssueTitle, type Outcome, type ProjectResponse as Project } from '@civic/core';
import { apiOutcomeWords, outcomeWords, plainDatasetNames, words } from '@constants/copy';
import type { ReportSection } from '@domain/reports';
import { reportUiWords } from './reportCopy';

// How the Report screen reads the API's report text: paragraphs, outcome words, dates, and the top bar's status line.
// Nothing here rebuilds a number; the API's sections are shown as they come. A few of the API's words are put the way
// every other step says them: an outcome in the app's own word (Unclear, where the API writes Unknown), an issue title
// as one plain sentence, and the DOSM tables behind the test by their plain names on one line, never as table codes.

/** The outcome a word names: the API's words, which the report's tables and lines use, and the app's own words. */
const OUTCOME_BY_WORD = new Map<string, Outcome>(
  [...Object.entries(apiOutcomeWords), ...Object.entries(outcomeWords)].map(([outcome, word]) => [word, outcome as Outcome]),
);
/** "… (12.3%) Unknown." and "… (+1.2 pp) Unknown." in the population lines: the outcome after its count. */
const COUNTED_UNKNOWN = new RegExp(`\\) ${apiOutcomeWords.unknown}(?=[.,;]|$)`, 'g');
/** "Data source: DOSM table hh_access_internet (2025)", as the API names each DOSM table behind the test. */
const DOSM_SOURCE = /^Data source: DOSM table ([A-Za-z0-9_]+)(?: \((\d{4})\))?\.?$/;
/** The note the API adds after a judgement issue's title in the issue table. */
const JUDGEMENT_SUFFIX = / \(Needs your judgement\)$/;
const WHEN = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** One section with the id of its heading on the sheet, which the contents jump to. */
export interface NumberedSection {
  section: ReportSection;
  number: number;
  headingId: string;
}

/** Numbers the sections from 1 and gives each heading a deterministic URL-safe slug from its title. */
export function numberSections(sections: ReportSection[]): NumberedSection[] {
  const seen = new Set<string>();
  return sections.map((section, index) => {
    const base = section.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `section-${index + 1}`;
    const headingId = seen.has(base) ? `${base}-${index + 1}` : base;
    seen.add(headingId);
    return { section, number: index + 1, headingId };
  });
}

/** Scrolls the sheet to a section's heading and moves focus there, so the keyboard carries on reading from it. */
export function jumpToSection(headingId: string): void {
  const heading = document.getElementById(headingId);
  if (!heading) return;
  heading.scrollIntoView?.({ block: 'start' });
  heading.focus({ preventScroll: true });
}

/** Finds the outcome a table cell names exactly, such as "Blocked"; any other text gives undefined. */
export function outcomeOfWord(text: string): Outcome | undefined {
  return OUTCOME_BY_WORD.get(text.trim());
}

/** Puts one line of the API's text in the app's words: an outcome after its count, such as "(4.1%) Unknown", reads
 * as the app names that outcome, and a DOSM table code, as in "DOSM table hh_access_internet", by its plain name.
 * Other text is left exactly as it is. */
export function readableReportText(text: string): string {
  return plainDatasetNames(text).replace(COUNTED_UNKNOWN, `) ${outcomeWords.unknown}`);
}

/** Puts a table cell in the app's words: an issue title as one plain sentence, keeping any "(Needs your judgement)". */
export function readableCell(text: string): string {
  const suffix = JUDGEMENT_SUFFIX.exec(text)?.[0] ?? '';
  const title = suffix ? text.slice(0, -suffix.length) : text;
  return `${readableIssueTitle(title)}${suffix}`;
}

/** Names one DOSM table plainly, by the names Population gives them, with its year when the API gave one:
 * "household internet access (2025)". A table without a plain name is named from its code without the underscores. */
function dosmName(table: string, year: string | undefined): string {
  const plain = plainDatasetNames(`DOSM table ${table}`);
  const name = plain.startsWith('DOSM table ') ? table.replace(/_/g, ' ') : plain.replace(/^DOSM /, '');
  return year ? `${name} (${year})` : name;
}

/** Writes a section's list lines in the app's words, with every "Data source: DOSM table …" line folded into one line
 * of plain names, where the first of them stood. The Bahasa Malaysia report passes its own line reader and DOSM line. */
export function readableListLines(
  list: readonly string[],
  read: (line: string) => string = readableReportText,
  dosmSources: (names: string[]) => string = reportUiWords.dosmSources,
): string[] {
  const lines: string[] = [];
  const sources: string[] = [];
  let sourcesAt = -1;
  for (const line of list) {
    const source = DOSM_SOURCE.exec(line.trim());
    if (!source?.[1]) {
      lines.push(read(line));
      continue;
    }
    if (sourcesAt < 0) sourcesAt = lines.length;
    const name = dosmName(source[1], source[2]);
    if (!sources.includes(name)) sources.push(name);
  }
  if (sources.length > 0) lines.splice(sourcesAt, 0, dosmSources(sources));
  return lines;
}

/** Splits a section's body into paragraphs at blank lines, dropping empty ones. */
export function paragraphsOf(body: string): string[] {
  return body.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
}

/** Says whether a section has anything to show: a body, a list or a table. */
export function hasContent(section: ReportSection): boolean {
  return section.body.trim() !== '' || (section.list?.length ?? 0) > 0 || section.table !== undefined;
}

/** Writes an ISO time as "6 Dec 2026, 14:02" in local time; undefined when it isn't a real time. */
export function formatWhen(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : WHEN.format(date);
}

/** Drops a message's closing full stop, so it can sit inside a sentence: "Run the tests first." → "Run the tests first". */
export function withoutFullStop(message: string): string {
  return message.trim().replace(/\.+$/, '');
}

/** Finds the number of the latest confirmed version: the reading the report's tests and examples use. */
export function latestConfirmedNumber(project: Project): number | undefined {
  return project.versions.filter((version) => version.confirmedAt).at(-1)?.number;
}

/** The top bar's status line, as in "SKAS 2026, version 2", or the name alone with no confirmed version. */
export function statusLineOf(project: Project): string {
  const number = latestConfirmedNumber(project);
  return number === undefined ? project.name : `${project.name}, ${words.version} ${number}`;
}
