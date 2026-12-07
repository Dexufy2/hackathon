import { useId } from 'react';
import { ArrowRight } from 'lucide-react';
import type { PolicyModel } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { ApprovalLine } from '@components/ApprovalLine/ApprovalLine';
import { Button } from '@components/ui/button';
import { prepareWords } from '@constants/copy';
import { cn } from '@utils/cn';
import type { BarJob } from './ReadingStatus';
import { confirmUsesAi } from './readingFacts';
import { reviewCounts } from './reviewFacts';

// The bar that stays at the foot of the review: how many clarifications are resolved (and how many stay marked as
// uncertain) on the left, and Confirm & continue on the right, held back with its reason until it can run. When
// confirming will call the AI (an answer is "Write my own reading" or "Not sure") it says so, with the cost line.
// Once confirmed it shows the confirmation record and the way on to Population.

export interface ConfirmFooterProps {
  model: PolicyModel | null;
  confirmed?: { what: string; at?: string };
  job: BarJob;
  /** The clauses whose clarifications hold a choice or words that aren't saved; Confirm waits for them. */
  unsavedClauses?: string[];
  confirming?: boolean;
  stillConfirming?: boolean;
  onConfirm: () => void;
  onNext: () => void;
}

/** Shows the sticky confirmation footer. */
export function ConfirmFooter(props: ConfirmFooterProps) {
  return (
    <section
      aria-label={prepareWords.footerLabel}
      className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 rounded-panel border border-hairline bg-panel px-4 py-3 sm:px-5 sm:py-3.5 shadow-[0_-4px_16px_rgb(21_32_46/0.08)] design:px-6"
    >
      {props.confirmed ? <ConfirmedRecord confirmed={props.confirmed} onNext={props.onNext} /> : <ConfirmAction {...props} />}
    </section>
  );
}

/** The progress on the left and Confirm & continue on the right. */
function ConfirmAction({ model, job, unsavedClauses = [], confirming = false, stillConfirming = false, onConfirm }: ConfirmFooterProps) {
  const noteId = useId();
  const counts = model ? reviewCounts(model) : null;
  const reason = holdReason({ hasModel: Boolean(model), job, open: counts?.open ?? 0, unsavedClauses, stillConfirming });
  const aiNote = !reason && model && confirmUsesAi(model) ? prepareWords.confirmUsesAi : undefined;
  return (
    <>
      <div className="min-w-0">{counts && job.state !== 'running' && <Progress resolved={counts.resolved} total={counts.questions} uncertain={counts.uncertain} />}</div>
      <div className="grid justify-items-start gap-1 sm:justify-items-end">
        <ActionWithReason
          label={prepareWords.confirm}
          disabledReason={reason}
          busy={confirming}
          onClick={onConfirm}
          aria-describedby={aiNote ? noteId : undefined}
          className="flex-row-reverse justify-end text-left sm:text-right"
        />
        {aiNote && (
          <p id={noteId} className="text-meta text-ink-muted sm:text-right">
            {aiNote}
          </p>
        )}
      </div>
    </>
  );
}

/** "3 of 5 questions resolved", a segmented meter, and how many stay marked as uncertain. */
function Progress({ resolved, total, uncertain }: { resolved: number; total: number; uncertain: number }) {
  if (total === 0) return <p className="text-table font-semibold text-ink">{prepareWords.noQuestionsToResolve}</p>;
  return (
    <div className="grid gap-1.5">
      <p className="text-table font-semibold tabular-nums text-ink">
        {prepareWords.resolvedOf(resolved, total)}
        {uncertain > 0 && <span className="font-normal text-ink-muted">{` · ${prepareWords.uncertainNote(uncertain)}`}</span>}
      </p>
      <span aria-hidden="true" className="flex w-full max-w-60 gap-1">
        {Array.from({ length: total }, (_, at) => (
          <span key={at} className={cn('h-1.5 flex-1 rounded-full', at < resolved ? 'bg-can' : 'bg-hairline')} />
        ))}
      </span>
    </div>
  );
}

interface HoldFacts {
  hasModel: boolean;
  job: BarJob;
  open: number;
  unsavedClauses: string[];
  stillConfirming: boolean;
}

/** Says why Confirm can't run yet, or undefined when it can. */
function holdReason({ hasModel, job, open, unsavedClauses, stillConfirming }: HoldFacts): string | undefined {
  if (job.state === 'running') return prepareWords.waitForReading;
  if (!hasModel) return prepareWords.noPdfYet;
  if (stillConfirming) return prepareWords.stillConfirming;
  if (unsavedClauses.length > 0) return prepareWords.saveFirst(unsavedClauses);
  return open > 0 ? prepareWords.answerFirst(open) : undefined;
}

/** Shows the confirmation record and the way on to Population. */
function ConfirmedRecord({ confirmed, onNext }: { confirmed: { what: string; at?: string }; onNext: () => void }) {
  return (
    <>
      <ApprovalLine what={confirmed.what} at={confirmed.at} />
      <Button onClick={onNext}>
        {prepareWords.goToPopulation}
        <ArrowRight aria-hidden="true" data-icon="inline-end" />
      </Button>
    </>
  );
}
