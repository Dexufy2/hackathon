import type { Question } from '@civic/core';

// The answer an officer has chosen on a clarification but not saved yet: a choice, and the words typed for "Write my
// own reading". Pure helpers, so the card, the screen's unsaved-answer guard and the tests read it the same way.

export type AnswerKind = NonNullable<Question['answer']>['kind'];
export type QuestionAnswer = NonNullable<Question['answer']>;

export interface PendingAnswer {
  kind?: AnswerKind;
  text: string;
}

/** The choice a card shows: the officer's pending choice, else the saved answer's kind. */
export function shownKind(question: Question, pending?: PendingAnswer): AnswerKind | undefined {
  return pending?.kind ?? question.answer?.kind;
}

/** The words in the "Write my own reading" field: the pending words, else a saved clarify answer's words. */
export function shownText(question: Question, pending?: PendingAnswer): string {
  if (pending) return pending.text;
  return question.answer?.kind === 'clarify' ? (question.answer.text ?? '') : '';
}

/**
 * Says what is chosen but not saved, for the unsaved-answer guard: the typed words of a new own reading, or the name
 * of a new choice; '' when nothing differs from the saved answer. An own reading with no words yet holds nothing back.
 */
export function unsavedOf(question: Question, pending?: PendingAnswer): string {
  if (!pending?.kind) return '';
  const saved = question.answer;
  if (pending.kind === 'clarify') {
    const text = pending.text.trim();
    if (!text) return '';
    return saved?.kind === 'clarify' && (saved.text ?? '').trim() === text ? '' : text;
  }
  return saved?.kind === pending.kind ? '' : pending.kind;
}

/** Builds the answer to save from what is shown, or undefined when it can't be saved yet (no choice, or no words). */
export function answerToSave(question: Question, pending?: PendingAnswer): QuestionAnswer | undefined {
  const kind = shownKind(question, pending);
  if (!kind) return undefined;
  if (kind !== 'clarify') return { kind };
  const text = shownText(question, pending).trim();
  return text ? { kind, text } : undefined;
}
