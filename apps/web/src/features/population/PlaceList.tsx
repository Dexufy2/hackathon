import { useId, useState } from 'react';
import { Search } from 'lucide-react';
import type { StateCode } from '@civic/core';
import { populationWords, stateNames } from '@constants/copy';
import { cn } from '@utils/cn';
import { eastPlaces, westPlaces } from './placeGroups';
import { populationLocalWords } from './populationCopy';

// The map's accessible twin: every state and federal territory as a named checkbox, in its region, with a search box
// that narrows the list by name. A place outside the policy's stated scope carries the map's stripes, explained in a
// line under the heading, and a written "Outside scope" tag once it is chosen. Keyboard and screen-reader users, and anyone who knows the name, choose here without
// aiming at the map.

const w = populationWords;

export interface PlaceListProps {
  selected: readonly StateCode[];
  outside: readonly StateCode[];
  onToggle: (code: StateCode) => void;
  /** Shows the line that says what the stripes mean, when some places are outside the policy's stated scope. */
  stripesNote?: boolean;
}

/** Shows the search box and the two regions' checkboxes, filtered by what is typed. */
export function PlaceList({ selected, outside, onToggle, stripesNote = false }: PlaceListProps) {
  const [query, setQuery] = useState('');
  const headingId = useId();
  const searchId = useId();
  const needle = query.trim().toLowerCase();
  const matches = (code: StateCode) => needle === '' || stateNames[code].toLowerCase().includes(needle);
  const groups = [
    { label: w.peninsularGroup, places: westPlaces.filter(matches) },
    { label: w.eastGroup, places: eastPlaces.filter(matches) },
  ].filter((group) => group.places.length > 0);

  return (
    <section aria-labelledby={headingId} className="border-t border-hairline pt-5">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="grid gap-1">
          <h3 id={headingId} className="text-table font-semibold text-ink">{w.listHeading}</h3>
          {stripesNote && (
            <p className="flex items-center gap-2 text-meta text-ink-muted">
              <span aria-hidden="true" className="legend-stripes block size-3.5 shrink-0 rounded-tag border border-control/60" />
              {populationLocalWords.stripesMeaning}
            </p>
          )}
        </div>
        <div className="relative w-full sm:w-72">
          <label htmlFor={searchId} className="sr-only">{w.searchLabel}</label>
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder={w.searchPlaceholder}
            onChange={(event) => setQuery(event.target.value)}
            className="h-9 w-full rounded-control border border-control bg-panel pr-3 pl-9 text-table text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signboard"
          />
        </div>
      </div>

      {groups.length === 0 ? (
        <p role="status" className="mt-4 text-table text-ink-muted">{w.noMatches(query.trim())}</p>
      ) : (
        <div className="mt-4 grid gap-5">
          {groups.map((group) => (
            <fieldset key={group.label} className="min-w-0">
              <legend className="mb-2 text-meta font-semibold text-ink-muted">{group.label}</legend>
              <ul className="grid grid-cols-1 gap-1.5 min-[480px]:grid-cols-2 lg:grid-cols-3">
                {group.places.map((code) => (
                  <PlaceCheckbox key={code} code={code} checked={selected.includes(code)} out={outside.includes(code)} onToggle={onToggle} />
                ))}
              </ul>
            </fieldset>
          ))}
        </div>
      )}
    </section>
  );
}

interface PlaceCheckboxProps {
  code: StateCode;
  checked: boolean;
  out: boolean;
  onToggle: (code: StateCode) => void;
}

/** Draws one place as a full-width checkbox row with its full name, and a quiet tag when outside the scope. */
function PlaceCheckbox({ code, checked, out, onToggle }: PlaceCheckboxProps) {
  return (
    <li>
      <label
        className={cn(
          'flex min-h-10 cursor-pointer items-center gap-2.5 rounded-control border px-3 py-2 text-table transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-signboard',
          checked ? 'border-signboard bg-selected text-ink' : 'border-hairline bg-panel text-ink hover:bg-panel-hover',
        )}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={() => onToggle(code)}
          className="size-4 shrink-0 cursor-pointer accent-signboard focus-visible:outline-none"
        />
        <span className="min-w-0 flex-1 font-semibold">{stateNames[code]}</span>
        {out && checked && (
          <span className="shrink-0 rounded-tag bg-side-effect-tint px-1.5 py-0.5 text-caption font-semibold text-side-effect">{w.outsideTag}</span>
        )}
        {out && !checked && (
          <span title={w.legendOutside} className="shrink-0">
            <span aria-hidden="true" className="legend-stripes block size-3.5 rounded-tag border border-control/60" />
            <span className="sr-only">{w.outsideTag}</span>
          </span>
        )}
      </label>
    </li>
  );
}
