import { useId } from 'react';
import { Check, Circle, CircleQuestionMark, type LucideIcon } from 'lucide-react';
import type { ClauseId, PolicyModel } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { ApprovalLine } from '@components/ApprovalLine/ApprovalLine';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { RecordChange } from '@components/RecordChange/RecordChange';
import { Button } from '@components/ui/button';
import { prepareWords } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';
import { confirmUsesAi, countRead, markOf, openQuestions, type ClauseMark } from './readingFacts';

// The reading check bar across the top of Prepare: how many clauses were read, one chip per clause (✓ a rule, ○ no
// rule needed, ? needs your answer) that takes the officer to its clause, the legend, and the always-reachable
// "2 questions left" with "Confirm this reading", held back with its reason until nothing is left to answer and no
// Clarify words wait unsaved. When an answer is Clarify or Not sure, a line says Confirm uses AI. While the policy is
// read it shows the job's progress line instead of the chips; a failed reading shows why, with Try again when there is
// something to try, and a line that says reading again uses AI. Once the reading is confirmed, the bar shows that
// record and the way on to Population.

const MARKS: Record<ClauseMark, { Icon: LucideIcon; chip: string; icon: string }> = {
  rule: { Icon: Check, chip: 'border-hairline bg-panel', icon: 'text-can' },
  no_rule: { Icon: Circle, chip: 'border-hairline bg-panel', icon: 'text-ink-muted' },
  ask: { Icon: CircleQuestionMark, chip: 'border-dashed border-unknown bg-unknown-tint', icon: 'text-unknown' },
};

/** What the bar knows about the reading job: running (with its line) or failed (with its event). */
export interface BarJob {
  state: 'idle' | 'running' | 'failed';
  /** The line while running, such as "Reading clauses 1 to 12" or "Uploading policy.pdf". */
  line?: string;
  /** The failed event, for its message. */
  failed?: JobEvent;
}

export interface ReadingCheckBarProps {
  /** The reading's model; null until a policy has been read. */
  model: PolicyModel | null;
  /** Set once the reading is confirmed: the record's words and time. */
  confirmed?: { what: string; at?: string };
  job: BarJob;
  /** The clauses whose questions hold Clarify words that aren't saved; Confirm waits for them. */
  unsavedClauses?: string[];
  confirming?: boolean;
  /** While a timed-out Confirm is checked, Confirm waits with "Still confirming the reading…". */
  stillConfirming?: boolean;
  onChip: (clauseId: ClauseId) => void;
  onConfirm: () => void;
  /** Given, a failed reading offers Try again. */
  onRetry?: () => void;
  onNext: () => void;
}

/** Shows the reading check bar: the read count and chips, or the job's line, then the questions left and Confirm. */
export function ReadingCheckBar(props: ReadingCheckBarProps) {
  const { model, confirmed, job } = props;
  return (
    <section
      aria-label={prepareWords.checkLabel}
      className="flex flex-none flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-panel border border-hairline bg-panel px-4 py-3"
    >
      <div className="min-w-0 flex-1">
        {job.state === 'idle' && model ? <ChipStrip model={model} onChip={props.onChip} /> : <JobLine job={job} onRetry={props.onRetry} />}
      </div>
      {confirmed ? <ConfirmedRecord confirmed={confirmed} onNext={props.onNext} /> : <ConfirmAction {...props} />}
    </section>
  );
}

/** Shows the reading job's line: its progress while running, or why it stopped, with Try again when given. */
function JobLine({ job, onRetry }: { job: BarJob; onRetry?: () => void }) {
  if (job.state === 'idle') return null;
  const last: JobEvent | undefined = job.state === 'failed' ? job.failed : job.line ? { type: 'progress', message: job.line } : undefined;
  return (
    <JobProgressLine
      status={job.state}
      last={last}
      runningText={prepareWords.reading}
      failedText={prepareWords.readingStopped}
      actions={job.state === 'failed' && onRetry && <TryAgain onRetry={onRetry} />}
    />
  );
}

/** Shows Try again with the line that says reading again uses AI, since every Try again here starts a new reading. */
function TryAgain({ onRetry }: { onRetry: () => void }) {
  const noteId = useId();
  return (
    <div className="grid justify-items-end gap-1">
      <Button variant="outline" size="sm" aria-describedby={noteId} onClick={onRetry}>
        {prepareWords.tryAgain}
      </Button>
      <p id={noteId} className="max-w-[230px] text-right text-table text-ink-muted">
        {prepareWords.readingUsesAi}
      </p>
    </div>
  );
}

/** Shows "13 of 13 clauses read" and one chip per clause, with the legend of the three marks. */
function ChipStrip({ model, onChip }: { model: PolicyModel; onChip: (clauseId: ClauseId) => void }) {
  return (
    <div className="grid gap-1.5">
      <ul className="flex flex-wrap gap-1">
        {model.clauses.map((clause) => (
          <li key={clause.id}>
            <ClauseChip clauseId={clause.id} mark={markOf(model, clause.id)} onChip={onChip} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-table font-semibold text-ink">{prepareWords.clausesRead(countRead(model), model.clauses.length)}</p>
        <Legend />
      </div>
    </div>
  );
}

/** Draws one clause's chip: its number and mark, named in words, taking the officer to the clause. */
function ClauseChip({ clauseId, mark, onChip }: { clauseId: ClauseId; mark: ClauseMark; onChip: (clauseId: ClauseId) => void }) {
  const look = MARKS[mark];
  const name = prepareWords.chip(clauseId, prepareWords.marks[mark]);
  return (
    <button
      type="button"
      aria-label={name}
      title={name}
      onClick={() => onChip(clauseId)}
      className={`inline-flex h-7 min-w-7 items-center gap-1 rounded-tag border px-1.5 font-num text-meta tabular-nums text-ink hover:border-control design:h-8 design:min-w-8 ${look.chip}`}
    >
      {clauseId}
      <RecordChange value={mark} className="inline-flex">
        <look.Icon aria-hidden="true" className={`size-3.5 shrink-0 ${look.icon}`} />
      </RecordChange>
    </button>
  );
}

/** Names the three marks once, under the chips. */
function Legend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-ink-muted">
      {(Object.keys(MARKS) as ClauseMark[]).map((mark) => {
        const { Icon, icon } = MARKS[mark];
        return (
          <li key={mark} className="inline-flex items-center gap-1">
            <Icon aria-hidden="true" className={`size-3.5 shrink-0 ${icon}`} />
            {prepareWords.marks[mark]}
          </li>
        );
      })}
    </ul>
  );
}

/** Shows "2 questions left" and Confirm this reading, held back with the reason until it can run. */
function ConfirmAction({ model, job, unsavedClauses = [], confirming = false, stillConfirming = false, onConfirm }: ReadingCheckBarProps) {
  const noteId = useId();
  const open = model ? openQuestions(model).length : 0;
  const reason = holdReason({ model, job, open, unsavedClauses, stillConfirming });
  const aiNote = !reason && model && confirmUsesAi(model) ? prepareWords.confirmUsesAi : undefined;
  return (
    <div className="flex flex-none items-start gap-4">
      {model && job.state !== 'running' && (
        <p className="pt-2.5 text-table font-semibold tabular-nums text-ink">{prepareWords.questionsLeft(open)}</p>
      )}
      <div className="grid justify-items-end gap-1">
        <ActionWithReason
          label={prepareWords.confirm}
          disabledReason={reason}
          busy={confirming}
          onClick={onConfirm}
          aria-describedby={aiNote ? noteId : undefined}
          className="max-w-[230px] flex-col items-end text-right"
        />
        {aiNote && (
          <p id={noteId} className="max-w-[230px] text-right text-table text-ink-muted">
            {aiNote}
          </p>
        )}
      </div>
    </div>
  );
}

interface HoldFacts {
  model: PolicyModel | null;
  job: BarJob;
  open: number;
  unsavedClauses: string[];
  stillConfirming: boolean;
}

/** Says why Confirm can't run yet, or undefined when it can. */
function holdReason({ model, job, open, unsavedClauses, stillConfirming }: HoldFacts): string | undefined {
  if (job.state === 'running') return prepareWords.waitForReading;
  if (!model) return prepareWords.noPdfYet;
  if (stillConfirming) return prepareWords.stillConfirming;
  if (unsavedClauses.length > 0) return prepareWords.saveFirst(unsavedClauses);
  return open > 0 ? prepareWords.answerFirst(open) : undefined;
}

/** Shows the confirmation record and the way on to Population. */
function ConfirmedRecord({ confirmed, onNext }: { confirmed: { what: string; at?: string }; onNext: () => void }) {
  return (
    <div className="flex flex-none items-center gap-3">
      <ApprovalLine what={confirmed.what} at={confirmed.at} />
      <Button onClick={onNext}>{prepareWords.goToPopulation}</Button>
    </div>
  );
}
