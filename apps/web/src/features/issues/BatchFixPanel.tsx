import { useId } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@components/ui/button';
import type { ListedIssue } from '@domain/issues';
import { cn } from '@utils/cn';
import { fixAllAction, openCounts } from './batchSelection';
import { batchFixWords } from './issuesCopy';

// Click 1 of the remediation loop, above the issue workspace: the open issues by severity and one "Fix all open issues
// (N)" button. The officer never has to open every issue first. Pressing it opens Refine, where one AI call drafts the
// amendments; nothing in the policy changes until the officer approves them there.

interface BatchFixPanelProps {
  issues: readonly ListedIssue[];
  /** Opens Refine to draft amendments for these issues. */
  onFix: (issueIds: string[]) => void;
}

const COUNT_TONES = { open: 'bg-signboard', critical: 'bg-blocked', medium: 'bg-side-effect', low: 'bg-ink-muted' } as const;

/** Shows the open-issue counts and the one fix button. */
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
    <section aria-labelledby={headingId} className="rounded-panel border border-hairline bg-panel px-5 py-5 design:px-6">
      <h2 id={headingId} className="text-section text-ink">{batchFixWords.heading}</h2>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <dl aria-label={batchFixWords.countsLabel} className="grid w-full min-w-0 grid-cols-4 gap-2 sm:max-w-md">
          {cells.map((cell) => (
            <div key={cell.key} className="min-w-0 border-l border-hairline pl-3 first:border-l-0 first:pl-0">
              <dt className="flex items-center gap-1.5 text-meta text-ink-muted">
                <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', COUNT_TONES[cell.key])} />
                {cell.label}
              </dt>
              <dd className="mt-0.5 font-num text-count text-ink tabular-nums">{cell.value}</dd>
            </div>
          ))}
        </dl>
        {action ? (
          <Button size="lg" className="h-11 shrink-0 px-5 text-body" onClick={() => onFix(action.issueIds)}>
            {action.label}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        ) : (
          <p className="text-body text-ink">{batchFixWords.allSettled}</p>
        )}
      </div>
    </section>
  );
}
