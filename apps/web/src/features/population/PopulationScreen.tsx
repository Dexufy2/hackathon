import { useId } from 'react';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { populationWords, stateNames } from '@constants/copy';
import { CsvMapping } from './CsvMapping';
import { ModeChoice } from './ModeChoice';
import { PlacePicker } from './PlacePicker';
import { PolicyScopeBanner } from './PolicyScopeBanner';
import { PopulationProfile } from './PopulationProfile';
import { QualityCheck } from './QualityCheck';
import { SimulationPlan } from './SimulationPlan';
import { StartTesting } from './StartTesting';
import type { OwnListView, PlacesView, PopulationMode, StartView, SwitchConsequence } from './populationTypes';

// Step 2, "Define your test population", drawn from props alone: the lead line and the mode switch (Official DOSM
// data or Upload custom population); for official data the policy-based recommendation, the map and place list
// beside the sticky population profile; for a custom list the column mapping beside its quality check. Then the
// simulation plan, and the action bar with Back and Start simulation, which the plan describes.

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

/** Shows the Population step: its locked line, or the mode switch with the workspace, the plan and the action bar. */
export function PopulationScreen({ locked, onOpenPrepare, mode, onModeChange, places, ownList, start }: PopulationScreenProps) {
  const planId = useId();
  if (locked) return <LockedPopulation onOpenPrepare={onOpenPrepare} />;

  const disabledReason = startWaitsFor(mode, places, ownList);
  const placeNames = places.selected.length > 0 ? w.placeList(places.selected.map((code) => stateNames[code])) : null;
  return (
    <div className="flex flex-col gap-gutter">
      <p className="max-w-policy text-body text-ink-muted">{w.pageLead}</p>
      <ModeChoice mode={mode} consequence={switchConsequence(mode, places, ownList)} onChange={onModeChange} />
      {mode === 'public' && <PolicyScopeBanner scope={places.scope} selected={places.selected} onSelect={places.onChange} />}
      <div className="grid grid-cols-1 items-start gap-gutter split:grid-cols-[minmax(0,1.95fr)_minmax(300px,340px)] design:grid-cols-[minmax(0,1fr)_380px]">
        {mode === 'public' ? (
          <>
            <PlacePicker selected={places.selected} onChange={places.onChange} scope={places.scope} />
            <PopulationProfile selected={places.selected} figures={places.figures} onRetry={places.onRetryFigures} />
          </>
        ) : (
          <>
            <CsvMapping list={ownList} />
            <QualityCheck list={ownList} />
          </>
        )}
      </div>
      <SimulationPlan mode={mode} places={placeNames} rows={usableRows(ownList)} summaryId={planId} />
      <StartTesting {...start} disabledReason={disabledReason} planId={planId} onBack={onOpenPrepare} />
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

/** Says why Start simulation must wait: no place chosen; or no list, an upload or check still running, no usable
 * rows, or the list not yet in use. A list runs only once its check has finished and found rows to use. */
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

/** How many of the list's rows can be used: the check's count, else the count saved with the list, else unknown. */
function usableRows(ownList: OwnListView): number | null {
  return ownList.check.status === 'done' ? ownList.check.summary.accepted : ownList.savedRows;
}

/** Says what switching away from the current mode does, or null when the mode holds no choice yet. Leaving official
 * data clears the chosen places; leaving the custom list only sets it aside. */
function switchConsequence(mode: PopulationMode, places: PlacesView, ownList: OwnListView): SwitchConsequence | null {
  if (mode === 'public') return places.selected.length > 0 ? { words: w.placesCleared(places.selected.length), removes: true } : null;
  return ownList.fileName !== null ? { words: w.listSetAside(ownList.fileName), removes: false } : null;
}
