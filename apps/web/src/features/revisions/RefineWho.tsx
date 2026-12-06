import { useId, useState } from 'react';
import type { ClauseId, Issue } from '@civic/core';
import { CitizenCard, type ClauseSource } from '@components/CitizenCard/CitizenCard';
import { CitizenRow } from '@components/CitizenRow/CitizenRow';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { issuesWords, refineWords } from '@constants/copy';
import type { Witness } from '@domain/issues';

// Refine's right panel, "Who this change is for": the issue's test citizens as one-line rows (the list stops at three
// and a half rows so a cut-off row shows it scrolls), the chosen one's CitizenCard below, and pinned at the foot what
// the change is expected to do: the AI's expected effect once its wording is used, otherwise "The retest will show
// what changes."

interface RefineWhoProps {
  issue: Issue;
  witnesses: Witness[];
  clauseText: (clauseId: ClauseId) => ClauseSource | undefined;
  /** The used suggestion's expected effect; left out, the retest will show it. */
  expectedEffect?: string;
}

/** Shows the issue's test citizens, the chosen one's card and the change's expected effect. */
export function RefineWho({ issue, witnesses, clauseText, expectedEffect }: RefineWhoProps) {
  const headingId = useId();
  const [selectedId, setSelectedId] = useState<string>();
  const open = witnesses.find((witness) => witness.citizen.id === selectedId) ?? witnesses[0];
  const allBlocked = witnesses.length > 0 && witnesses.every(({ journey }) => journey.blockedBy?.clauseId === issue.clauseId);
  const countLine = allBlocked ? refineWords.whoBlocked(witnesses.length, issue.clauseId) : refineWords.whoInIssue(witnesses.length);

  return (
    <Pane
      aria-labelledby={headingId}
      bodyLabel={open ? issuesWords.citizenCard(open.citizen.name) : undefined}
      header={
        <>
          <h2 id={headingId} className="text-title text-ink">{refineWords.whoTitle}</h2>
          <p className="text-meta text-ink-muted">{countLine}</p>
          {witnesses.length > 0 && (
            <ul aria-labelledby={headingId} className="relative -mx-1 mt-1.5 -mb-1 grid max-h-[166px] gap-1.5 overflow-auto p-1">
              {witnesses.map(({ citizen, journey }) => (
                <li key={citizen.id}>
                  <CitizenRow
                    citizen={citizen}
                    outcome={journey.outcome}
                    selected={citizen.id === open?.citizen.id}
                    onOpen={() => setSelectedId(citizen.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      }
      actions={
        <p className="text-table text-ink">
          <span className="font-semibold">{`${refineWords.expectedEffect}: `}</span>
          {expectedEffect ?? refineWords.willShow}
        </p>
      }
    >
      {open ? (
        <CitizenCard key={open.citizen.id} citizen={open.citizen} journey={open.journey} clauseText={clauseText} />
      ) : (
        <EmptyState title={refineWords.noWitnesses} className="px-0" />
      )}
    </Pane>
  );
}
