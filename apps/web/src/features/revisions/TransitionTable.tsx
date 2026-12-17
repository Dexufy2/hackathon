import { useRef, type ReactNode } from 'react';
import { ArrowRight, Play } from 'lucide-react';
import type { Citizen, RetestResult } from '@civic/core';
import { OutcomeTag } from '@components/OutcomeTag/OutcomeTag';
import { Pager } from '@components/Pager/Pager';
import { Button } from '@components/ui/button';
import { outcomeChangeWords, retestWords } from '@constants/copy';
import { usePaged } from '@hooks/usePaged';
import { flowChartWords } from './revisionsCopy';
import { TransitionKindTag } from './TransitionKindTag';
import { tableRows, type TransitionRow } from './transitionRows';
import { useRouteReopenMotion } from './useRouteReopenMotion';

// How every test citizen moved in one retest: the citizen, their outcome before, an arrow, their outcome after, and
// what that means for the change. Side effects come first. The table shows 8 rows a page, with a pager for the
// rest, and the citizens who simply kept their outcome are one line under it, so Mark fixed below stays in view.
// The header sticks to the top of the panel's scrolling body.

const ROWS_PER_PAGE = 8;

interface TransitionTableProps {
  result: RetestResult;
  citizens: Citizen[];
  /** The retests before this one, oldest first, so a citizen fixed earlier reads "Still fixed". */
  earlier?: RetestResult[];
  /** The officer has just run this retest: the changed rows play the reopening motion once. */
  fresh?: boolean;
  /** True when Explore (step 8) is open and each listed row may jump into Policy World. */
  canExplore?: boolean;
  /** Opens Explore as the chosen test citizen. */
  onPlayCitizen?: (citizenId: string) => void;
  className?: string;
}

/** Shows each test citizen's outcome before and after the change, side effects first. */
export function TransitionTable({
  result,
  citizens,
  earlier = [],
  fresh = false,
  canExplore = false,
  onPlayCitizen,
  className,
}: TransitionTableProps) {
  const table = useRef<HTMLTableElement>(null);
  useRouteReopenMotion(table, fresh);
  const { listed, sameOutcome } = tableRows(result, earlier);
  const paged = usePaged(listed, ROWS_PER_PAGE);
  const names = new Map(citizens.map((citizen) => [citizen.id, citizen.name]));
  const showPlay = canExplore && typeof onPlayCitizen === 'function';

  return (
    <div className={className}>
      {listed.length > 0 && (
        <div className="overflow-x-auto rounded-control border border-hairline">
          <table ref={table} aria-label={retestWords.tableLabel} className="w-full min-w-[540px] border-collapse text-table">
            <thead>
              <tr className="bg-subtle text-left text-ink-muted">
                <HeaderCell>{retestWords.citizen}</HeaderCell>
                <HeaderCell>{retestWords.inVersion(result.fromVersion)}</HeaderCell>
                <HeaderCell>
                  <span className="sr-only">{outcomeChangeWords.to}</span>
                </HeaderCell>
                <HeaderCell>{retestWords.inVersion(result.toVersion)}</HeaderCell>
                <HeaderCell>{retestWords.result}</HeaderCell>
                {showPlay && <HeaderCell>{flowChartWords.actionColumn}</HeaderCell>}
              </tr>
            </thead>
            <tbody>
              {paged.items.map((row) => (
                <Row
                  key={row.transition.citizenId}
                  row={row}
                  name={names.get(row.transition.citizenId)}
                  onPlayCitizen={showPlay ? onPlayCitizen : undefined}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager {...paged} onPage={paged.setPage} label={retestWords.tableLabel} className="mt-3" />
      {sameOutcome > 0 && (
        <p className="mt-3 text-table text-ink-muted">
          {listed.length > 0 ? retestWords.sameOutcome(sameOutcome) : retestWords.sameOutcomeAll(sameOutcome)}
        </p>
      )}
    </div>
  );
}

/** Draws one column header cell for the transition table. */
function HeaderCell({ children }: { children: ReactNode }) {
  return (
    <th scope="col" className="border-b border-hairline px-3 py-2.5 text-meta font-semibold whitespace-nowrap">
      {children}
    </th>
  );
}

interface RowProps {
  row: TransitionRow;
  name?: string;
  onPlayCitizen?: (citizenId: string) => void;
}

/** Draws one citizen's row: name and id, before, arrow, after, the kind of move, and optional Explore jump. */
function Row({ row, name, onPlayCitizen }: RowProps) {
  const { transition, kind } = row;
  const changed = transition.before !== transition.after;
  const displayName = name ?? transition.citizenId;
  return (
    <tr data-motion-row={changed || undefined} className="border-b border-hairline align-top last:border-b-0">
      <td className="px-3 py-3">
        <span className="font-semibold text-ink">{displayName}</span>
        {name && <span className="font-num text-meta text-ink-muted tabular-nums">{` · ${transition.citizenId}`}</span>}
      </td>
      <td className="px-3 py-3">
        <OutcomeTag outcome={transition.before} />
      </td>
      <td className="px-1.5 py-3.5">
        <ArrowRight data-slot="move-arrow" aria-hidden="true" className="size-4 text-ink-muted" />
        <span className="sr-only">{outcomeChangeWords.to}</span>
      </td>
      <td className="px-3 py-3">
        <span data-slot="after-outcome" className="inline-block">
          <OutcomeTag outcome={transition.after} />
        </span>
      </td>
      <td className="px-3 py-3">
        <TransitionKindTag kind={kind} />
      </td>
      {onPlayCitizen && (
        <td className="px-3 py-2.5">
          <Button
            variant="outline"
            size="xs"
            aria-label={flowChartWords.playAsNamed(displayName)}
            onClick={() => onPlayCitizen(transition.citizenId)}
          >
            <Play aria-hidden="true" className="size-3" />
            <span>{flowChartWords.playShort}</span>
          </Button>
        </td>
      )}
    </tr>
  );
}
