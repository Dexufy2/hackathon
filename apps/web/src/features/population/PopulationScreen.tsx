import { useState } from 'react';
import type { StateCode } from '@civic/core';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { populationWords } from '@constants/copy';
import { CsvMapping } from './CsvMapping';
import { EvidencePanel } from './EvidencePanel';
import { ModeChoice } from './ModeChoice';
import { PlacePicker } from './PlacePicker';
import { QualityCheck } from './QualityCheck';
import { StartTesting } from './StartTesting';
import type { OwnListView, PlacesView, PopulationMode, StartView } from './populationTypes';

// The Population screen, drawn from props alone: the mode choice across the top, then two panels. Public data shows the
// place picker (744, or 676 at 1280) beside the evidence panel (400, or 360); Our own list shows the CSV mapping beside
// its quality check. "Start testing" sits in the left panel's action bar. PopulationRoute supplies the data.

const w = populationWords;

export interface PopulationScreenProps {
  /** True while the reading isn't confirmed: the screen shows only what unlocks it. */
  locked: boolean;
  onOpenPrepare?: () => void;
  mode: PopulationMode;
  onModeChange: (mode: PopulationMode) => void;
  places: PlacesView;
  ownList: OwnListView;
  start: StartView;
}

/** Shows the Population step: its locked line, or the mode choice with the two panels of the chosen mode. */
export function PopulationScreen({ locked, onOpenPrepare, mode, onModeChange, places, ownList, start }: PopulationScreenProps) {
  const [focused, setFocused] = useState<StateCode | null>(null);
  if (locked) return <LockedPopulation onOpenPrepare={onOpenPrepare} />;

  const startButton = <StartTesting {...start} disabledReason={startWaitsFor(mode, places, ownList)} />;
  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-gutter">
      <ModeChoice mode={mode} clears={clearedBySwitching(mode, places, ownList)} onChange={onModeChange} />
      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_360px] gap-gutter design:grid-cols-[minmax(0,1fr)_400px]">
        {mode === 'public' ? (
          <>
            <PlacePicker selected={places.selected} onChange={places.onChange} onFocusPlace={setFocused} action={startButton} />
            <EvidencePanel place={focused ?? places.selected[0] ?? null} figures={places.figures} onRetry={places.onRetryFigures} />
          </>
        ) : (
          <>
            <CsvMapping list={ownList} action={startButton} />
            <QualityCheck list={ownList} />
          </>
        )}
      </div>
    </div>
  );
}

/** Shows the locked step: the line that unlocks it, and the way back to Prepare. */
function LockedPopulation({ onOpenPrepare }: { onOpenPrepare?: () => void }) {
  return (
    <Pane header={<h2 className="text-title text-ink">{w.heading}</h2>}>
      <EmptyState
        title={w.locked}
        action={onOpenPrepare && <Button variant="outline" onClick={onOpenPrepare}>{w.goToPrepare}</Button>}
      />
    </Pane>
  );
}

/** Says why Start testing must wait: no place chosen, no list uploaded, or the list not yet in use. */
function startWaitsFor(mode: PopulationMode, places: PlacesView, ownList: OwnListView): string | undefined {
  if (mode === 'public') return places.selected.length === 0 ? w.choosePlaceFirst : undefined;
  if (ownList.fileName === null) return w.uploadFirst;
  return ownList.inUse ? undefined : w.useListFirst;
}

/** Says what switching away from the current mode would clear, or null when it holds no choice yet. */
function clearedBySwitching(mode: PopulationMode, places: PlacesView, ownList: OwnListView): string | null {
  if (mode === 'public') return places.selected.length > 0 ? w.placesCleared(places.selected.length) : null;
  return ownList.fileName !== null ? w.listCleared(ownList.fileName) : null;
}
