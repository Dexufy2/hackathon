import { useId, type ReactNode, type Ref } from 'react';
import { ArrowRight, OctagonAlert } from 'lucide-react';
import type { Clause, ClauseReading, PolicyRule, Question } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { prepareWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { readingText } from '@utils/readingText';
import { answerToSave, shownKind, shownText, type AnswerKind, type PendingAnswer, type QuestionAnswer } from './pendingAnswers';
import { ruleLine } from './ruleLines';

// One clarification, framed as a policy decision: where it sits (Clarification 2 of 5, its clause and page), the
// question, what Civic Zero understood, why the answer matters to the test run, then the decision as radio choices
// in the API's own three answers. "Accept the proposed reading" shows only when the reader proposed one; "Write my
// own reading" opens a field for the officer's words; "Not sure" says plainly that it stays recorded as uncertainty
// and never becomes a firm rule. Nothing is saved until Save and continue (or Save answer on the last one).

// The API refuses a written reading over 1,000 characters (it is sent to the AI on Confirm), so the box stops there.
const MAX_CLARIFY = 1000;

export interface ClarificationCardProps {
  question: Question;
  /** Its place among every question asked, from 1. */
  index: number;
  total: number;
  clause?: Clause;
  reading?: ClauseReading;
  /** The rules already read from the question's clause, which the answer decides how to apply. */
  rules: PolicyRule[];
  pending?: PendingAnswer;
  onPending: (pending: PendingAnswer) => void;
  /** True when no other question is open, so saving ends the clarifications. */
  last: boolean;
  busy?: boolean;
  error?: string;
  onSave: (answer: QuestionAnswer) => void;
  onShowPassage: () => void;
  ref?: Ref<HTMLElement>;
}

/** Shows one clarification as a decision and hands the chosen answer to onSave. */
export function ClarificationCard({ ref, ...props }: ClarificationCardProps) {
  const { question, clause, reading, rules, pending, onPending, busy = false, index, total, last, error, onSave, onShowPassage } = props;
  const headingId = useId();
  const fieldId = useId();
  const kind = shownKind(question, pending);
  const text = shownText(question, pending);
  const answer = answerToSave(question, pending);
  const unchanged = answer !== undefined && question.answer !== undefined && sameAnswer(answer, question.answer);
  /** Picks a choice, keeping any words typed for an own reading. */
  const choose = (next: AnswerKind) => onPending({ kind: next, text });
  const reason = (() => {
    if (!kind) return prepareWords.chooseFirst;
    if (!answer) return prepareWords.writeFirst;
    // Long words are kept and refused with a reason, never cut.
    const length = text.trim().length;
    if (kind === 'clarify' && length > MAX_CLARIFY) return prepareWords.ownReadingTooLong(length, MAX_CLARIFY);
    return undefined;
  })();

  return (
    <article
      ref={ref}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="grid gap-5 rounded-panel border border-hairline bg-panel px-5 py-5 design:px-6"
    >
      <header className="grid gap-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-meta font-semibold tabular-nums text-signboard">{prepareWords.clarificationOf(index, total)}</p>
          <span className="inline-flex h-6 items-center rounded-tag border border-quote-frame bg-clause-tab px-2 text-caption font-semibold whitespace-nowrap text-ink">
            {prepareWords.clauseBadge(question.clauseId, clause?.page ?? 1)}
          </span>
          {clause?.heading && <span className="line-clamp-2 text-meta text-ink-muted">{clause.heading}</span>}
        </div>
        <h3 id={headingId} className="max-w-[62ch] text-section text-ink">
          {question.text}
        </h3>
      </header>

      <div className="grid gap-4 design:grid-cols-2">
        <Context label={prepareWords.understoodLabel}>
          <p>{reading?.plainSummary || prepareWords.notInterpreted}</p>
          <PassageLink onClick={onShowPassage} />
        </Context>
        <Context label={prepareWords.whyMatters}>
          {rules.length > 0 ? (
            <>
              <p>{prepareWords.whyRules(rules.length)}</p>
              <ul className="mt-1.5 grid list-disc gap-1 pl-5 marker:text-control">
                {rules.map((rule) => <li key={rule.id}>{ruleLine(rule)}</li>)}
              </ul>
            </>
          ) : (
            <p>{prepareWords.whyNoRule}</p>
          )}
        </Context>
      </div>

      <fieldset className="grid gap-2.5" disabled={busy}>
        <legend className="mb-2.5 text-table font-semibold text-ink">{prepareWords.decision}</legend>
        {question.proposedReading && (
          <Choice name={question.id} value="confirm" checked={kind === 'confirm'} onChoose={choose} title={prepareWords.acceptProposed}>
            <span className="text-ink">{readingText(question.proposedReading)}</span>
          </Choice>
        )}
        <Choice name={question.id} value="clarify" checked={kind === 'clarify'} onChoose={choose} title={prepareWords.writeOwn}>
          {prepareWords.writeOwnHint}
        </Choice>
        {kind === 'clarify' && (
          <div className="grid gap-2 pl-9">
            <label htmlFor={fieldId} className="text-table font-semibold text-ink">
              {prepareWords.ownReadingLabel}
            </label>
            <textarea
              id={fieldId}
              rows={3}
              aria-invalid={text.trim().length > MAX_CLARIFY || undefined}
              value={text}
              onChange={(event) => onPending({ kind: 'clarify', text: event.target.value })}
              className="w-full max-w-[64ch] resize-y rounded-control border border-control bg-panel px-3.5 py-2.5 text-body text-ink"
            />
          </div>
        )}
        <Choice name={question.id} value="not_sure" checked={kind === 'not_sure'} onChoose={choose} title={prepareWords.notSure} tone="unknown">
          {prepareWords.notSureHint}
        </Choice>
      </fieldset>

      {error && (
        <p role="alert" className="flex items-start gap-2 text-table font-semibold text-blocked">
          <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-hairline pt-4">
        <ActionWithReason
          label={last || unchanged ? prepareWords.saveAnswer : prepareWords.saveAndContinue}
          disabledReason={reason}
          busy={busy}
          onClick={() => answer && onSave(answer)}
          className="flex-row-reverse"
        />
      </div>
    </article>
  );
}

/** Tells whether two answers say the same. */
function sameAnswer(a: QuestionAnswer, b: QuestionAnswer): boolean {
  return a.kind === b.kind && (a.text ?? '').trim() === (b.text ?? '').trim();
}

/** A labelled block of context beside the decision. */
function Context({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="grid content-start gap-1.5 rounded-control bg-subtle px-4 py-3 text-table text-ink">
      <h4 className="text-meta font-semibold text-ink-muted">{label}</h4>
      {children}
    </section>
  );
}

/** "View original passage →": turns the original document to the clause and highlights its words. */
export function PassageLink({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex w-fit cursor-pointer items-center gap-1 rounded-tag text-table font-semibold text-signboard underline-offset-3 hover:underline',
        className,
      )}
    >
      {prepareWords.viewPassage}
      <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
    </button>
  );
}

interface ChoiceProps {
  name: string;
  value: AnswerKind;
  checked: boolean;
  onChoose: (value: AnswerKind) => void;
  title: string;
  children: ReactNode;
  tone?: 'unknown';
}

/** Draws one decision as a full-width radio row: the choice in bold, what it means below. */
function Choice({ name, value, checked, onChoose, title, children, tone }: ChoiceProps) {
  const hintId = useId();
  const titleId = useId();
  return (
    <label
      data-checked={checked}
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-control border border-control bg-panel px-3.5 py-3 transition-colors hover:bg-panel-hover',
        'data-[checked=true]:border-signboard data-[checked=true]:bg-selected-soft data-[checked=true]:ring-1 data-[checked=true]:ring-inset data-[checked=true]:ring-signboard',
        tone === 'unknown' && 'data-[checked=true]:border-unknown data-[checked=true]:bg-unknown-tint data-[checked=true]:ring-unknown',
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        aria-labelledby={titleId}
        aria-describedby={hintId}
        onChange={() => onChoose(value)}
        className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-signboard"
      />
      <span className="grid min-w-0 gap-0.5">
        <span id={titleId} className="text-body font-semibold text-ink">{title}</span>
        <span id={hintId} className="text-table text-ink-muted">{children}</span>
      </span>
    </label>
  );
}
