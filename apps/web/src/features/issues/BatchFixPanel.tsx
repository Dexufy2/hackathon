import { useId } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@components/ui/button';
import { usesAiLine } from '@constants/copy';
import type { ListedIssue } from '@domain/issues';
import { cn } from '@utils/cn';
import { batchAction, openCounts, selectedOpenIds } from './batchSelection';
import { batchFixWords } from './issuesCopy';

// Click 1 of the remediation loop, above the issue workspace: the open issues by severity, how many are selected, and
// the primary "Fix all critical issues (N)" (or "Fix selected issues (N)") with "Fix all open issues" beside it. The
// officer never has to open every issue first: the critical ones start selected. Pressing a fix button opens Refine,
// where one AI call drafts the amendments; nothing in the policy changes until the officer approves them there.

interface BatchFixPanelProps {
  issues: readonly ListedIssue[];
  selected: ReadonlySet<string>;
  onSelectCritical: () => void;
  onClearSelection: () => void;
  /** Opens Refine to draft amendments for these issues. */
  onFix: (issueIds: string[]) => void;
}

const COUNT_TONES = { open: 'bg-signboard', critical: 'bg-blocked', medium: 'bg-side-effect', low: 'bg-ink-muted' } as const;

/** Shows the open-issue counts and the batch fix buttons. */
export function BatchFixPanel({ issues, selected, onSelectCritical, onClearSelection, onFix }: BatchFixPanelProps) {
  const headingId = useId();
  const counts = openCounts(issues);
  const action = batchAction(issues, selected);
  const picked = selectedOpenIds(issues, selected).length;
  const cells = [
    { key: 'open', label: batchFixWords.open, value: counts.open },
    { key: 'critical', label: batchFixWords.critical, value: counts.bySeverity.critical },
    { key: 'medium', label: batchFixWords.medium, value: counts.bySeverity.medium },
    { key: 'low', label: batchFixWords.low, value: counts.bySeverity.low },
  ] as const;

  return (
    <section
      aria-labelledby={headingId}
      className="grid gap-x-8 gap-y-5 rounded-panel border border-hairline bg-panel px-5 py-5 design:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
    >
      <div className="min-w-0">
        <h2 id={headingId} className="text-section text-ink">{batchFixWords.heading}</h2>
        <dl aria-label={batchFixWords.countsLabel} className="mt-3 grid grid-cols-4 gap-2 sm:max-w-md">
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
        {counts.open > 0 && (
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-ink-muted tabular-nums">
            <span>{picked > 0 ? batchFixWords.selectedLine(picked, counts.open) : batchFixWords.noneSelected}</span>
            {counts.bySeverity.critical > 0 && (
              <button type="button" onClick={onSelectCritical} className="cursor-pointer font-semibold text-signboard underline underline-offset-3">
                {batchFixWords.selectCritical}
              </button>
            )}
            {picked > 0 && (
              <button type="button" onClick={onClearSelection} className="cursor-pointer font-semibold text-signboard underline underline-offset-3">
                {batchFixWords.clearSelection}
              </button>
            )}
          </p>
        )}
      </div>
      {action.primary ? (
        <div className="grid min-w-0 gap-2 lg:max-w-sm lg:justify-items-end lg:text-right">
          <div className="flex flex-wrap gap-2 lg:justify-end">
            <Button size="lg" className="h-11 px-5 text-body" onClick={() => onFix(action.primary?.issueIds ?? [])}>
              {action.primary.label}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Button>
            {action.allOpen && (
              <Button size="lg" variant="outline" className="h-11" onClick={() => onFix(action.allOpen?.issueIds ?? [])}>
                {action.allOpen.label}
              </Button>
            )}
          </div>
          <p className="text-meta text-ink">{batchFixWords.lead}</p>
          <p className="text-meta text-ink-muted">{usesAiLine()}</p>
        </div>
      ) : (
        <p className="text-body text-ink">{batchFixWords.allSettled}</p>
      )}
    </section>
  );
}
