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
import type { OwnListView, PlacesView, PopulationMode, StartView, SwitchConsequence } from './populationTypes';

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

  /** Changes the chosen places; emptying them also forgets the place pointed at, so the panel asks for one again. */
  const changePlaces = (next: StateCode[]) => {
    if (next.length === 0) setFocused(null);
    places.onChange(next);
  };

  const startButton = <StartTesting {...start} disabledReason={startWaitsFor(mode, places, ownList)} />;
  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-gutter">
      <ModeChoice mode={mode} consequence={switchConsequence(mode, places, ownList)} onChange={onModeChange} />
      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_360px] gap-gutter design:grid-cols-[minmax(0,1fr)_400px]">
        {mode === 'public' ? (
          <>
            <PlacePicker selected={places.selected} onChange={changePlaces} onFocusPlace={setFocused} action={startButton} />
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

/** Says why Start testing must wait: no place chosen; or no list, an upload or check still running, no usable rows,
 * or the list not yet in use. A list runs only once its check has finished and found rows to use. */
function startWaitsFor(mode: PopulationMode, places: PlacesView, ownList: OwnListView): string | undefined {
  if (mode === 'public') return places.selected.length === 0 ? w.choosePlaceFirst : undefined;
  const { check } = ownList;
  if (ownList.fileName === null) return w.uploadFirst;
  if (ownList.uploading !== null) return w.waitForUpload;
  if (check.status === 'idle') return w.pickIncome;
  if (check.status === 'checking') return w.waitForCheck;
  if (check.status === 'done' && check.summary.accepted === 0) return w.noneUsable;
  return ownList.inUse && check.status === 'done' ? undefined : w.useListFirst;
}

/** Says what switching away from the current mode does, or null when the mode holds no choice yet. Leaving public data
 * clears the chosen places; leaving the own list only sets it aside. */
function switchConsequence(mode: PopulationMode, places: PlacesView, ownList: OwnListView): SwitchConsequence | null {
  if (mode === 'public') return places.selected.length > 0 ? { words: w.placesCleared(places.selected.length), removes: true } : null;
  return ownList.fileName !== null ? { words: w.listSetAside(ownList.fileName), removes: false } : null;
}
