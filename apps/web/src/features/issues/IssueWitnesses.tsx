import { useId, useRef } from 'react';
import type { ClauseId, Issue } from '@civic/core';
import { CitizenCard, type ClauseSource } from '@components/CitizenCard/CitizenCard';
import { CitizenRow } from '@components/CitizenRow/CitizenRow';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { issuesWords } from '@constants/copy';
import type { Witness } from '@domain/issues';
import { sharedBlockedClause } from './issueProjectFacts';
import { useContentReveal } from './useIssuesMotion';

// "Who this affects": promoted directly below the policy clause so officers immediately see the impacted citizens and
// inspect their full journeys without hunting down the page. Switches smoothly between citizen cards with GSAP.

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
          <ul
            aria-labelledby={headingId}
            className="grid min-w-0 grid-cols-1 max-h-[340px] gap-2 overflow-x-hidden overflow-y-auto p-0.5 lg:max-h-[480px]"
          >
            {witnesses.map(({ citizen, journey }) => (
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
