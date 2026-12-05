import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { SeverityBadge } from '@components/SeverityBadge/SeverityBadge';
import { RecordChange } from '@components/RecordChange/RecordChange';
import { issuesWords } from '@constants/copy';
import type { ListedIssue } from '@domain/issues';
import { cn } from '@utils/cn';
import { ClauseChip, IssueStatusTag, IssueTypeTag } from './IssueTags';

// One issue in the list: its severity, ID and status, its title, then the clause chip, how many test citizens it
// affects and its type. The row is a link to the issue's own page (issues/:issueId, relative to the Issues route), so
// it can be opened in a new tab; the open one is marked current and kept in view. The open row's blue marker is a 2 px
// inset line, so its focus ring sits 4 px further in, where it can't hide on top of the marker.

const ROW =
  'grid gap-1 border-b border-hairline px-3.5 py-2.5 text-ink no-underline hover:bg-panel-hover focus-visible:-outline-offset-2';
const OPEN = 'bg-selected shadow-[inset_0_0_0_2px_var(--color-signboard)] hover:bg-selected focus-visible:-outline-offset-[6px]';

interface IssueRowProps {
  issue: ListedIssue;
  /** How many of its test citizens are still in the test. */
  reach: number;
  /** Marks the issue whose detail is open. */
  selected?: boolean;
}

/** Shows one issue as a link row; the open row is marked current and scrolled into view. */
export function IssueRow({ issue, reach, selected = false }: IssueRowProps) {
  const row = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (selected) row.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);
  return (
    <li>
      <Link
        ref={row}
        to={encodeURIComponent(issue.id)}
        aria-current={selected ? 'page' : undefined}
        className={cn(ROW, selected && OPEN)}
      >
        <span className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={issue.severity} />
          <span className="font-num text-meta text-ink-muted tabular-nums">{issue.id}</span>
          <RecordChange value={issue.status}>
            <IssueStatusTag status={issue.status} />
          </RecordChange>
        </span>
        <span className="text-body leading-5 font-semibold">{issue.title}</span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-ink-muted">
          <ClauseChip clauseId={issue.clauseId} />
          <span>{issuesWords.affects(reach)}</span>
          <IssueTypeTag type={issue.type} />
        </span>
      </Link>
    </li>
  );
}
