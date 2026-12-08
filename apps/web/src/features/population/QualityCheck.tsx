import { useId } from 'react';
import { CircleCheck, Info, OctagonAlert } from 'lucide-react';
import type { FactKey } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { populationWords, shellWords } from '@constants/copy';
import type { MappingSummary } from '@domain/population';
import type { OwnListView } from './populationTypes';

// The quality check of the officer's own list: how many rows there are, how many can't be used, and which rows and
// why, behind a disclosure. Its action bar holds "Use this list", which makes this list the one the test runs on.

const w = populationWords;

/** Shows the quality check of the loaded list and its Use this list action. */
export function QualityCheck({ list }: { list: OwnListView }) {
  const headingId = useId();
  return (
    <Pane
      aria-labelledby={headingId}
      className="split:sticky split:top-[calc(var(--spacing-topbar)+1.5rem)]"
      header={<h2 id={headingId} className="text-title text-ink">{w.qualityCheck}</h2>}
      actions={list.fileName !== null ? <UseList list={list} /> : undefined}
    >
      <CheckBody list={list} />
    </Pane>
  );
}

/** Picks what the check says: nothing loaded, pick the income column, checking, a failure, or the summary. */
function CheckBody({ list }: { list: OwnListView }) {
  const { check } = list;
  if (list.fileName === null) return <EmptyState className="px-0 py-4" title={w.qualityEmpty} />;
  if (!hasIncomeColumn(list.mapping)) {
    return (
      <p className="flex items-start gap-2 text-body text-ink">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
        {w.pickIncome}
      </p>
    );
  }
  if (check.status === 'checking') {
    return (
      <div className="grid gap-3">
        <p className="text-body text-ink-muted">{w.checking(list.savedRows)}</p>
        <LoadingRows />
      </div>
    );
  }
  if (check.status === 'failed') {
    return (
      <div className="grid justify-items-start gap-3">
        <p role="alert" className="flex items-start gap-2 text-body font-semibold text-blocked">
          <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {check.error}
        </p>
        <Button variant="outline" size="sm" onClick={list.onRecheck}>{shellWords.tryAgain}</Button>
      </div>
    );
  }
  if (check.status === 'done') return <Summary summary={check.summary} />;
  return null;
}

/** Shows "1,240 rows. 12 rows can't be used", how many become test citizens, and the refused rows behind a disclosure. */
function Summary({ summary }: { summary: MappingSummary }) {
  const { rowCount, accepted, rejected } = summary;
  return (
    <div>
      <p className="text-title text-ink">{w.qualityLine(rowCount, rejected.length)}</p>
      <p className="mt-1 text-body text-ink-muted">{w.acceptedLine(accepted)}</p>
      {rejected.length > 0 && (
        <details className="mt-4 rounded-control border border-hairline">
          <summary className="cursor-pointer px-3 py-2 text-table font-semibold text-ink">{w.whichRows}</summary>
          <ul className="grid gap-1 border-t border-hairline px-3 py-2">
            {rejected.map(({ row, reason }) => (
              <li key={row} className="text-table text-ink">{w.rejectedRow(row, reason)}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Shows Use this list with why it is held back, or the line saying this list is in use. */
function UseList({ list }: { list: OwnListView }) {
  if (list.inUse) {
    return (
      <p role="status" className="flex items-center gap-2 text-body font-semibold text-can">
        <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
        {w.listInUse}
      </p>
    );
  }
  return (
    <>
      <ActionWithReason label={w.useList} onClick={list.onUseList} disabledReason={whyUseListWaits(list)} busy={list.using} />
      {list.useError && (
        <p role="alert" className="flex w-full basis-full items-start gap-2 text-table font-semibold text-blocked">
          <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {list.useError}
        </p>
      )}
    </>
  );
}

/** Says why Use this list can't be pressed yet, or nothing when it can; after a failed check, pressing it tries again.
 * While a new file uploads over the list it waits, so the old list is never saved over the new rows. */
function whyUseListWaits(list: OwnListView): string | undefined {
  if (list.uploading !== null) return w.waitForUpload;
  if (!hasIncomeColumn(list.mapping)) return w.pickIncome;
  if (list.check.status === 'checking' || list.check.status === 'idle') return w.waitForCheck;
  if (list.check.status === 'done' && list.check.summary.accepted === 0) return w.noneUsable;
  return undefined;
}

/** Says whether some column is mapped to household income, which the API needs before it reads any row. */
function hasIncomeColumn(mapping: Record<string, FactKey>): boolean {
  return Object.values(mapping).includes('householdIncome');
}
