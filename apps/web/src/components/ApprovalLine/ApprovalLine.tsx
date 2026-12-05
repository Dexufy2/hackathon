import { UserCheck } from 'lucide-react';
import { approvalWords } from '@constants/copy';
import { cn } from '@utils/cn';

// The quiet record of a person's decision, on the subtle background with a person sign, as in "Approved by Nur Aisyah
// binti Rahman, 6 Dec 2026, 14:02". Refine, Retest and the Report's sign-off use it, and it replaces the dashed
// "Suggested by AI" frame once a person has approved the AI's words.

const WHEN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export interface ApprovalLineProps {
  /** What was decided, such as "Approved" or "Confirmed the reading of version 1". */
  what: string;
  /** When, as an ISO time; shown in the officer's local time. */
  at?: string;
  /** Who decided. */
  by?: string;
  className?: string;
}

/** Shows who decided what and when, leaving out whatever isn't known or can't be read as a time. */
export function ApprovalLine({ what, at, by, className }: ApprovalLineProps) {
  const when = readableTime(at);
  return (
    <p className={cn('flex items-start gap-2 rounded-control border border-hairline bg-subtle px-2.5 py-2 text-meta text-ink-muted', className)}>
      <UserCheck aria-hidden="true" className="mt-px size-4 shrink-0" />
      <span>
        {by ? `${what} ${approvalWords.by} ${by}` : what}
        {when && (
          <>
            {', '}
            <time dateTime={at}>{when}</time>
          </>
        )}
      </span>
    </p>
  );
}

/** Writes an ISO time as "6 Dec 2026, 14:02", or undefined when there is none or it isn't a real time. */
function readableTime(at: string | undefined): string | undefined {
  if (!at) return undefined;
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? undefined : WHEN.format(date);
}
