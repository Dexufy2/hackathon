import { useId } from 'react';
import { ArrowRight } from 'lucide-react';
import { ActionBar, ActionBarActions, ActionBarLead } from '@components/ActionBar/ActionBar';
import { Button } from '@components/ui/button';
import type { ListedIssue } from '@domain/issues';
import { cn } from '@utils/cn';
import { figureClass } from '@utils/figure';
import { fixAllAction, openCounts } from './batchSelection';
import { batchFixWords } from './issuesCopy';

// Click 1 of the remediation loop, in the bar pinned to the foot of the step where every step keeps its next step: the
// open issues by severity on the left, and one "Fix all open issues (N)" button, the primary action, on the right. The
// officer never has to open every issue first.
// Pressing it opens Refine with the proposed amendments; nothing in the policy changes until the officer approves them.

interface BatchFixPanelProps {
  issues: readonly ListedIssue[];
  /** Opens Refine to draft amendments for these issues. */
  onFix: (issueIds: string[]) => void;
}

const COUNT_TONES = { open: 'bg-signboard', critical: 'bg-blocked', medium: 'bg-side-effect', low: 'bg-ink-muted' } as const;

/** Shows the open-issue counts and the one fix button in the step's pinned action bar. */
export function BatchFixPanel({ issues, onFix }: BatchFixPanelProps) {
  const headingId = useId();
  const counts = openCounts(issues);
  const action = fixAllAction(issues);
  const cells = [
    { key: 'open', label: batchFixWords.open, value: counts.open },
    { key: 'critical', label: batchFixWords.critical, value: counts.bySeverity.critical },
    { key: 'medium', label: batchFixWords.medium, value: counts.bySeverity.medium },
    { key: 'low', label: batchFixWords.low, value: counts.bySeverity.low },
  ] as const;

  return (
    <ActionBar aria-labelledby={headingId}>
      <ActionBarLead className="gap-x-6 gap-y-1.5">
        <h2 id={headingId} className="text-title text-ink">{batchFixWords.heading}</h2>
        <dl aria-label={batchFixWords.countsLabel} className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {cells.map((cell) => (
            <div key={cell.key} className="flex items-center gap-1.5">
              <dt className="flex items-center gap-1.5 text-meta text-ink-muted">
                <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', COUNT_TONES[cell.key])} />
                {cell.label}
              </dt>
              <dd className={cn(figureClass, 'text-title text-ink')}>{cell.value}</dd>
            </div>
          ))}
        </dl>
      </ActionBarLead>
      <ActionBarActions>
        {action ? (
          <Button onClick={() => onFix(action.issueIds)}>
            {action.label}
            <ArrowRight aria-hidden="true" data-icon="inline-end" />
          </Button>
        ) : (
          <p className="text-table text-ink">{batchFixWords.allSettled}</p>
        )}
      </ActionBarActions>
    </ActionBar>
  );
}
