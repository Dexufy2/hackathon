import type { Clause, ClauseId, ClauseReading, PolicyModel, Question } from '@civic/core';
import { prepareWords } from '@constants/copy';
import { prepareLocalWords } from './prepareCopy';
import { isUnread } from './readingFacts';

// What the review screen counts and chooses off one policy reading: the three summary metrics, the clarification
// progress, which tab opens first, and which words of a clause to highlight as its source passage. Pure, so the
// screen and its tests share one answer. Every number comes straight from the model; nothing is estimated.

export type ReviewTab = 'attention' | 'clauses' | 'rules';

export interface ReviewCounts {
  /** Every clause the document was split into. */
  clauses: number;
  /** Clauses the reader never managed to read (its unread placeholders). */
  unread: number;
  /** Structured rules the reader extracted; these drive the test run. */
  rules: number;
  /** Every clarification question asked. */
  questions: number;
  /** Questions still waiting for an answer. Confirm needs this to be 0. */
  open: number;
  /** Questions answered, Not sure included. */
  resolved: number;
  /** Questions answered Not sure: resolved, but kept as uncertainty. */
  uncertain: number;
}

/** Counts what the summary strip and the footer show, straight off the model. */
export function reviewCounts(model: PolicyModel): ReviewCounts {
  const open = model.questions.filter((question) => !question.answer).length;
  const unreadIds = new Set(model.readings.filter(isUnread).map((reading) => reading.clauseId));
  return {
    clauses: model.clauses.length,
    unread: model.clauses.filter((clause) => unreadIds.has(clause.id)).length,
    rules: model.rules.length,
    questions: model.questions.length,
    open,
    resolved: model.questions.length - open,
    uncertain: model.questions.filter((question) => question.answer?.kind === 'not_sure').length,
  };
}

/** Picks the tab to open on: Needs attention while a question is open, otherwise All clauses. */
export function defaultTab(model: PolicyModel | null, confirmed: boolean): ReviewTab {
  if (!model || confirmed) return 'clauses';
  return model.questions.some((question) => !question.answer) ? 'attention' : 'clauses';
}

/** A clause's status pill: its reading's status, or "unread" for the reader's placeholder. */
export type ClauseStatusKey = ClauseReading['status'] | 'unread';

/** Names a clause's status for its pill; a clause with no reading at all reads as unread. */
export function clauseStatus(reading: ClauseReading | undefined): ClauseStatusKey {
  if (!reading || isUnread(reading)) return 'unread';
  return reading.status;
}

/** Picks the question the officer works on next: the first open one after the given question, wrapping round. */
export function nextOpenQuestion(questions: Question[], afterId?: string): Question | undefined {
  const start = afterId ? questions.findIndex((question) => question.id === afterId) + 1 : 0;
  const ordered = [...questions.slice(start), ...questions.slice(0, start)];
  return ordered.find((question) => !question.answer && question.id !== afterId);
}

/** Finds a clause by id. */
export function clauseOf(model: PolicyModel, clauseId: ClauseId): Clause | undefined {
  return model.clauses.find((clause) => clause.id === clauseId);
}

/** Lists the exact words a clause's interpretation relied on: its reading's quotes and its rules' quotes. */
export function passageQuotes(model: PolicyModel, clauseId: ClauseId): string[] {
  const reading = model.readings.find((r) => r.clauseId === clauseId);
  const fromRules = model.rules.filter((rule) => rule.clauseId === clauseId).map((rule) => rule.quote);
  return [...new Set([...(reading?.quotes ?? []), ...fromRules].map((quote) => quote.trim()).filter(Boolean))];
}

export interface PassageSegment { text: string; marked: boolean }

/**
 * Splits a clause's text into plain and highlighted runs: every place one of the quotes appears word for word
 * (ignoring case) is marked. Overlapping finds merge. A quote that isn't in the text marks nothing, so only words
 * really in the document are ever highlighted.
 */
export function markPassages(text: string, quotes: string[]): PassageSegment[] {
  const lower = text.toLowerCase();
  const ranges: [number, number][] = [];
  for (const quote of quotes) {
    const needle = quote.toLowerCase();
    if (!needle) continue;
    for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, at + needle.length)) {
      ranges.push([at, at + needle.length]);
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }
  const segments: PassageSegment[] = [];
  let cursor = 0;
  for (const [from, to] of merged) {
    if (from > cursor) segments.push({ text: text.slice(cursor, from), marked: false });
    segments.push({ text: text.slice(from, to), marked: true });
    cursor = to;
  }
  if (cursor < text.length || segments.length === 0) segments.push({ text: text.slice(cursor), marked: false });
  return segments;
}

/** Writes a saved answer in words: the officer's own words, or what the choice means. */
export function answerText(question: Question): string {
  const answer = question.answer;
  if (answer?.kind === 'clarify') return answer.text ?? prepareWords.answerWords.clarify;
  if (answer?.kind === 'confirm') return question.proposedReading ?? prepareWords.answerWords.confirm;
  return prepareLocalWords.notSureAnswer;
}
