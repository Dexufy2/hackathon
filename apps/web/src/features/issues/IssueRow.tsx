import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { RecordChange } from '@components/RecordChange/RecordChange';
import { SeverityBadge } from '@components/SeverityBadge/SeverityBadge';
import { issuesWords } from '@constants/copy';
import type { ListedIssue } from '@domain/issues';
import { cn } from '@utils/cn';
import { ClauseChip, IssueStatusTag, IssueTypeTag } from './IssueTags';
import { batchFixWords } from './issuesCopy';

// One issue row in the left triage queue: clear severity badge + ID + status across the top, crisp bold title in the
// middle, and clause chip + affected reach + type along the bottom. The open row carries a full 2 px inset Signboard
// border with its focus ring 6 px inside so focus is always unmistakable. An open issue also carries a checkbox beside
// the link, which picks it for the batch fix; the checkbox sits outside the link so each has its own focus stop.

const ROW =
  'grid gap-2 border-b border-hairline px-4 py-4 text-ink no-underline transition-colors hover:bg-panel-hover focus-visible:-outline-offset-2';
const OPEN =
  'bg-selected shadow-[inset_0_0_0_2px_var(--color-signboard)] hover:bg-selected focus-visible:-outline-offset-[6px]';

interface IssueRowProps {
  issue: ListedIssue;
  /** How many of its test citizens are still in the test. */
  reach: number;
  /** Marks the issue whose detail is open. */
  selected?: boolean;
  /** Given, the row sits in the batch-fix list: an open issue carries its checkbox (onToggle), a fixed one only lines up. */
  batch?: { checked: boolean; onToggle?: () => void };
}

/** Shows one issue as a scannable triage link row; the open row is marked current and scrolled into view. */
export function IssueRow({ issue, reach, selected = false, batch }: IssueRowProps) {
  const onToggle = batch?.onToggle;
  const row = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (selected) row.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);
  return (
    <li className={cn(batch && 'relative')}>
      {batch && onToggle && (
        <input
          type="checkbox"
          checked={batch.checked}
          onChange={onToggle}
          aria-label={batchFixWords.include(issue.id)}
          className="absolute top-4.5 left-4 z-10 size-4.5 cursor-pointer accent-signboard"
        />
      )}
      <Link
        ref={row}
        to={encodeURIComponent(issue.id)}
        aria-current={selected ? 'page' : undefined}
        className={cn(ROW, selected && OPEN, batch && 'pl-11')}
      >
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={issue.severity} />
            <span className="font-num text-meta text-ink-muted tabular-nums">{issue.id}</span>
          </span>
          <RecordChange value={issue.status}>
            <IssueStatusTag status={issue.status} />
          </RecordChange>
        </span>
        <span className="text-body leading-snug font-semibold text-ink">{issue.title}</span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-meta text-ink-muted">
          <ClauseChip clauseId={issue.clauseId} />
          <span>{issuesWords.affects(reach)}</span>
          {issue.type === 'judgement' && <IssueTypeTag type={issue.type} />}
        </span>
      </Link>
    </li>
  );
}
