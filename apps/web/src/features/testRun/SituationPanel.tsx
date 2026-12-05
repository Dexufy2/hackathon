import type { Citizen, Run } from '@civic/core';
import { Pane } from '@components/Pane/Pane';
import { SituationMap } from '@components/SituationMap/SituationMap';
import type { SituationCell, SituationKey } from '@domain/situation';
import { hasTestedCell } from './runView';
import { SelectedSituation } from './SelectedSituation';

// The Test screen's centrepiece: the round header, the Situation Map, and under it who is in the chosen situation.
// The map plays its update motion when a cell changes. A first fill is not a change, so the map is drawn afresh (a new
// key) the moment a run's first tested cells arrive: they appear at once, and only the rounds after them fade in.

interface SituationPanelProps {
  title: string;
  cells: SituationCell[];
  /** Names the run on screen, so a new run's first cells are drawn afresh too. */
  runKey: string;
  selected?: SituationKey;
  onSelect: (cell: SituationCell) => void;
  citizens: Citizen[];
  run?: Run;
}

/** Shows the map under its round header, with the chosen situation's citizens below it. */
export function SituationPanel({ title, cells, runKey, selected, onSelect, citizens, run }: SituationPanelProps) {
  const tested = hasTestedCell(cells);
  const chosen = selected && findCell(cells, selected);
  return (
    <Pane header={<h2 className="text-title text-ink">{title}</h2>} bodyClassName="flex flex-col gap-4">
      <SituationMap key={`${runKey}:${tested ? 'tested' : 'empty'}`} cells={cells} selected={selected} onSelect={onSelect} className="flex-none" />
      <SelectedSituation cell={chosen} citizens={citizens} run={run} />
    </Pane>
  );
}

/** Gives the cell for the chosen situation as it is now, or an empty one when no one is in it yet. */
function findCell(cells: SituationCell[], key: SituationKey): SituationCell {
  const found = cells.find((cell) => cell.income === key.income && cell.access === key.access);
  return found ?? { ...key, count: 0, worst: null, citizenIds: [] };
}
