import type { Outcome, Project } from '@civic/core';
import { outcomeWords, words } from '@constants/copy';
import type { ReportSection } from '@domain/reports';

// How the Report screen reads the API's report text: paragraphs, outcome words, dates, and the top bar's status line.
// Nothing here rebuilds a number; the API's sections are shown as they come.

const OUTCOME_BY_WORD = new Map(Object.entries(outcomeWords).map(([outcome, word]) => [word, outcome as Outcome]));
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

/** Adds up what the AI calls made since a job started cost, in USD: the calls whose ids weren't known at its start. */
export function newCallsCostUsd(project: Project, knownCallIds: readonly string[]): number {
  const known = new Set(knownCallIds);
  return project.aiLog.filter((call) => !known.has(call.id)).reduce((total, call) => total + call.costUsd, 0);
}
