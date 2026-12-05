import { useRef } from 'react';
import { Button } from '@components/ui/button';
import { issueStatusWords, issueTypeWords, issuesWords, severityWords } from '@constants/copy';
import {
  NO_FILTERS, SEVERITY_OPTIONS, STATUS_OPTIONS, TYPE_OPTIONS, isFiltering, type IssueFilters as Filters,
} from './issueFilterRules';

// The pinned filters above the issue list: three native selects on a two-column grid, with Clear filters in the
// fourth cell while any filter is on. Clearing hides that button, so focus moves to the first select.

const SELECT = 'h-8 w-full min-w-0 rounded-control border border-control bg-panel px-1.5 text-table text-ink';

interface IssueFiltersProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

/** Shows the severity, type and status filters, and Clear filters while one is on. */
export function IssueFilters({ filters, onChange }: IssueFiltersProps) {
  const first = useRef<HTMLSelectElement>(null);
  return (
    <div className="grid grid-cols-2 gap-1.5">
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
        <option value="all">{issuesWords.anyStatus}</option>
        {STATUS_OPTIONS.map((status) => (
          <option key={status} value={status}>{issueStatusWords[status]}</option>
        ))}
      </select>
      {isFiltering(filters) && (
        <Button
          variant="ghost"
          size="sm"
          className="justify-self-start underline underline-offset-3 hover:bg-transparent"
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
