import { useState } from 'react';
import type { Citizen, ClauseId, Journey, Outcome, PolicyModel, Run, StateCode } from '@civic/core';
import { CitizenCard, type ClauseSource } from '@components/CitizenCard/CitizenCard';
import { CitizenRow } from '@components/CitizenRow/CitizenRow';
import { Button } from '@components/ui/button';
import { citizenBrowserWords, outcomeWords, stateNames } from '@constants/copy';

// Scannable list of all tested citizens in a run: outcome filter, state filter, 20-per-page pagination,
// and inline expandable CitizenCard inspection.

export const CITIZENS_PER_PAGE = 20;

const OUTCOME_ORDER: Outcome[] = ['route_open', 'blocked', 'excluded', 'unknown'];

interface CitizenBrowserProps {
  citizens: Citizen[];
  run?: Run;
  model?: PolicyModel;
  /** Removes the top divider when rendered inside its own dedicated tab pane. */
  standalone?: boolean;
}

interface PairedRow {
  citizen: Citizen;
  journey: Journey;
  stateCode?: string;
}

/** Reads a citizen's known state code fact, or undefined if missing/unknown. */
function citizenStateCode(citizen: Citizen): string | undefined {
  const value = citizen.facts.find((fact) => fact.key === 'state')?.value;
  if (typeof value !== 'string' || value === 'unknown') return undefined;
  return value;
}

/** Formats a state code into a friendly name when known. */
function stateLabel(code: string): string {
  return stateNames[code as StateCode] ?? code;
}

/** Shows all tested citizens with outcome/state filtering, pagination (20 per page), and expandable detail cards. */
export function CitizenBrowser({ citizens, run, model, standalone = false }: CitizenBrowserProps) {
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | Outcome>('all');
  const [stateFilter, setStateFilter] = useState<'all' | string>('all');
  const [page, setPage] = useState(1);
  const [openCitizenId, setOpenCitizenId] = useState<string | null>(null);

  if (!run || run.journeys.length === 0 || citizens.length === 0) return null;

  const citizenById = new Map(citizens.map((citizen) => [citizen.id, citizen]));
  const rows: PairedRow[] = [];
  for (const journey of run.journeys) {
    const citizen = citizenById.get(journey.citizenId);
    if (!citizen) continue;
    rows.push({ citizen, journey, stateCode: citizenStateCode(citizen) });
  }
  if (rows.length === 0) return null;

  const outcomeCounts: Record<Outcome, number> = { route_open: 0, blocked: 0, excluded: 0, unknown: 0 };
  const stateSet = new Set<string>();
  for (const row of rows) {
    outcomeCounts[row.journey.outcome] += 1;
    if (row.stateCode) stateSet.add(row.stateCode);
  }
  const availableStates = [...stateSet].sort((a, b) => stateLabel(a).localeCompare(stateLabel(b)));

  const filtered = rows.filter((row) => {
    if (outcomeFilter !== 'all' && row.journey.outcome !== outcomeFilter) return false;
    if (stateFilter !== 'all' && row.stateCode !== stateFilter) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / CITIZENS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * CITIZENS_PER_PAGE;
  const visible = filtered.slice(startIndex, startIndex + CITIZENS_PER_PAGE);
  const hasActiveFilter = outcomeFilter !== 'all' || stateFilter !== 'all';

  const clauseText = model
    ? (clauseId: ClauseId): ClauseSource | undefined => {
        const found = model.clauses.find((clause) => clause.id === clauseId);
        return found ? { text: found.text, page: found.page } : undefined;
      }
    : undefined;

  const handleOutcomeChange = (next: 'all' | Outcome) => {
    setOutcomeFilter(next);
    setPage(1);
    setOpenCitizenId(null);
  };

  const handleStateChange = (next: 'all' | string) => {
    setStateFilter(next);
    setPage(1);
    setOpenCitizenId(null);
  };

  const handleClearFilters = () => {
    setOutcomeFilter('all');
    setStateFilter('all');
    setPage(1);
    setOpenCitizenId(null);
  };

  return (
    <section
      aria-label="All tested citizens"
      className={standalone ? undefined : 'border-t border-hairline pt-3'}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-table font-semibold text-ink">{citizenBrowserWords.heading}</h3>
        {filtered.length > 0 && (
          <p className="font-num text-meta text-ink-muted tabular-nums">
            {citizenBrowserWords.showingRange(startIndex + 1, startIndex + visible.length, filtered.length)}
          </p>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select
          aria-label={citizenBrowserWords.outcomeFilterLabel}
          value={outcomeFilter}
          onChange={(event) => handleOutcomeChange(event.target.value as 'all' | Outcome)}
          className="h-8 rounded-control border border-control bg-panel px-2.5 text-meta text-ink"
        >
          <option value="all">{`${citizenBrowserWords.allOutcomes} (${rows.length})`}</option>
          {OUTCOME_ORDER.map((outcome) => (
            <option key={outcome} value={outcome}>
              {`${outcomeWords[outcome]} (${outcomeCounts[outcome]})`}
            </option>
          ))}
        </select>

        {availableStates.length > 0 && (
          <select
            aria-label={citizenBrowserWords.stateFilterLabel}
            value={stateFilter}
            onChange={(event) => handleStateChange(event.target.value)}
            className="h-8 rounded-control border border-control bg-panel px-2.5 text-meta text-ink"
          >
            <option value="all">{citizenBrowserWords.allStates}</option>
            {availableStates.map((code) => (
              <option key={code} value={code}>
                {stateLabel(code)}
              </option>
            ))}
          </select>
        )}

        {hasActiveFilter && (
          <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
            {citizenBrowserWords.clearFilters}
          </Button>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="mt-3 text-table text-ink-muted">{citizenBrowserWords.noMatch}</p>
      ) : (
        <ul className="mt-2.5 grid gap-1.5">
          {visible.map(({ citizen, journey }) => {
            const isOpen = openCitizenId === citizen.id;
            return (
              <li key={citizen.id} className="grid gap-1.5">
                <CitizenRow
                  citizen={citizen}
                  outcome={journey.outcome}
                  selected={isOpen}
                  onOpen={() => setOpenCitizenId((prev) => (prev === citizen.id ? null : citizen.id))}
                />
                {isOpen && (
                  <div className="rounded-control border border-hairline bg-subtle p-3">
                    <CitizenCard citizen={citizen} journey={journey} clauseText={clauseText} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2.5">
          <p className="font-num text-meta text-ink-muted tabular-nums">
            {citizenBrowserWords.pageOf(currentPage, totalPages)}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
                setOpenCitizenId(null);
              }}
            >
              {citizenBrowserWords.previous}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1));
                setOpenCitizenId(null);
              }}
            >
              {citizenBrowserWords.next}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
