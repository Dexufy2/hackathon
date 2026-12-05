import type { Clause, ClauseId, ClauseReading, PolicyModel, PolicyVersion, Project, Question } from '@civic/core';

// What Prepare reads off one policy version: how many clauses were really read, each clause's mark on the check bar,
// the questions still open, and the PDF's pages. Pure, so the screen and its tests share one answer.

/** A clause's mark: ✓ turned into a rule, ○ no rule needed, ? needs the officer's answer. */
export type ClauseMark = 'rule' | 'no_rule' | 'ask';

/**
 * Tells whether a reading stands for a clause the reader never managed to read: unclear, with nothing quoted and no
 * rule. The API gives every skipped clause such a placeholder, with a question, so it still counts as unread.
 */
function isUnread(reading: ClauseReading): boolean {
  return reading.status === 'unclear' && reading.quotes.length === 0 && reading.ruleIds.length === 0;
}

/** Counts the clauses the reader really read, for "13 of 13 clauses read". */
export function countRead(model: PolicyModel): number {
  const read = new Set(model.readings.filter((reading) => !isUnread(reading)).map((reading) => reading.clauseId));
  return model.clauses.filter((clause) => read.has(clause.id)).length;
}

/** Lists the questions still waiting for an answer, as the API's Confirm checks them. */
export function openQuestions(model: PolicyModel): Question[] {
  return model.questions.filter((question) => !question.answer);
}

/** Lists the questions asked about one clause, answered or not. */
export function questionsAbout(model: PolicyModel, clauseId: ClauseId): Question[] {
  return model.questions.filter((question) => question.clauseId === clauseId);
}

/** Marks a clause: ? while one of its questions is open, ○ when the reader found no rule, otherwise ✓. */
export function markOf(model: PolicyModel, clauseId: ClauseId): ClauseMark {
  if (model.questions.some((question) => question.clauseId === clauseId && !question.answer)) return 'ask';
  const reading = model.readings.find((r) => r.clauseId === clauseId);
  if (!reading) return 'ask';
  return reading.status === 'no_rule' ? 'no_rule' : 'rule';
}

/** Lists the PDF's page numbers that hold a clause, in order. */
export function pagesOf(model: PolicyModel): number[] {
  return [...new Set(model.clauses.map((clause) => clause.page))].sort((a, b) => a - b);
}

/** Lists the clauses printed on one page, in document order. */
export function clausesOnPage(model: PolicyModel, page: number): Clause[] {
  return model.clauses.filter((clause) => clause.page === page);
}

/** Picks the version Prepare shows: the reading of the uploaded PDF, which is always the first version. */
export function readingVersion(versions: PolicyVersion[]): PolicyVersion | null {
  return versions[0] ?? null;
}

/** Tells whether a project's reading is confirmed, as a fresh fetch shows it after a Confirm whose answer was lost. */
export function isReadingConfirmed(project: Project): boolean {
  return Boolean(readingVersion(project.versions)?.confirmedAt);
}

/** Tells whether Confirm will call the AI: it rewrites every clause answered Clarify or Not sure. */
export function confirmUsesAi(model: PolicyModel): boolean {
  return model.questions.some((question) => question.answer?.kind === 'clarify' || question.answer?.kind === 'not_sure');
}
