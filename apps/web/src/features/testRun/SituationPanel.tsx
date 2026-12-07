import { useRef, type ReactNode } from 'react';
import type { Citizen, Run } from '@civic/core';
import { Pane } from '@components/Pane/Pane';
import { SituationMap } from '@components/SituationMap/SituationMap';
import { testRunWords } from '@constants/copy';
import type { SituationCell, SituationKey } from '@domain/situation';
import { hasTestedCell } from './runView';
import { SelectedSituation } from './SelectedSituation';
import { useFocusKeeper } from './useFocusKeeper';

// The Test screen's Situation Map panel: the round or finished header with the one line that defines a situation, the
// full-width Situation Map, and below it the chosen situation's citizens expanding naturally. Redraws afresh on the
// first tested cells so initial fills appear without motion, keeping focus on the same map cell across the redraw.

interface SituationPanelProps {
  title: string;
  cells: SituationCell[];
  /** Names the run on screen, so a new run's first cells are drawn afresh too. */
  runKey: string;
  selected?: SituationKey;
  onSelect: (cell: SituationCell) => void;
  citizens: Citizen[];
  run?: Run;
  /** Optional shortcut action rendered on the right side of the header (e.g. jump to All Citizens). */
  headerAction?: ReactNode;
}

/** Shows the map under its round header, with the chosen situation's citizens below it. */
export function SituationPanel({ title, cells, runKey, selected, onSelect, citizens, run, headerAction }: SituationPanelProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  useFocusKeeper(mapRef, sameCell);
  const tested = hasTestedCell(cells);
  const chosen = selected && findCell(cells, selected);
  return (
    <Pane
      header={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-title text-ink">{title}</h2>
            <p className="mt-0.5 text-meta text-ink-muted">{testRunWords.situationsDefined}</p>
          </div>
          {headerAction}
        </div>
      }
      bodyClassName="flex flex-col gap-5"
    >
      <div ref={mapRef}>
        <SituationMap key={`${runKey}:${tested ? 'tested' : 'empty'}`} cells={cells} selected={selected} onSelect={onSelect} />
      </div>
      <SelectedSituation cell={chosen} citizens={citizens} run={run} />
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
