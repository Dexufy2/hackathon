import type { Citizen, Run } from '@civic/core';
import { CitizenRow } from '@components/CitizenRow/CitizenRow';
import { accessWords, incomeBandWords, testRunWords } from '@constants/copy';
import type { SituationCell } from '@domain/situation';

// The region under the Situation Map: who is in the chosen situation, one CitizenRow each with their outcome. It has
// its own scroll, and is a labelled, focusable region so the keyboard can scroll it too. A polite live line, there from
// the start so screen readers listen to it, says which situation was chosen, and its new count after a round.

interface SelectedSituationProps {
  /** The chosen cell; none chosen yet shows a prompt. */
  cell?: SituationCell;
  citizens: Citizen[];
  run?: Run;
}

/** Lists the chosen situation's citizens with their outcomes, or asks the officer to choose a situation. */
export function SelectedSituation({ cell, citizens, run }: SelectedSituationProps) {
  const heading = cell && testRunWords.situationLine(incomeBandWords[cell.income], accessWords[cell.access], cell.count);
  return (
    <>
      <p aria-live="polite" className="sr-only">{heading}</p>
      {cell && heading ? (
        <SituationCitizens heading={heading} cell={cell} citizens={citizens} run={run} />
      ) : (
        <p className="border-t border-hairline pt-3 text-table text-ink-muted">{testRunWords.pickSituation}</p>
      )}
    </>
  );
}

/** The chosen situation's heading and its citizens, in a region of its own that scrolls. */
function SituationCitizens({ heading, cell, citizens, run }: { heading: string; cell: SituationCell; citizens: Citizen[]; run?: Run }) {
  const rows = rowsOf(cell, citizens, run);
  return (
    <section aria-label={heading} tabIndex={0} className="relative min-h-24 flex-1 overflow-auto border-t border-hairline pt-3">
      <h3 className="text-table font-semibold text-ink">{heading}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-table text-ink-muted">{testRunWords.noOneHere}</p>
      ) : (
        <ul className="mt-2 grid gap-1.5">
          {rows.map(({ citizen, outcome }) => (
            <li key={citizen.id}>
              <CitizenRow citizen={citizen} outcome={outcome} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Pairs each of the cell's citizens with their outcome in the run; anyone not loaded yet is left out until they are. */
function rowsOf(cell: SituationCell, citizens: Citizen[], run: Run | undefined) {
  const byId = new Map(citizens.map((citizen) => [citizen.id, citizen]));
  const outcomes = new Map((run?.journeys ?? []).map((journey) => [journey.citizenId, journey.outcome]));
  return cell.citizenIds.flatMap((id) => {
    const citizen = byId.get(id);
    const outcome = outcomes.get(id);
    return citizen && outcome ? [{ citizen, outcome }] : [];
  });
}
