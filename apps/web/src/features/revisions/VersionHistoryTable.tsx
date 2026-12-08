import { useId } from 'react';
import type { VersionRow } from '@civic/core';
import { cn } from '@utils/cn';
import { resultsWords } from './revisionsCopy';

// Step 6's compact version progression: each confirmed version (V1, V2, V3…) with its open critical, medium and low
// issues and the regressions its retest found, compared with the baseline (version 1) and with the version before.
// The retested version's row is marked current.

const total = (row: VersionRow) => row.open.critical + row.open.medium + row.open.low;

interface VersionHistoryTableProps {
  rows: VersionRow[];
  /** The version the screen shows, marked in the table. */
  current: number;
}

/** Shows the version progression table. */
export function VersionHistoryTable({ rows, current }: VersionHistoryTableProps) {
  const headingId = useId();
  const baseline = rows[0];
  return (
    <section aria-labelledby={headingId} className="rounded-panel border border-hairline bg-panel">
      <div className="border-b border-hairline px-5 py-4 design:px-6">
        <h2 id={headingId} className="text-section text-ink">{resultsWords.historyTitle}</h2>
        <p className="mt-0.5 text-meta text-ink-muted">{resultsWords.historyCaption}</p>
      </div>
      <div className="overflow-x-auto">
        <table aria-labelledby={headingId} className="w-full border-collapse text-left font-num text-table tabular-nums">
          <thead>
            <tr className="border-b border-hairline bg-subtle/50 font-ui text-meta text-ink-muted">
              <th scope="col" className="px-5 py-2.5 font-semibold design:px-6">{resultsWords.version}</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">{resultsWords.criticalOpen}</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">{resultsWords.mediumOpen}</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">{resultsWords.lowOpen}</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">{resultsWords.regressionsColumn}</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">{resultsWords.vsBaseline}</th>
              <th scope="col" className="px-5 py-2.5 text-right font-semibold design:px-6">{resultsWords.vsPrevious}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const previous = rows[index - 1];
              const isCurrent = row.version === current;
              return (
                <tr
                  key={row.version}
                  aria-current={isCurrent ? 'true' : undefined}
                  className={cn('border-b border-hairline last:border-b-0', isCurrent && 'bg-selected-soft font-semibold')}
                >
                  <th scope="row" className="px-5 py-2.5 font-semibold whitespace-nowrap text-ink design:px-6">{`V${row.version}`}</th>
                  <td className={cn('px-3 py-2.5 text-right', row.open.critical > 0 ? 'text-blocked' : 'text-ink')}>{row.open.critical}</td>
                  <td className="px-3 py-2.5 text-right text-ink">{row.open.medium}</td>
                  <td className="px-3 py-2.5 text-right text-ink">{row.open.low}</td>
                  <td className={cn('px-3 py-2.5 text-right', (row.regressions ?? 0) > 0 ? 'text-blocked' : 'text-ink')}>
                    {row.regressions === null ? (index === 0 ? '–' : <span className="font-ui text-meta text-ink-muted">{resultsWords.notRetested}</span>) : row.regressions}
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap text-ink-muted">
                    {index === 0 || !baseline ? <span className="font-ui text-meta">{resultsWords.baseline}</span> : resultsWords.changeTotal(total(row) - total(baseline))}
                  </td>
                  <td className="px-5 py-2.5 text-right whitespace-nowrap text-ink-muted design:px-6">
                    {previous ? resultsWords.changeTotal(total(row) - total(previous)) : '–'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
