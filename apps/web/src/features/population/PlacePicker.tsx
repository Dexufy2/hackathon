import { useId } from 'react';
import type { StateCode } from '@civic/core';
import { Pane } from '@components/Pane/Pane';
import { WarningDiamond } from '@components/Banner/WarningDiamond';
import { populationWords, stateNames } from '@constants/copy';
import { cn } from '@utils/cn';
import { MalaysiaMap } from './MalaysiaMap';
import { PlaceList } from './PlaceList';
import { allPlaces, eastPlaces, samePlaces, togglePlace, westPlaces } from './placeGroups';
import { outsideScope, type PolicyScope } from './policyScope';

// The Places panel: quick selections (Peninsular, East Malaysia, Whole Malaysia, Clear, all one button style), the
// interactive map with its key straight under it, a calm note when chosen places fall outside the policy's stated
// scope (never a block: testing who a policy leaves out is a fair question), how many are chosen, and the searchable
// list of every place. The map leads the panel body, so it shows above the action bar on a 1366 × 768 screen.

const w = populationWords;

export interface PlacePickerProps {
  selected: StateCode[];
  onChange: (next: StateCode[]) => void;
  scope: PolicyScope | null;
}

/** Shows the Places panel: quick selections, the map and its key, the scope note, and the searchable list. */
export function PlacePicker({ selected, onChange, scope }: PlacePickerProps) {
  const headingId = useId();
  const presetsId = useId();
  const outside = scope?.kind === 'regional' ? allPlaces.filter((code) => !scope.places.includes(code)) : [];
  const chosenOutside = outsideScope(selected, scope);
  const toggle = (code: StateCode) => onChange(togglePlace(selected, code));
  const presets: { label: string; places: readonly StateCode[] }[] = [
    { label: w.peninsular, places: westPlaces },
    { label: w.eastMalaysia, places: eastPlaces },
    { label: w.wholeMalaysia, places: allPlaces },
  ];

  return (
    <Pane
      aria-labelledby={headingId}
      header={
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 max-w-[46ch]">
            <h2 id={headingId} className="text-title text-ink">{w.places}</h2>
          </div>
          <div role="group" aria-labelledby={presetsId} className="flex flex-wrap items-center gap-2">
            <span id={presetsId} className="sr-only">{w.presetsLabel}</span>
            {presets.map(({ label, places }) => {
              const pressed = samePlaces(selected, places);
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => onChange([...places])}
                  className={cn(
                    'h-8 cursor-pointer rounded-control border px-3 text-table font-semibold transition-colors',
                    pressed ? 'border-signboard bg-selected text-signboard ring-1 ring-signboard ring-inset' : 'border-control bg-panel text-ink hover:bg-panel-hover',
                  )}
                >
                  {label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onChange([])}
              disabled={selected.length === 0}
              className="h-8 cursor-pointer rounded-control border border-control bg-panel px-3 text-table font-semibold text-ink transition-colors hover:bg-panel-hover disabled:cursor-default disabled:border-hairline disabled:text-disabled-ink disabled:hover:bg-panel"
            >
              {w.clear}
            </button>
          </div>
        </div>
      }
    >
      <div className="grid gap-5">
        <div>
          <MalaysiaMap selected={selected} outside={outside} onToggle={toggle} />
          <MapKey striped={outside.length > 0} />
        </div>
        {chosenOutside.length > 0 && <OutsideNote codes={chosenOutside} />}
        <p role="status" className="text-body text-ink">
          {selected.length > 0 ? (
            <>
              <span className="font-semibold">{w.placesSelected(selected.length)}</span>
              <span className="text-ink-muted">{`: ${w.placeList(selected.map((code) => stateNames[code]))}`}</span>
            </>
          ) : (
            <span className="text-ink-muted">{w.noPlaces}</span>
          )}
        </p>
        <PlaceList selected={selected} outside={outside} onToggle={toggle} stripesNote={outside.length > 0} />
      </div>
    </Pane>
  );
}

/** Says, calmly, which chosen places the policy's stated scope leaves out, and that including them is allowed. */
function OutsideNote({ codes }: { codes: StateCode[] }) {
  return (
    <div role="status" data-outside-note className="flex items-start gap-3 rounded-control border border-side-effect/35 bg-side-effect-tint px-4 py-3">
      <WarningDiamond aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-side-effect" />
      <div className="min-w-0">
        <p className="text-table font-semibold text-side-effect">{w.outsideTitle}</p>
        <p className="mt-0.5 text-table text-ink">{w.outsideBody(codes.map((code) => stateNames[code]))}</p>
      </div>
    </div>
  );
}

/** The map key: selected, not selected, and, when the policy has a stated scope, the stripes for places outside it. */
function MapKey({ striped }: { striped: boolean }) {
  return (
    <ul aria-label={w.legendLabel} className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-meta text-ink-muted">
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="size-3.5 rounded-tag bg-signboard" />
        {w.legendSelected}
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="size-3.5 rounded-tag border border-control/40 bg-[#DCE1E8]" />
        {w.legendUnselected}
      </li>
      {striped && (
        <li className="flex items-center gap-2" data-legend="outside">
          <span aria-hidden="true" className="legend-stripes size-3.5 rounded-tag border border-control/60" />
          {w.legendOutside}
        </li>
      )}
    </ul>
  );
}
