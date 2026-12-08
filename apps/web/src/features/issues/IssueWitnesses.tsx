import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import type { ClauseId, Issue } from '@civic/core';
import { CitizenCard, type ClauseSource } from '@components/CitizenCard/CitizenCard';
import { CitizenRow } from '@components/CitizenRow/CitizenRow';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pager } from '@components/Pager/Pager';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { issuesWords } from '@constants/copy';
import { usePaged } from '@hooks/usePaged';
import type { Witness } from '@domain/issues';
import { sharedBlockedClause } from './issueProjectFacts';
import { useContentReveal } from './useIssuesMotion';

// "Who this affects": promoted directly below the policy clause so officers immediately see the impacted citizens and
// inspect their full journeys without hunting down the page. Switches smoothly between citizen cards with GSAP. Beside
// the card, the list shows as many citizens as fit the card's height, with a pager for the rest; stacked on narrow
// screens, it shows five a page.

/** Citizens a page when the list sits above the card, and the fewest shown beside it. */
const STACKED_PAGE = 5;
const FEWEST = 3;
/** Room kept under the rows for the pager, and the gap between rows, in pixels. */
const PAGER_ROOM = 52;
const ROW_GAP = 8;

interface IssueWitnessesProps {
  issue: Issue;
  witnesses: Witness[];
  /** The chosen citizen's ID; the first witness is shown until one is chosen. */
  selectedId?: string;
  onSelect: (citizenId: string) => void;
  /** Looks up a clause's text, so the card can quote the clause where a journey ended. */
  clauseText: (clauseId: ClauseId) => ClauseSource | undefined;
}

/** Shows who an issue affects alongside the selected citizen's full journey card with smooth switch transitions. */
export function IssueWitnesses({ issue, witnesses, selectedId, onSelect, clauseText }: IssueWitnessesProps) {
  const headingId = useId();
  const cardRegionRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const perPage = useRowsThatFit(listRef, cardRegionRef);
  const paged = usePaged(witnesses, perPage, issue.id);
  const open = witnesses.find((witness) => witness.citizen.id === selectedId) ?? witnesses[0];

  useContentReveal(cardRegionRef, open?.citizen.id ?? 'none');

  return (
    <Pane
      aria-labelledby={headingId}
      header={
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 id={headingId} className="text-title text-ink">{issuesWords.whoThisAffects}</h2>
              <span className="rounded-tag bg-subtle px-2 py-0.5 font-num text-caption tabular-nums text-ink-muted">
                {witnesses.length}
              </span>
            </div>
            <p className="mt-1 text-meta text-ink-muted">
              {issuesWords.witnessCount(witnesses.length, sharedBlockedClause(issue, witnesses))}
            </p>
          </div>
        </div>
      }
    >
      {open ? (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(256px,0.92fr)_minmax(0,1.45fr)]">
          <div className="grid min-w-0 content-start gap-3">
            <ul ref={listRef} aria-labelledby={headingId} className="grid min-w-0 grid-cols-1 content-start gap-2 p-0.5">
              {paged.items.map(({ citizen, journey }) => (
                <li key={citizen.id} className="min-w-0">
                  <CitizenRow
                    citizen={citizen}
                    outcome={journey.outcome}
                    selected={citizen.id === open.citizen.id}
                    onOpen={() => onSelect(citizen.id)}
                  />
                </li>
              ))}
            </ul>
            <Pager {...paged} onPage={paged.setPage} label={issuesWords.whoThisAffects} />
          </div>
          <div
            ref={cardRegionRef}
            role="region"
            aria-label={issuesWords.citizenCard(open.citizen.name)}
            tabIndex={0}
            className="min-w-0 rounded-control border border-hairline bg-subtle/45 p-4 sm:p-5"
          >
            <CitizenCard key={open.citizen.id} citizen={open.citizen} journey={open.journey} clauseText={clauseText} />
          </div>
        </div>
      ) : (
        <EmptyState title={issuesWords.noWitnesses} className="px-0" />
      )}
    </Pane>
  );
}

/** The panel while the issue loads: its title and still rows. */
export function IssueWitnessesLoading() {
  return (
    <Pane header={<h2 className="text-title text-ink">{issuesWords.whoThisAffects}</h2>}>
      <LoadingRows rows={3} />
    </Pane>
  );
}

/** How many citizen rows fit beside the card: the card's height, less room for the pager, over one row's height. When
 * the list sits above the card (narrow screens) it is a fixed five. Re-measured whenever the card or list resizes. */
function useRowsThatFit(listRef: RefObject<HTMLUListElement | null>, cardRef: RefObject<HTMLDivElement | null>): number {
  const [rows, setRows] = useState(STACKED_PAGE);
  useEffect(() => {
    const list = listRef.current;
    const card = cardRef.current;
    if (!list || !card || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const row = list.firstElementChild as HTMLElement | null;
      const sideBySide = Math.abs(list.getBoundingClientRect().top - card.getBoundingClientRect().top) < 4;
      if (!row || !sideBySide) {
        setRows(STACKED_PAGE);
        return;
      }
      const fit = Math.floor((card.offsetHeight - PAGER_ROOM + ROW_GAP) / (row.offsetHeight + ROW_GAP));
      setRows(Math.max(FEWEST, fit));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    observer.observe(list);
    return () => observer.disconnect();
  }, [listRef, cardRef]);
  return rows;
}
