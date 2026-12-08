import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { Check } from 'lucide-react';
import type { Question } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { Button } from '@components/ui/button';
import { questionWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { readingText } from '@utils/readingText';

// One question the reader asks about a clause: the clause quoted, the plain question, what the reader proposes, and
// the three answers the API takes. "Yes, that's right" accepts the proposed reading (only offered when there is one),
// "Clarify" opens a short field for the officer's own words, and "Not sure" leaves it open. The answer goes out
// through onAnswer in the API's own shape, ready for PATCH /api/projects/:id/questions/:qid. Typed Clarify words are
// reported through onDraftChange only while the field is open and they differ from the saved Clarify answer, so a
// closed field never holds Confirm back while keeping the officer's words ready if Clarify is opened again.
// The card can take focus itself (ref, tabIndex -1), so Refine can move the officer to the first question.

/** An answer as the API takes it: confirm, clarify with the officer's words, or not_sure. */
export type QuestionAnswer = NonNullable<Question['answer']>;

/** Default responsive columns when a clause is quoted beside a question: stacked on narrow screens, split on desktop. */
const CLAUSE_COLUMNS = 'grid-cols-1 split:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]';

const PRESSED = 'aria-pressed:border-signboard aria-pressed:bg-selected-soft aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-signboard';

export interface QuestionCardProps {
  question: Question;
  /** The clause the question is about; given, it is quoted beside the question. */
  clause?: { text: string; page: number };
  /**
   * Tailwind grid-template classes for the quote and question columns, used only with a clause. Left out, ClauseRow's
   * columns (376 px quote, 400 px at the design width). Pass complete literal classes, such as "grid-cols-1" for
   * Refine's 532 px panel, so Tailwind generates them.
   */
  columns?: string;
  /** The answer to show as chosen; left out, the question's saved answer. */
  answer?: QuestionAnswer;
  onAnswer: (answer: QuestionAnswer) => void;
  /**
   * Called with the typed Clarify words while the field is open and they differ from the saved Clarify answer, and
   * with '' while the field is closed or the saved answer matches them. It runs on mount and whenever that changes.
   * A card that goes away reports nothing more, so a screen drops that card's entry when it stops rendering it.
   */
  onDraftChange?: (text: string) => void;
  /** While an answer is saving: the choices ignore presses. */
  busy?: boolean;
  /** The card itself (tabIndex -1), for moving focus to it. */
  ref?: Ref<HTMLElement>;
  className?: string;
}

/** Shows a reader's question with its clause and the answer choices, and hands the officer's answer to onAnswer. */
export function QuestionCard(props: QuestionCardProps) {
  const { question, clause, columns = CLAUSE_COLUMNS, answer = question.answer, onAnswer, onDraftChange } = props;
  const { busy = false, ref, className } = props;
  const questionId = useId();
  const fieldId = useId();
  const clarifyButton = useRef<HTMLButtonElement>(null);
  const [clarifying, setClarifying] = useState(false);
  const [draft, setDraft] = useDraft(answer, clarifying, onDraftChange);
  const kind = answer?.kind;

  /** Hands an answer over unless one is already saving, closing the Clarify field when another choice is picked. */
  const choose = (next: QuestionAnswer) => {
    if (busy) return;
    if (next.kind !== 'clarify') setClarifying(false);
    onAnswer(next);
  };

  /** Saves the officer's own words as a clarify answer, closes the field and hands focus back to Clarify. */
  const save = () => {
    const text = draft.trim();
    if (!text) return;
    setClarifying(false);
    clarifyButton.current?.focus();
    choose({ kind: 'clarify', text });
  };

  return (
    <article ref={ref} tabIndex={-1} aria-labelledby={questionId} className={className}>
      <div className={cn('grid gap-x-5 gap-y-3', clause && columns)}>
        {clause && <ClauseQuote compact clauseId={question.clauseId} text={clause.text} page={clause.page} />}
        <div className="min-w-0">
          <p id={questionId} className="text-body font-semibold text-ink">
            {question.text}
          </p>
          {question.proposedReading && (
            <p className="mt-1.5 text-table text-ink-muted">
              {`${questionWords.proposedReading}: `}
              <span className="text-ink">{readingText(question.proposedReading)}</span>
            </p>
          )}
          <div className="mt-3.5 flex flex-wrap gap-2">
            {question.proposedReading && (
              <Choice pressed={kind === 'confirm'} busy={busy} onClick={() => choose({ kind: 'confirm' })}>
                {questionWords.confirm}
              </Choice>
            )}
            <Choice
              ref={clarifyButton}
              pressed={kind === 'clarify'}
              expanded={clarifying}
              controls={fieldId}
              onClick={() => setClarifying((open) => !open)}
            >
              {questionWords.clarify}
            </Choice>
            <Choice pressed={kind === 'not_sure'} busy={busy} onClick={() => choose({ kind: 'not_sure' })}>
              {questionWords.notSure}
            </Choice>
          </div>
          {clarifying && (
            <div className="mt-4 grid max-w-[64ch] gap-2.5">
              <label htmlFor={fieldId} className="text-table font-semibold text-ink">
                {questionWords.clarifyLabel}
              </label>
              <textarea
                id={fieldId}
                // Focus follows the officer's own press of Clarify, so it lands in the field they asked for.
                autoFocus
                rows={3}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                className="w-full resize-y rounded-control border border-control bg-panel px-3.5 py-2.5 text-body text-ink"
              />
              <ActionWithReason
                label={questionWords.saveAnswer}
                size="sm"
                busy={busy}
                disabledReason={draft.trim() ? undefined : questionWords.writeFirst}
                onClick={save}
              />
            </div>
          )}
          {answer && <p className="mt-2 text-meta text-ink-muted">{`${questionWords.yourAnswer}: ${answerText(answer)}`}</p>}
        </div>
      </div>
    </article>
  );
}

interface ChoiceProps {
  ref?: Ref<HTMLButtonElement>;
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  busy?: boolean;
  expanded?: boolean;
  controls?: string;
}

/** Draws one answer choice as a 32 px toggle; the chosen one shows a tick as well as the selected look. */
function Choice({ ref, pressed, onClick, children, busy = false, expanded, controls }: ChoiceProps) {
  return (
    <Button
      ref={ref}
      variant="outline"
      size="sm"
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-controls={expanded ? controls : undefined}
      aria-disabled={busy || undefined}
      className={cn(PRESSED, 'aria-disabled:cursor-progress')}
      onClick={onClick}
    >
      {pressed && <Check aria-hidden="true" />}
      {children}
    </Button>
  );
}

/**
 * Holds the Clarify draft. It syncs from a new saved Clarify answer while keeping typed words intact if the officer
 * closes the field or picks another choice, and reports unsaved words only while the field is open.
 */
function useDraft(
  answer: QuestionAnswer | undefined,
  clarifying: boolean,
  onDraftChange: ((text: string) => void) | undefined,
) {
  const savedClarify = answer?.kind === 'clarify' ? (answer.text ?? '') : undefined;
  const [draft, setDraft] = useState(savedClarify ?? '');
  const [syncedClarify, setSyncedClarify] = useState<string | undefined>(savedClarify);
  if (syncedClarify !== savedClarify) {
    setSyncedClarify(savedClarify);
    if (savedClarify !== undefined) setDraft(savedClarify);
  }
  const savedText = savedClarify ?? '';
  const unsaved = clarifying && draft.trim() !== '' && draft.trim() !== savedText.trim() ? draft : '';
  const report = useEffectEvent((text: string) => onDraftChange?.(text));
  useEffect(() => {
    report(unsaved);
  }, [unsaved]);
  return [draft, setDraft] as const;
}

/** Writes a saved answer in words: the choice's own label, or the officer's words for a clarify answer. */
function answerText(answer: QuestionAnswer): string {
  if (answer.kind === 'clarify') return answer.text ?? questionWords.clarify;
  return answer.kind === 'confirm' ? questionWords.confirm : questionWords.notSure;
}
