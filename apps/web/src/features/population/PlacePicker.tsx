import { useId, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { StateCode } from '@civic/core';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { populationWords, stateNames } from '@constants/copy';
import { allPlaces, eastPlaces, eastTiles, togglePlace, westPlaces, westTiles, type PlaceTile } from './placeTiles';

// The Places panel: a responsive geographic tile map of the 16 places in Malaysia, each a toggle button, paired with
// Whole Malaysia, West, East, and Clear shortcuts in the header and Start testing in the footer action bar.

const w = populationWords;

export interface PlacePickerProps {
  selected: StateCode[];
  onChange: (next: StateCode[]) => void;
  /** Called with the tile last hovered, keyboard-focused or clicked, whose figures the evidence panel shows. */
  onFocusPlace?: (code: StateCode) => void;
  /** Start testing, at the end of the action bar. */
  action?: ReactNode;
}

/** Shows the Places panel: the shortcuts, the tile map of the 16 places, and how many are chosen. */
export function PlacePicker({ selected, onChange, onFocusPlace, action }: PlacePickerProps) {
  const headingId = useId();
  const shortcuts: { label: string; places: readonly StateCode[] }[] = [
    { label: w.wholeMalaysia, places: allPlaces },
    { label: w.west, places: westPlaces },
    { label: w.east, places: eastPlaces },
  ];
  const blockProps = { selected, onChange, onFocusPlace };

  return (
    <Pane
      aria-labelledby={headingId}
      header={
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
          <h2 id={headingId} className="text-title text-ink">{w.places}</h2>
          <div className="flex flex-wrap items-center gap-2">
            {shortcuts.map(({ label, places }) => (
              <Button key={label} variant="outline" size="sm" onClick={() => onChange([...places])}>
                {label}
              </Button>
            ))}
            <Button variant="ghost" size="sm" className="underline underline-offset-3 hover:bg-transparent" onClick={() => onChange([])}>
              {w.clear}
            </Button>
          </div>
        </div>
      }
      actions={
        <>
          <p className="min-w-[16rem] flex-1 text-body text-ink">{selected.length > 0 ? w.placesSelected(selected.length) : w.noPlaces}</p>
          {action}
        </>
      }
    >
      <div role="group" aria-label={w.mapLabel} className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,4fr)_minmax(0,3fr)] md:items-start md:gap-5">
        <TileBlock label={w.westGroup} tiles={westTiles} columns="grid-cols-4" {...blockProps} />
        <TileBlock
          label={w.eastGroup}
          tiles={eastTiles}
          columns="grid-cols-3"
          className="md:border-l md:border-dashed md:border-hairline md:pl-5"
          {...blockProps}
        />
      </div>
    </Pane>
  );
}

interface TileBlockProps extends Pick<PlacePickerProps, 'selected' | 'onChange' | 'onFocusPlace'> {
  label: string;
  tiles: readonly PlaceTile[];
  /** The block's grid columns, as complete Tailwind classes. */
  columns: string;
  className?: string;
}

/** Draws one block of the map, West or East, with its caption and its tiles at their grid places. */
function TileBlock({ label, tiles, columns, className, selected, onChange, onFocusPlace }: TileBlockProps) {
  const captionId = useId();
  return (
    <div role="group" aria-labelledby={captionId} className={['min-w-0', className].filter(Boolean).join(' ')}>
      <p id={captionId} className="mb-3 text-meta font-semibold text-ink-muted">{label}</p>
      <div className={`grid auto-rows-[minmax(58px,auto)] gap-1.5 design:gap-2 ${columns}`}>
        {tiles.map((tile) => (
          <PlaceToggle
            key={tile.code}
            tile={tile}
            pressed={selected.includes(tile.code)}
            onToggle={() => onChange(togglePlace(selected, tile.code))}
            onFocusPlace={onFocusPlace}
          />
        ))}
      </div>
    </div>
  );
}

interface PlaceToggleProps {
  tile: PlaceTile;
  pressed: boolean;
  onToggle: () => void;
  onFocusPlace?: (code: StateCode) => void;
}

/** Draws one place as a toggle tile: its code and name, with a tick and the Signboard ring while it is chosen. The
 * visible code and name are its accessible name too, as in "SWK Sarawak". */
function PlaceToggle({ tile, pressed, onToggle, onFocusPlace }: PlaceToggleProps) {
  const name = stateNames[tile.code];
  const point = () => onFocusPlace?.(tile.code);
  return (
    <button
      type="button"
      aria-pressed={pressed}
      title={name}
      style={{ gridRowStart: tile.row, gridColumnStart: tile.column }}
      onMouseEnter={point}
      onFocus={point}
      onClick={() => {
        onToggle();
        point();
      }}
      className={[
        'flex min-w-0 cursor-pointer flex-col justify-center rounded-control border px-2 py-2 text-left transition-colors',
        pressed ? 'border-signboard bg-selected ring-1 ring-signboard ring-inset' : 'border-control bg-panel hover:bg-panel-hover',
      ].join(' ')}
    >
      <span className={['flex items-center justify-between gap-1 font-num text-meta font-semibold', pressed ? 'text-signboard' : 'text-ink'].join(' ')}>
        {tile.code}
        {pressed && <Check aria-hidden="true" strokeWidth={3} className="size-3.5 shrink-0" />}
      </span>{' '}
      <span className="mt-0.5 line-clamp-2 text-[11px] leading-3.5 text-ink-muted design:text-caption design:leading-4">{name}</span>
    </button>
  );
}
