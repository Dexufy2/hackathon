import { useRef } from 'react';
import { Button } from '@components/ui/button';
import { issueStatusWords, issueTypeWords, issuesWords, severityWords } from '@constants/copy';
import {
  NO_FILTERS, SEVERITY_OPTIONS, STATUS_OPTIONS, TYPE_OPTIONS, isFiltering, type IssueFilters as Filters,
} from './issueFilterRules';
import { issuesUiWords } from './issuesCopy';

// Compact inline severity, type, and status selects paired with a Clear filters action; clearing hides the button and
// returns keyboard focus to the first select.

const SELECT =
  'h-9 min-w-0 flex-1 rounded-control border border-control bg-panel px-2.5 text-meta text-ink transition-colors hover:border-ink/40 sm:flex-initial';

interface IssueFiltersProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

/** Shows the severity, type, and status filters inline, plus Clear filters while any filter is active. */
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
      <select
        aria-label={issuesWords.filterStatus}
        className={SELECT}
        value={filters.status}
        onChange={(event) => onChange({ ...filters, status: event.target.value as Filters['status'] })}
      >
        <option value="all">{issuesUiWords.anyButFixedOption}</option>
        <option value="open_all">{issuesUiWords.allOpenOption}</option>
        {STATUS_OPTIONS.map((status) => (
          <option key={status} value={status}>{issueStatusWords[status]}</option>
        ))}
      </select>
      {isFiltering(filters) && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="underline underline-offset-3 hover:bg-transparent"
          onClick={() => {
            onChange(NO_FILTERS);
            first.current?.focus();
          }}
        >
          {issuesWords.clearFilters}
        </Button>
      )}
    </div>
  );
}
