import { useId, useRef, useState } from 'react';
import { SquareCheck } from 'lucide-react';
import type { Citizen, Issue, Result, RetestResult } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { ApprovalLine } from '@components/ApprovalLine/ApprovalLine';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { RecordChange } from '@components/RecordChange/RecordChange';
import { issueStatusWords, retestWords } from '@constants/copy';
import { ProblemLine } from './ProblemLine';
import { settleStateOf, settleWordsOf } from './settleIssues';
import { useRecordFocus } from './useRecordFocus';

// One issue the change touched, settled against this retest: its id and title, what the retest truthfully says about
// its test citizens, and "Mark fixed". Mark fixed asks first, naming the evidence. It is held back, with the reason,
// while the retest still leaves someone blocked by the issue, or someone was not retested, or (for a wording issue)
// the clause still reads as unclear; the API checks again and its own refusal is shown as it is. Once fixed, the row
// shows the Fixed tag and when it was marked, and focus moves to that record.

export type MarkFixedHandler = (issueId: string) => Promise<Result<unknown>>;

interface SettleIssueRowProps {
  issue: Issue;
  /** When the issue was marked fixed, from the project's approvals. */
  fixedAt?: string;
  /** The retested version reads the issue's clause as unclear. */
  clauseUnclear?: boolean;
  result: RetestResult;
  citizens: Citizen[];
  onMarkFixed?: MarkFixedHandler;
}

/** Shows one touched issue with what the retest says about it and Mark fixed, asked first. */
export function SettleIssueRow({ issue, fixedAt, clauseUnclear, result, citizens, onMarkFixed }: SettleIssueRowProps) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirmId = useId();
  const fixed = issue.status === 'fixed';
  const { recordRef, expectRecord } = useRecordFocus(fixed ? `fixed ${fixedAt ?? ''}` : undefined);
  const nameOf = (id: string) => citizens.find((citizen) => citizen.id === id)?.name ?? id;
  const words = settleWordsOf(issue, settleStateOf(issue, result, clauseUnclear), result.toVersion, nameOf);

  /** Asks the API to mark the issue fixed; a refusal keeps the question closed and shows the API's words. */
  const markFixed = async () => {
    if (!onMarkFixed) return;
    setBusy(true);
    setError(null);
    const answer = await onMarkFixed(issue.id);
    setBusy(false);
    if (answer.ok) expectRecord();
    setAsking(false);
    if (!answer.ok) setError(answer.error);
  };

  return (
    <li className="border-b border-hairline py-4 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-num text-meta text-ink-muted tabular-nums">{issue.id}</span>
        <span className="min-w-0 flex-1 basis-48">
          <span className="block text-table font-semibold text-ink">{issue.title}</span>
          <span className="block text-meta text-ink-muted">{words.line}</span>
        </span>
        <RecordChange value={issue.status}>
          {fixed ? (
            <span className="inline-flex h-6 items-center gap-1.5 rounded-tag border border-can/40 bg-can-tint px-2 text-meta font-semibold text-can">
              <SquareCheck aria-hidden="true" className="size-4" />
              {issueStatusWords.fixed}
            </span>
          ) : (
            onMarkFixed && (
              <ActionWithReason
                ref={trigger}
                label={retestWords.markFixed}
                size="sm"
                busy={busy}
                aria-expanded={asking}
                aria-controls={confirmId}
                disabledReason={words.heldReason}
                onClick={() => setAsking(true)}
              />
            )
          )}
        </RecordChange>
      </div>
      <InlineConfirm
        id={confirmId}
        open={asking}
        tone="default"
        busy={busy}
        title={retestWords.markTitle(issue.id)}
        body={words.evidence}
        confirmLabel={retestWords.markConfirm(issue.id)}
        returnFocusRef={trigger}
        onCancel={() => setAsking(false)}
        onConfirm={() => void markFixed()}
      />
      {error && <ProblemLine className="mt-2">{error}</ProblemLine>}
      {fixed && (
        <div ref={recordRef} tabIndex={-1} className="mt-2">
          <ApprovalLine what={retestWords.markedFixed(issue.id)} at={fixedAt} />
        </div>
      )}
    </li>
  );
}
