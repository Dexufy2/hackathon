import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { Check } from 'lucide-react';
import type { Question } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { Button } from '@components/ui/button';
import { questionWords } from '@constants/copy';
import { cn } from '@utils/cn';

// One question the reader asks about a clause: the clause quoted, the plain question, what the reader proposes, and
// the three answers the API takes. "Yes, that's right" accepts the proposed reading (only offered when there is one),
// "Clarify" opens a short field for the officer's own words, and "Not sure" leaves it open. The answer goes out
// through onAnswer in the API's own shape, ready for PATCH /api/projects/:id/questions/:qid. The typed Clarify words
// are reported through onDraftChange until the saved answer matches them, so a screen can ask before they are lost.
// The card can take focus itself (ref, tabIndex -1), so Refine can move the officer to the first question.

/** An answer as the API takes it: confirm, clarify with the officer's words, or not_sure. */
export type QuestionAnswer = NonNullable<Question['answer']>;

/** ClauseRow's columns: a 376 px quote column at 1280 and 400 px at the design width, then the question. */
const CLAUSE_COLUMNS = 'grid-cols-[376px_minmax(0,1fr)] design:grid-cols-[400px_minmax(0,1fr)]';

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
   * Called with the typed Clarify words that aren't saved yet, and with '' once the saved answer matches them (or
   * nothing is typed). It runs on mount and whenever that changes. A save that fails leaves the words unsaved.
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
  const [draft, setDraft] = useDraft(answer, onDraftChange);
  const kind = answer?.kind;

  /** Hands an answer over unless one is already saving. */
  const choose = (next: QuestionAnswer) => {
    if (!busy) onAnswer(next);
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
            <p className="mt-1 text-table text-ink-muted">
              {`${questionWords.proposedReading}: `}
              <span className="text-ink">{question.proposedReading}</span>
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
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
            <div className="mt-3 grid max-w-[60ch] gap-2">
              <label htmlFor={fieldId} className="text-table font-semibold text-ink">
                {questionWords.clarifyLabel}
              </label>
              <textarea
                id={fieldId}
                // Focus follows the officer's own press of Clarify, so it lands in the field they asked for.
                autoFocus
                rows={2}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                className="w-full resize-y rounded-control border border-control bg-panel px-3 py-2 text-body text-ink"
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
 * Holds the Clarify draft. It starts from the saved answer and takes up a new one when the saved kind or words change
 * (not when the same answer arrives as a fresh object), and reports the words that aren't saved yet.
 */
function useDraft(answer: QuestionAnswer | undefined, onDraftChange: ((text: string) => void) | undefined) {
  const savedText = answer?.kind === 'clarify' ? (answer.text ?? '') : '';
  const savedKey = `${answer?.kind ?? ''}
${savedText}`;
  const [draft, setDraft] = useState(savedText);
  const [syncedKey, setSyncedKey] = useState(savedKey);
  if (syncedKey !== savedKey) {
    setSyncedKey(savedKey);
    setDraft(savedText);
  }
  const unsaved = draft.trim() !== '' && draft.trim() !== savedText.trim() ? draft : '';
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
