import { RotateCcw, SquareCheck } from 'lucide-react';
import type { IssueStatus } from '@civic/core';
import { issueStatusWords, issueTypeWords, words } from '@constants/copy';
import type { IssueType } from './issueFilterRules';

// The small labels an issue carries in its row and its header: its status, its type and the clause it is about.
// Fixed is green with a ticked square and Reopened carries a turn-back arrow, so neither leans on colour; New and Open
// are plain words.

const TAG = 'inline-flex h-6 items-center gap-1.5 rounded-tag border px-2 text-meta whitespace-nowrap';
const PLAIN = 'border-hairline bg-panel font-normal text-ink-muted';

/** Shows an issue's status as a tag: a plain word, or a sign plus the word for Fixed and Reopened. */
export function IssueStatusTag({ status }: { status: IssueStatus }) {
  if (status === 'fixed') {
    return (
      <span className={`${TAG} border-can/40 bg-can-tint font-semibold text-can`}>
        <SquareCheck aria-hidden="true" className="size-3.5 shrink-0" />
        {issueStatusWords.fixed}
      </span>
    );
  }
  if (status === 'reopened') {
    return (
      <span className={`${TAG} border-control bg-panel font-semibold text-ink`}>
        <RotateCcw aria-hidden="true" className="size-3.5 shrink-0" />
        {issueStatusWords.reopened}
      </span>
    );
  }
  return <span className={`${TAG} ${PLAIN}`}>{issueStatusWords[status]}</span>;
}

/** Shows whether rules confirmed an issue or it needs the officer's judgement. */
export function IssueTypeTag({ type }: { type: IssueType }) {
  return <span className={`${TAG} ${PLAIN}`}>{issueTypeWords[type]}</span>;
}

/** Names the clause an issue is about on a small tab of policy paper, as in "Clause 10". */
export function ClauseChip({ clauseId }: { clauseId: string }) {
  return (
    <span className="inline-flex h-5.5 items-center rounded-tag border border-quote-frame bg-policy-paper px-1.5 text-caption font-semibold whitespace-nowrap text-ink">
      {`${words.clause} ${clauseId}`}
    </span>
  );
}
