import type { Ref } from 'react';
import type { Clause, ClauseReading, PolicyRule, Question } from '@civic/core';
import { Button } from '@components/ui/button';
import { prepareWords, words } from '@constants/copy';
import { cn } from '@utils/cn';
import { readingText } from '@utils/readingText';
import { PassageLink } from './ClarificationCard';
import { answerText, clauseStatus, type ClauseStatusKey } from './reviewFacts';
import { RuleTable } from './RuleTable';

// One clause in four layers the officer can scan: the header (number, title, page and status pills), Civic Zero's
// plain-English interpretation, the rules extracted from it as compact tables, then the source and actions. The
// policy's own words are not repeated here: "View original passage" highlights them in the document beside the
// cards. While the reading is open, a clause with a question offers Confirm interpretation (accepting the proposed
// reading, when there is one) and Edit interpretation (writing the officer's own reading in its clarification).

const STATUS_LOOK: Record<ClauseStatusKey, string> = {
  rule: 'border-can/40 bg-can-tint text-can',
  no_rule: 'border-hairline bg-not-covered-tint text-not-covered',
  unclear: 'border-dashed border-unknown bg-unknown-tint text-unknown',
  unread: 'border-dashed border-unknown bg-unknown-tint text-unknown',
};

export interface ClauseCardProps {
  clause: Clause;
  reading?: ClauseReading;
  rules: PolicyRule[];
  /** The questions asked about this clause, answered or not. */
  questions: Question[];
  /** Once confirmed, the card only records: no actions. */
  confirmed: boolean;
  focused?: boolean;
  /** The question whose answer is being saved. */
  saving?: string;
  busy?: boolean;
  onFocus?: () => void;
  onShowPassage: () => void;
  onConfirmInterpretation: (questionId: string) => void;
  onEditInterpretation: (questionId: string) => void;
  onChangeAnswer: (questionId: string) => void;
  ref?: Ref<HTMLElement>;
}

/** Shows one clause as header, interpretation, extracted rules, and source and actions. */
export function ClauseCard({ ref, ...props }: ClauseCardProps) {
  const { clause, reading, rules, questions, confirmed, focused, onFocus, onShowPassage } = props;
  const status = clauseStatus(reading);
  const open = questions.find((question) => !question.answer);
  const answered = questions.filter((question) => question.answer);
  return (
    <article
      ref={ref}
      tabIndex={-1}
      aria-label={`${words.clause} ${clause.id}`}
      data-focused={focused}
      onFocus={onFocus}
      className="grid gap-4 rounded-panel border border-hairline bg-panel px-5 py-4.5 transition-colors data-[focused=true]:border-signboard/60 data-[focused=true]:bg-selected-soft design:px-6"
    >
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <h3 className="min-w-0 text-title text-ink">
          {`${words.clause} ${clause.id}`}
          {clause.heading && <span className="font-normal text-ink-muted">{` · ${clause.heading}`}</span>}
        </h3>
        <ul className="flex flex-wrap items-center gap-1.5">
          <Pill className="border-hairline bg-subtle text-ink-muted tabular-nums">{prepareWords.pagePill(clause.page)}</Pill>
          <Pill className={STATUS_LOOK[status]}>{prepareWords.status[status]}</Pill>
          {open && !confirmed && <Pill className="border-side-effect/40 bg-side-effect-tint text-side-effect">{prepareWords.needsAnswer}</Pill>}
          {answered.some((question) => question.answer?.kind === 'not_sure') && (
            <Pill className="border-dashed border-unknown bg-unknown-tint text-unknown">{prepareWords.uncertain}</Pill>
          )}
        </ul>
      </header>

      <section className="grid gap-1">
        <p className="max-w-policy text-body leading-relaxed text-ink">{reading?.plainSummary || prepareWords.notInterpreted}</p>
        {open?.proposedReading && !confirmed && (
          <p className="max-w-policy text-table text-ink-muted">
            {`${prepareWords.proposedReading}: `}
            <span className="text-ink">{readingText(open.proposedReading)}</span>
          </p>
        )}
        {answered.map((question) => (
          <p key={question.id} className="max-w-policy text-table text-ink-muted">
            {`${prepareWords.yourAnswer}: `}
            <span className="text-ink">{answerText(question)}</span>
          </p>
        ))}
        {(reading?.notModelled?.length ?? 0) > 0 && (
          <p className="max-w-policy text-table text-ink-muted">
            {`${prepareWords.notModelled}: `}
            <span className="text-ink">{reading?.notModelled?.join('; ')}</span>
          </p>
        )}
      </section>

      {rules.length > 0 && (
        <section className="grid gap-2">
          <h4 className="text-meta font-semibold text-ink-muted">{prepareWords.extractedRule(rules.length)}</h4>
          {rules.map((rule) => <RuleTable key={rule.id} rule={rule} className="max-w-policy" />)}
        </section>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-hairline pt-3.5">
        <PassageLink onClick={onShowPassage} />
        {!confirmed && <CardActions {...props} open={open} answered={answered} />}
      </footer>
    </article>
  );
}

type CardActionsProps = Omit<ClauseCardProps, 'ref'> & { open?: Question; answered: Question[] };

/** Confirm interpretation and Edit interpretation for an open question; Change answer once it is answered. */
function CardActions({ open, answered, saving, busy = false, onConfirmInterpretation, onEditInterpretation, onChangeAnswer }: CardActionsProps) {
  if (open) {
    const savingThis = saving === open.id;
    return (
      <div className="flex flex-wrap gap-2">
        {open.proposedReading && (
          <Button
            variant="outline"
            size="sm"
            aria-disabled={busy || savingThis || undefined}
            aria-busy={savingThis || undefined}
            className="aria-disabled:cursor-progress"
            onClick={() => !busy && !savingThis && onConfirmInterpretation(open.id)}
          >
            {prepareWords.confirmInterpretation}
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => onEditInterpretation(open.id)}>
          {prepareWords.editInterpretation}
        </Button>
      </div>
    );
  }
  const first = answered[0];
  if (!first) return null;
  return (
    <Button variant="ghost" size="sm" className="text-signboard underline underline-offset-3 hover:bg-transparent" onClick={() => onChangeAnswer(first.id)}>
      {prepareWords.changeAnswer}
    </Button>
  );
}

/** One metadata pill in the card header. */
function Pill({ className, children }: { className?: string; children: string }) {
  return (
    <li className={cn('inline-flex h-6 items-center rounded-tag border px-2 text-caption font-semibold whitespace-nowrap', className)}>
      {children}
    </li>
  );
}
