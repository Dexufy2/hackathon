import { useId, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Outcome, PolicyModel } from '@civic/core';
import { Button } from '@components/ui/button';
import { CitizenDrawer } from './CitizenDrawer';
import { NO_FILTERS, filterRows, type JourneyFilters, type JourneyRow } from './citizenJourneys';
import { EvidenceLabel, OutcomeWord } from './Step3Parts';
import { OUTCOME_ORDER, formatCount, journeyWords as w, outcomeDefinitions } from './testRunCopy';

// The Citizen journeys tab: the qualitative engine's synthetic citizens in a searchable, filterable table, 20 to a
// page. Choosing a citizen opens the side drawer; closing it hands focus back to the row's button.

export const JOURNEYS_PER_PAGE = 20;

export interface CitizenJourneysTabProps {
  rows: JourneyRow[];
  model?: PolicyModel;
  onOpenIssue?: (issueId: string) => void;
}

const SELECT = 'h-9 min-w-0 rounded-control border border-control bg-panel px-2.5 text-table text-ink';

/** Shows the Citizen journeys tab. */
export function CitizenJourneysTab({ rows, model, onOpenIssue }: CitizenJourneysTabProps) {
  const [filters, setFilters] = useState<JourneyFilters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const searchId = useId();

  const regions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const row of rows) if (row.region) seen.set(row.region, row.regionName);
    return [...seen].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);
  const sources = useMemo(() => [...new Set(rows.map((row) => row.source))], [rows]);
  const counts = useMemo(() => {
    const tally: Record<Outcome, number> = { route_open: 0, blocked: 0, excluded: 0, unknown: 0 };
    for (const row of rows) tally[row.journey.outcome] += 1;
    return tally;
  }, [rows]);

  const filtered = filterRows(rows, filters);
  const pages = Math.max(1, Math.ceil(filtered.length / JOURNEYS_PER_PAGE));
  const current = Math.min(page, pages);
  const start = (current - 1) * JOURNEYS_PER_PAGE;
  const visible = filtered.slice(start, start + JOURNEYS_PER_PAGE);
  const active = filters.query !== '' || filters.region !== 'all' || filters.outcome !== 'all' || filters.source !== 'all';
  const open = rows.find((row) => row.citizen.id === openId);

  const update = (change: Partial<JourneyFilters>) => {
    setFilters((previous) => ({ ...previous, ...change }));
    setPage(1);
  };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-title text-ink">{w.heading}</h3>
          <p className="mt-1 max-w-[72ch] text-meta text-ink-muted">{w.syntheticNote}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <EvidenceLabel kind="simulated" />
          <span className="font-num text-meta tabular-nums text-ink-muted">{w.count(rows.length)}</span>
        </div>
      </div>

      <div role="search" className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
        <label htmlFor={searchId} className="sr-only">{w.search}</label>
        <span className="relative min-w-0">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-muted" />
          <input
            id={searchId}
            type="search"
            value={filters.query}
            placeholder={w.searchPlaceholder}
            onChange={(event) => update({ query: event.target.value })}
            className="h-9 w-full min-w-0 rounded-control border border-control bg-panel pr-2.5 pl-8 text-table text-ink placeholder:text-ink-muted"
          />
        </span>
        <select aria-label={w.region} value={filters.region} onChange={(event) => update({ region: event.target.value })} className={SELECT}>
          <option value="all">{w.allRegions}</option>
          {regions.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
        <select aria-label={w.outcome} value={filters.outcome} onChange={(event) => update({ outcome: event.target.value as JourneyFilters['outcome'] })} className={SELECT}>
          <option value="all">{`${w.allOutcomes} (${formatCount(rows.length)})`}</option>
          {OUTCOME_ORDER.map((outcome) => (
            <option key={outcome} value={outcome}>{`${outcomeDefinitions[outcome].label} (${formatCount(counts[outcome])})`}</option>
          ))}
        </select>
        <select aria-label={w.source} value={filters.source} onChange={(event) => update({ source: event.target.value })} className={SELECT}>
          <option value="all">{w.allSources}</option>
          {sources.map((source) => <option key={source} value={source}>{source}</option>)}
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p aria-live="polite" className="font-num text-meta tabular-nums text-ink-muted">
          {filtered.length > 0 ? w.showing(start + 1, start + visible.length, filtered.length) : w.noMatch}
        </p>
        {active && (
          <Button type="button" variant="outline" size="sm" onClick={() => { setFilters(NO_FILTERS); setPage(1); }}>
            {w.clear}
          </Button>
        )}
      </div>

      {visible.length > 0 && (
        <table className="w-full table-fixed border-collapse text-left text-table">
          <thead>
            <tr className="border-b border-hairline text-meta text-ink-muted">
              <th scope="col" className="w-[38%] py-2 pr-3 font-semibold sm:w-[24%]">{w.columns.citizen}</th>
              <th scope="col" className="hidden py-2 pr-3 font-semibold sm:table-cell sm:w-[13%]">{w.columns.region}</th>
              <th scope="col" className="hidden py-2 pr-3 font-semibold md:table-cell md:w-[25%]">{w.columns.circumstance}</th>
              <th scope="col" className="hidden py-2 pr-3 font-semibold lg:table-cell lg:w-[16%]">{w.columns.source}</th>
              <th scope="col" className="py-2 pr-3 font-semibold">{w.columns.outcome}</th>
              <th scope="col" className="w-[4.5rem] py-2 text-right font-semibold"><span className="sr-only">{w.columns.details}</span></th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.citizen.id} className="border-b border-hairline/70 align-top last:border-b-0 hover:bg-panel-hover">
                <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                  <span className="block truncate font-semibold text-ink">{row.citizen.name}</span>
                  <span className="block font-num text-caption tabular-nums text-ink-muted">{row.citizen.id}</span>
                  <span className="block text-caption text-ink-muted sm:hidden">{row.regionName}</span>
                </th>
                <td className="hidden py-2.5 pr-3 text-ink sm:table-cell">{row.regionName}</td>
                <td className="hidden py-2.5 pr-3 text-ink md:table-cell">{row.circumstance}</td>
                <td className="hidden py-2.5 pr-3 text-ink-muted lg:table-cell">{row.source}</td>
                <td className="py-2.5 pr-3">
                  <OutcomeWord outcome={row.journey.outcome} className="text-table" />
                  <span className="block text-caption text-ink-muted md:hidden">{row.circumstance}</span>
                </td>
                <td className="py-2 text-right">
                  <Button type="button" variant="outline" size="sm" aria-label={w.viewCitizen(row.citizen.name)} onClick={() => setOpenId(row.citizen.id)}>
                    {w.view}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {pages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
          <p className="font-num text-meta tabular-nums text-ink-muted">{w.page(current, pages)}</p>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" disabled={current <= 1} onClick={() => setPage(current - 1)}>{w.previous}</Button>
            <Button type="button" variant="outline" size="sm" disabled={current >= pages} onClick={() => setPage(current + 1)}>{w.next}</Button>
          </div>
        </div>
      )}

      {open && <CitizenDrawer row={open} model={model} onClose={() => setOpenId(null)} onOpenIssue={onOpenIssue} />}
    </div>
  );
}
