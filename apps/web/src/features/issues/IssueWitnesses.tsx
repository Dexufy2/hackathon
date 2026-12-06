import { useId } from 'react';
import type { ClauseId, Issue } from '@civic/core';
import { CitizenCard, type ClauseSource } from '@components/CitizenCard/CitizenCard';
import { CitizenRow } from '@components/CitizenRow/CitizenRow';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { issuesWords } from '@constants/copy';
import type { Witness } from '@domain/issues';
import { sharedBlockedClause } from './issueProjectFacts';

// "Who this affects": the issue's test citizens as one-line rows in a list capped at 166 px (three and a half rows,
// so a cut-off row shows it scrolls), then the chosen one's CitizenCard below, which scrolls on its own. The card
// stacks below 560 px of its own width, which this column always is.

interface IssueWitnessesProps {
  issue: Issue;
  witnesses: Witness[];
  /** The chosen citizen's ID; the first witness is shown until one is chosen. */
  selectedId?: string;
  onSelect: (citizenId: string) => void;
  /** Looks up a clause's text, so the card can quote the clause where a journey ended. */
  clauseText: (clauseId: ClauseId) => ClauseSource | undefined;
}

/** Shows who an issue affects and the chosen citizen's card. */
export function IssueWitnesses({ issue, witnesses, selectedId, onSelect, clauseText }: IssueWitnessesProps) {
  const headingId = useId();
  const open = witnesses.find((witness) => witness.citizen.id === selectedId) ?? witnesses[0];
  return (
    <Pane
      aria-labelledby={headingId}
      bodyLabel={open ? issuesWords.citizenCard(open.citizen.name) : undefined}
      header={
        <>
          <h2 id={headingId} className="text-title text-ink">{issuesWords.whoThisAffects}</h2>
          <p className="text-meta text-ink-muted">
            {issuesWords.witnessCount(witnesses.length, sharedBlockedClause(issue, witnesses))}
          </p>
          {witnesses.length > 0 && (
            <ul aria-labelledby={headingId} className="relative -mx-1 mt-1.5 -mb-1 grid max-h-[166px] gap-1.5 overflow-auto p-1">
              {witnesses.map(({ citizen, journey }) => (
                <li key={citizen.id}>
                  <CitizenRow
                    citizen={citizen}
                    outcome={journey.outcome}
                    selected={citizen.id === open?.citizen.id}
                    onOpen={() => onSelect(citizen.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      }
    >
      {open ? (
        <CitizenCard key={open.citizen.id} citizen={open.citizen} journey={open.journey} clauseText={clauseText} />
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
