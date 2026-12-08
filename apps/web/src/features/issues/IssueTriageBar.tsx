import { issueTally } from '@civic/core';
import type { ListedIssue } from '@domain/issues';
import { cn } from '@utils/cn';
import { figureTextClass } from '@utils/figure';
import { IssueFilters } from './IssueFilters';
import type { IssueFilters as Filters, IssueView } from './issueFilterRules';
import { issuesUiWords } from './issuesCopy';

// Full-width triage bar above the Issues workspace: the three quick views with their counts on the left (Open, the
// default; Fixed; and All, every issue found), and the severity and type filters on the right. The counts come from
// issueTally, as on every step and in the report, so they add up: Open plus Fixed is All.

interface IssueTriageBarProps {
  issues: readonly ListedIssue[];
  filters: Filters;
  onChange: (filters: Filters) => void;
}

/** Shows the three quick views beside the severity and type filters. */
export function IssueTriageBar({ issues, filters, onChange }: IssueTriageBarProps) {
  const tally = issueTally(issues);
  const views: { view: IssueView; label: string; count: number; dotClass?: string }[] = [
    { view: 'open', label: issuesUiWords.viewOpen, count: tally.open },
    { view: 'fixed', label: issuesUiWords.viewFixed, count: tally.fixed, dotClass: 'bg-can' },
    { view: 'all', label: issuesUiWords.viewAll, count: tally.found },
  ];

  return (
    <section aria-label={issuesUiWords.triageLabel} className="flex flex-col gap-3 border-b border-hairline pb-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <div role="group" aria-label={issuesUiWords.quickFiltersLabel} className="flex flex-wrap items-center gap-2">
          {views.map((chip) => {
            const active = filters.view === chip.view;
            return (
              <button
                key={chip.view}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...filters, view: chip.view })}
                className={cn(
                  'inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-control border px-3 py-1.5 text-meta font-semibold transition-colors',
                  active
                    ? 'border-signboard bg-signboard text-panel'
                    : 'border-hairline bg-panel text-ink hover:border-control hover:bg-panel-hover',
                )}
              >
                {chip.dotClass && (
                  <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', active ? 'bg-panel' : chip.dotClass)} />
                )}
                <span>{chip.label}</span>
                <span
                  className={cn(
                    'inline-flex min-w-5 items-center justify-center rounded-tag px-1.5 py-0.5 text-caption font-semibold',
                    figureTextClass,
                    active ? 'bg-panel/20 text-panel' : 'bg-subtle text-ink-muted',
                  )}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>
        <IssueFilters filters={filters} onChange={onChange} />
      </div>
    </section>
  );
}
