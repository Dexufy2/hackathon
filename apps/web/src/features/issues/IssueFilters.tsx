import { useRef } from 'react';
import { Button } from '@components/ui/button';
import { issueTypeWords, issuesWords, severityWords } from '@constants/copy';
import { SEVERITY_OPTIONS, TYPE_OPTIONS, clearedFilters, isFiltering, type IssueFilters as Filters } from './issueFilterRules';

// Compact inline severity and type selects paired with a Clear filters action; clearing hides the button and returns
// keyboard focus to the first select. Which issues the list holds (open, fixed or all) is the quick views' job, so
// there is no status select to repeat it.

const SELECT =
  'h-9 min-w-0 flex-1 rounded-control border border-control bg-panel px-2.5 text-meta text-ink transition-colors hover:border-ink/40 sm:flex-initial';

interface IssueFiltersProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

/** Shows the severity and type filters inline, plus Clear filters while either is on. */
export function IssueFilters({ filters, onChange }: IssueFiltersProps) {
  const first = useRef<HTMLSelectElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        ref={first}
        aria-label={issuesWords.filterSeverity}
        className={SELECT}
        value={filters.severity}
        onChange={(event) => onChange({ ...filters, severity: event.target.value as Filters['severity'] })}
      >
        <option value="all">{issuesWords.anySeverity}</option>
        {SEVERITY_OPTIONS.map((severity) => (
          <option key={severity} value={severity}>{severityWords[severity]}</option>
        ))}
      </select>
      <select
        aria-label={issuesWords.filterType}
        className={SELECT}
        value={filters.type}
        onChange={(event) => onChange({ ...filters, type: event.target.value as Filters['type'] })}
      >
        <option value="all">{issuesWords.anyType}</option>
        {TYPE_OPTIONS.map((type) => (
          <option key={type} value={type}>{issueTypeWords[type]}</option>
        ))}
      </select>
      {isFiltering(filters) && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="underline underline-offset-3 hover:bg-transparent"
          onClick={() => {
            onChange(clearedFilters(filters));
            first.current?.focus();
          }}
        >
          {issuesWords.clearFilters}
        </Button>
      )}
    </div>
  );
}
