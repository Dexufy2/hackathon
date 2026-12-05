import { useRef, useState, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Citizen, RetestResult } from '@civic/core';
import { OutcomeTag } from '@components/OutcomeTag/OutcomeTag';
import { Button } from '@components/ui/button';
import { outcomeChangeWords, retestWords } from '@constants/copy';
import { TransitionKindTag } from './TransitionKindTag';
import { tableRows, type TransitionRow } from './transitionRows';
import { prefersReducedMotion, useRouteReopenMotion } from './useRouteReopenMotion';

// How every test citizen moved in one retest: the citizen, their outcome before, an arrow, their outcome after, and
// what that means for the change. Side effects come first. The table shows the first 8 rows and "Show all N" for the
// rest, and the citizens who simply kept their outcome are one line under it, so Mark fixed below stays in view.
// The header sticks to the top of the panel's scrolling body.

const FIRST_ROWS = 8;

interface TransitionTableProps {
  result: RetestResult;
  citizens: Citizen[];
  /** The retests before this one, oldest first, so a citizen fixed earlier reads "Still fixed". */
  earlier?: RetestResult[];
  /** The officer has just run this retest: the changed rows play the reopening motion once. */
  fresh?: boolean;
  className?: string;
}

/** Shows each test citizen's outcome before and after the change, side effects first. */
export function TransitionTable({ result, citizens, earlier = [], fresh = false, className }: TransitionTableProps) {
  const table = useRef<HTMLTableElement>(null);
  const [showAll, setShowAll] = useState(false);
  useRouteReopenMotion(table, fresh);
  const { listed, sameOutcome } = tableRows(result, earlier);
  const shown = showAll ? listed : listed.slice(0, FIRST_ROWS);
  const names = new Map(citizens.map((citizen) => [citizen.id, citizen.name]));
  const labelChanges = fresh && prefersReducedMotion();

  return (
    <div className={className}>
      {listed.length > 0 && (
        <table ref={table} aria-label={retestWords.tableLabel} className="w-full border-collapse text-table">
          <thead>
            <tr className="text-left text-ink-muted">
              <HeaderCell>{retestWords.citizen}</HeaderCell>
              <HeaderCell>{retestWords.inVersion(result.fromVersion)}</HeaderCell>
              <HeaderCell>
                <span className="sr-only">{outcomeChangeWords.to}</span>
              </HeaderCell>
              <HeaderCell>{retestWords.inVersion(result.toVersion)}</HeaderCell>
              <HeaderCell>{retestWords.result}</HeaderCell>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <Row key={row.transition.citizenId} row={row} name={names.get(row.transition.citizenId)} labelChange={labelChanges} />
            ))}
          </tbody>
        </table>
      )}
      {listed.length > FIRST_ROWS && (
        <Button variant="outline" size="sm" aria-expanded={showAll} className="mt-2" onClick={() => setShowAll((all) => !all)}>
          {showAll ? retestWords.showFewer : retestWords.showAll(listed.length)}
        </Button>
      )}
      {sameOutcome > 0 && (
        <p className="mt-2 text-table text-ink-muted">
          {listed.length > 0 ? retestWords.sameOutcome(sameOutcome) : retestWords.sameOutcomeAll(sameOutcome)}
        </p>
      )}
    </div>
  );
}

/** Draws one sticky header cell on the panel's white. */
function HeaderCell({ children }: { children: ReactNode }) {
  return (
    <th scope="col" className="sticky top-0 z-10 border-b border-hairline bg-panel px-2 py-2 font-semibold">
      {children}
    </th>
  );
}

interface RowProps {
  row: TransitionRow;
  name?: string;
  /** Adds the static "Changed in this retest" label to a row whose outcome changed (reduced motion only). */
  labelChange: boolean;
}

/** Draws one citizen's row: name and id, before, arrow, after, and the kind of move. */
function Row({ row, name, labelChange }: RowProps) {
  const { transition, kind } = row;
  const changed = transition.before !== transition.after;
  return (
    <tr data-motion-row={changed || undefined} className="border-b border-hairline align-top">
      <td className="px-2 py-2">
        <span className="font-semibold text-ink">{name ?? transition.citizenId}</span>
        {name && <span className="font-num text-meta text-ink-muted tabular-nums">{` · ${transition.citizenId}`}</span>}
      </td>
      <td className="px-2 py-2">
        <OutcomeTag outcome={transition.before} />
      </td>
      <td className="px-1 py-2.5">
        <ArrowRight data-slot="move-arrow" aria-hidden="true" className="size-4 text-ink-muted" />
        <span className="sr-only">{outcomeChangeWords.to}</span>
      </td>
      <td className="px-2 py-2">
        <span data-slot="after-outcome" className="inline-block">
          <OutcomeTag outcome={transition.after} />
        </span>
      </td>
      <td className="px-2 py-2">
        <TransitionKindTag kind={kind} />
        {labelChange && changed && <span className="mt-0.5 block text-meta text-ink-muted">{retestWords.changedHere}</span>}
      </td>
    </tr>
  );
}
