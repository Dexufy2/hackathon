import { useState } from 'react';
import type { StateCode } from '@civic/core';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { populationWords, stateNames } from '@constants/copy';
import { CsvMapping } from './CsvMapping';
import { EvidencePanel } from './EvidencePanel';
import { ModeChoice } from './ModeChoice';
import { PlacePicker } from './PlacePicker';
import { QualityCheck } from './QualityCheck';
import { StartTesting } from './StartTesting';
import type { LaunchFacts, OwnListView, PlacesView, PopulationMode, StartView, SwitchConsequence } from './populationTypes';

// The Population screen, drawn from props alone: the mode choice cards across the top, then a fluid two-column
// workspace pairing either PlacePicker + sticky EvidencePanel (Public data) or CsvMapping + sticky QualityCheck
// (Our own list), with "Start testing" and its pre-launch summary anchored in the primary panel's action bar.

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

/** Shows the Population step: its locked line, or the mode choice with the workspace for the chosen mode. */
export function PopulationScreen({ locked, onOpenPrepare, mode, onModeChange, places, ownList, start }: PopulationScreenProps) {
  const [focused, setFocused] = useState<StateCode | null>(null);
  if (locked) return <LockedPopulation onOpenPrepare={onOpenPrepare} />;

  /** Changes the chosen places; emptying them also forgets the place pointed at, so the panel asks for one again. */
  const changePlaces = (next: StateCode[]) => {
    if (next.length === 0) setFocused(null);
    places.onChange(next);
  };

  const startButton = (
    <StartTesting {...start} disabledReason={startWaitsFor(mode, places, ownList)} launch={launchFacts(mode, places, ownList)} />
  );
  return (
    <div className="flex flex-col gap-gutter">
      <ModeChoice mode={mode} consequence={switchConsequence(mode, places, ownList)} onChange={onModeChange} />
      <div className="grid grid-cols-1 items-start gap-gutter split:grid-cols-[minmax(0,1.95fr)_minmax(300px,340px)] design:grid-cols-[minmax(0,1fr)_360px]">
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

/** Gathers what the pre-launch summary names: the chosen places, or how many of the list's rows can be used. */
function launchFacts(mode: PopulationMode, places: PlacesView, ownList: OwnListView): LaunchFacts {
  if (mode === 'public') return { mode, places: places.selected.map((code) => stateNames[code]) };
  const { check } = ownList;
  return { mode, rows: check.status === 'done' ? check.summary.accepted : ownList.savedRows };
}

/** Says what switching away from the current mode does, or null when the mode holds no choice yet. Leaving public data
 * clears the chosen places; leaving the own list only sets it aside. */
function switchConsequence(mode: PopulationMode, places: PlacesView, ownList: OwnListView): SwitchConsequence | null {
  if (mode === 'public') return places.selected.length > 0 ? { words: w.placesCleared(places.selected.length), removes: true } : null;
  return ownList.fileName !== null ? { words: w.listSetAside(ownList.fileName), removes: false } : null;
}
