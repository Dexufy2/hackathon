import { useRef } from 'react';
import type { Citizen, PolicyModel, Run } from '@civic/core';
import { Pane } from '@components/Pane/Pane';
import { PopulationImpactCard } from '@components/PopulationImpactCard/PopulationImpactCard';
import { SituationMap } from '@components/SituationMap/SituationMap';
import type { SituationCell, SituationKey } from '@domain/situation';
import { CitizenBrowser } from './CitizenBrowser';
import { hasTestedCell } from './runView';
import { SelectedSituation } from './SelectedSituation';
import { useFocusKeeper } from './useFocusKeeper';

// The Test screen's centrepiece: the round header, the Situation Map, and under it who is in the chosen situation.
// The map plays its update motion when a cell changes. A first fill is not a change, so the map is drawn afresh (a new
// key) the moment a run's first tested cells arrive: they appear at once, and only the rounds after them fade in. A
// cell that had focus then gets it back in the new map.

interface SituationPanelProps {
  title: string;
  cells: SituationCell[];
  /** Names the run on screen, so a new run's first cells are drawn afresh too. */
  runKey: string;
  selected?: SituationKey;
  onSelect: (cell: SituationCell) => void;
  citizens: Citizen[];
  run?: Run;
  model?: PolicyModel;
}

/** Shows the map under its round header, with the chosen situation's citizens below it. */
export function SituationPanel({ title, cells, runKey, selected, onSelect, citizens, run, model }: SituationPanelProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  useFocusKeeper(mapRef, sameCell);
  const tested = hasTestedCell(cells);
  const chosen = selected && findCell(cells, selected);
  return (
    <Pane header={<h2 className="text-title text-ink">{title}</h2>} bodyClassName="flex flex-col gap-4">
      {run?.populationImpact && (
        <PopulationImpactCard impact={run.populationImpact} delta={run.impactDelta} className="flex-none" />
      )}
      <div ref={mapRef} className="flex-none">
        <SituationMap key={`${runKey}:${tested ? 'tested' : 'empty'}`} cells={cells} selected={selected} onSelect={onSelect} />
      </div>
      <SelectedSituation cell={chosen} citizens={citizens} run={run} />
      {run && run.journeys.length > 0 && citizens.length > 0 && (
        <CitizenBrowser citizens={citizens} run={run} model={model} />
      )}
    </Pane>
  );
}

/** Finds the cell in the same row and column as the one that lost focus, in the map as it is now. */
function sameCell(map: HTMLElement, lost: HTMLElement): HTMLElement | null {
  const cell = lost.closest<HTMLElement>('[data-row][data-column]');
  if (!cell) return null;
  return map.querySelector<HTMLElement>(`[data-row="${cell.dataset.row}"][data-column="${cell.dataset.column}"]`);
}

/** Gives the cell for the chosen situation as it is now, or an empty one when no one is in it yet. */
function findCell(cells: SituationCell[], key: SituationKey): SituationCell {
  const found = cells.find((cell) => cell.income === key.income && cell.access === key.access);
  return found ?? { ...key, count: 0, worst: null, citizenIds: [] };
}
