import { useId, useRef } from 'react';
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

// "Who this affects": the citizens an issue reaches, then the chosen citizen's card across the panel's full width, so
// the card has room for its facts beside its journey and never runs past the panel. With several citizens, they sit
// above the card as a wrapping grid of rows with a pager; with one, the card shows on its own; with none left in the
// test, the empty state says so in place of a "0 test citizens" count. Switches smoothly between citizen cards.

/** Citizens a page in the grid above the card. */
const PAGE_SIZE = 6;

interface IssueWitnessesProps {
  issue: Issue;
  witnesses: Witness[];
  /** The chosen citizen's ID; the first witness is shown until one is chosen. */
  selectedId?: string;
  onSelect: (citizenId: string) => void;
  /** Looks up a clause's text, so the card can quote the clause where a journey ended. */
  clauseText: (clauseId: ClauseId) => ClauseSource | undefined;
}

/** Shows who an issue affects, then the chosen citizen's full card with smooth switch transitions. */
export function IssueWitnesses({ issue, witnesses, selectedId, onSelect, clauseText }: IssueWitnessesProps) {
  const headingId = useId();
  const cardRegionRef = useRef<HTMLDivElement>(null);
  const paged = usePaged(witnesses, PAGE_SIZE, issue.id);
  const open = witnesses.find((witness) => witness.citizen.id === selectedId) ?? witnesses[0];

  useContentReveal(cardRegionRef, open?.citizen.id ?? 'none');

  return (
    <Pane
      aria-labelledby={headingId}
      header={
        <div>
          <h2 id={headingId} className="text-title text-ink">{issuesWords.whoThisAffects}</h2>
          {witnesses.length > 0 && (
            <p className="mt-1 text-meta text-ink-muted">
              {issuesWords.witnessCount(witnesses.length, sharedBlockedClause(issue, witnesses))}
            </p>
          )}
        </div>
      }
    >
      {open ? (
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          {witnesses.length > 1 && (
            <div className="grid min-w-0 gap-3">
              <ul aria-labelledby={headingId} className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-2 p-0.5">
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
          )}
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
