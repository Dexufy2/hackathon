import { useId, useState } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { issuesWords } from '@constants/copy';
import type { ListedIssue } from '@domain/issues';
import { cn } from '@utils/cn';
import { IssueFilters } from './IssueFilters';
import {
  NO_FILTERS, activeFilterCount, isFiltering, summarizeIssues, type IssueFilters as Filters,
} from './issueFilterRules';
import { issuesUiWords } from './issuesCopy';

// Full-width triage bar above the Issues workspace: a one-line overview ("7 issues · 2 critical · 3 need your
// judgement"), then the quick chips with live counts (All, Critical, Needs judgement, Open, Fixed). The finer
// severity, type and status dropdowns sit behind "More filters", whose badge counts the dropdown filters set beyond what
// a chip already shows, so a hidden filter is never a mystery.

interface IssueTriageBarProps {
  issues: readonly ListedIssue[];
  filters: Filters;
  onChange: (filters: Filters) => void;
}

interface ChipConfig {
  id: string;
  label: string;
  count: number;
  active: boolean;
  dotClass?: string;
  onClick: () => void;
}

/** Displays one-click summary filter chips alongside the detailed issue filter controls. */
export function IssueTriageBar({ issues, filters, onChange }: IssueTriageBarProps) {
  const summary = summarizeIssues(issues);
  const filtering = isFiltering(filters);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreId = useId();

  const toggle = (active: boolean, next: Filters) => onChange(active ? NO_FILTERS : next);
  const isCritical = filters.severity === 'critical' && filters.type === 'all' && filters.status === 'all';
  const isJudgement = filters.type === 'judgement' && filters.severity === 'all' && filters.status === 'all';
  const isOpen = filters.status === 'open_all' && filters.severity === 'all' && filters.type === 'all';
  const isFixed = filters.status === 'fixed' && filters.severity === 'all' && filters.type === 'all';

  const chips: ChipConfig[] = [
    {
      id: 'all',
      label: issuesUiWords.all,
      count: summary.total,
      active: !filtering,
      onClick: () => onChange(NO_FILTERS),
    },
    {
      id: 'critical',
      label: issuesUiWords.critical,
      count: summary.critical,
      active: isCritical,
      dotClass: 'bg-blocked',
      onClick: () => toggle(isCritical, { ...NO_FILTERS, severity: 'critical' }),
    },
    {
      id: 'judgement',
      label: issuesUiWords.judgement,
      count: summary.judgement,
      active: isJudgement,
      dotClass: 'bg-draft-violet',
      onClick: () => toggle(isJudgement, { ...NO_FILTERS, type: 'judgement' }),
    },
    {
      id: 'open',
      label: issuesUiWords.open,
      count: summary.open,
      active: isOpen,
      dotClass: 'bg-signboard',
      onClick: () => toggle(isOpen, { ...NO_FILTERS, status: 'open_all' }),
    },
    {
      id: 'fixed',
      label: issuesUiWords.fixed,
      count: summary.fixed,
      active: isFixed,
      dotClass: 'bg-can',
      onClick: () => toggle(isFixed, { ...NO_FILTERS, status: 'fixed' }),
    },
  ];

  // A dropdown filter counts on the badge only when no chip already shows it.
  const chipShown = chips.some((chip) => chip.active);
  const hiddenCount = chipShown ? 0 : activeFilterCount(filters);

  return (
    <section aria-label={issuesUiWords.triageLabel} className="flex flex-col gap-3 border-b border-hairline pb-3.5">
      <p className="text-body font-semibold text-ink tabular-nums">
        {issuesWords.overview(summary.total, summary.critical, summary.judgement)}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <div role="group" aria-label={issuesUiWords.quickFiltersLabel} className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              aria-pressed={chip.active}
              onClick={chip.onClick}
              className={cn(
                'inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-control border px-3 py-1.5 text-meta font-semibold transition-colors',
                chip.active
                  ? 'border-signboard bg-signboard text-panel'
                  : 'border-hairline bg-panel text-ink hover:border-control hover:bg-panel-hover',
              )}
            >
              {chip.dotClass && (
                <span
                  aria-hidden="true"
                  className={cn('size-2 shrink-0 rounded-full', chip.active ? 'bg-panel' : chip.dotClass)}
                />
              )}
              <span>{chip.label}</span>
              <span
                className={cn(
                  'inline-flex min-w-5 items-center justify-center rounded-tag px-1.5 py-0.5 font-num text-caption tabular-nums',
                  chip.active ? 'bg-panel/20 text-panel' : 'bg-panel text-ink-muted',
                )}
              >
                {chip.count}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-expanded={moreOpen}
          aria-controls={moreId}
          onClick={() => setMoreOpen((open) => !open)}
          className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-control border border-hairline bg-panel px-3 py-1.5 text-meta font-semibold text-ink transition-colors hover:border-control hover:bg-panel-hover"
        >
          <SlidersHorizontal aria-hidden="true" className="size-3.5 shrink-0 text-ink-muted" />
          {issuesUiWords.moreFilters}
          {hiddenCount > 0 && (
            <span className="inline-flex min-w-5 items-center justify-center rounded-tag bg-signboard px-1.5 py-0.5 font-num text-caption text-panel tabular-nums">
              <span className="sr-only">{issuesUiWords.activeFilters(hiddenCount)}</span>
              <span aria-hidden="true">{hiddenCount}</span>
            </span>
          )}
          <ChevronDown aria-hidden="true" className={cn('size-3.5 shrink-0 text-ink-muted transition-transform', moreOpen && 'rotate-180')} />
        </button>
      </div>
      <div id={moreId} hidden={!moreOpen}>
        {moreOpen && <IssueFilters filters={filters} onChange={onChange} />}
      </div>
    </section>
  );
}
