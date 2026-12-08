import { useId, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Check } from 'lucide-react';
import type { StateCode } from '@civic/core';
import { populationWords, stateNames } from '@constants/copy';
import { cn } from '@utils/cn';
import { MAP_CALLOUTS, MAP_VIEWBOX, PLACE_SHAPES } from './malaysiaMapShapes';

// The interactive map of Malaysia's 16 places. Each state is a toggle drawn as its real outline: civic blue when
// chosen, light grey when not, with diagonal stripes over places outside the policy's stated scope. Hover or keyboard
// focus names the place in a tooltip; Enter or Space toggles it. Kuala Lumpur, Putrajaya and Labuan are too small to
// hit, so each is a labelled callout button joined to its marker (a row of buttons under the map on a phone).

const w = populationWords;
const SMALL: readonly StateCode[] = MAP_CALLOUTS.map((callout) => callout.code);

export interface MalaysiaMapProps {
  selected: readonly StateCode[];
  /** Places outside the policy's stated scope, striped on the map whether chosen or not. */
  outside: readonly StateCode[];
  onToggle: (code: StateCode) => void;
}

/** Turns a map point into percentages of the drawing, for placing HTML over the SVG. */
function percentOf([x, y]: readonly [number, number]): { left: number; top: number } {
  return { left: ((x - MAP_VIEWBOX.x) / MAP_VIEWBOX.width) * 100, top: ((y - MAP_VIEWBOX.y) / MAP_VIEWBOX.height) * 100 };
}

/** Shows the map with its federal territory callouts and the tooltip of the place pointed at. */
export function MalaysiaMap({ selected, outside, onToggle }: MalaysiaMapProps) {
  // The place last hovered or focused, whichever came last, names the tooltip; focus draws the thicker ring.
  const [pointed, setPointed] = useState<StateCode | null>(null);
  const [focused, setFocused] = useState<StateCode | null>(null);
  const id = useId().replace(/:/g, '');
  const release = (code: StateCode) => setPointed((current) => (current === code ? null : current));
  const isOn = (code: StateCode) => selected.includes(code);
  const isOut = (code: StateCode) => outside.includes(code);

  /** Toggles on Enter or Space, as a button does. */
  const keyToggle = (code: StateCode) => (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onToggle(code);
  };
  const pointer = (code: StateCode) => ({
    onMouseEnter: () => setPointed(code),
    onMouseLeave: () => release(code),
    onFocus: () => {
      setFocused(code);
      setPointed(code);
    },
    onBlur: () => {
      setFocused((current) => (current === code ? null : current));
      release(code);
    },
  });

  const { x, y, width, height } = MAP_VIEWBOX;
  return (
    <div className="relative">
      <svg
        viewBox={`${x} ${y} ${width} ${height}`}
        role="group"
        aria-label={w.mapLabel}
        className="block h-auto w-full select-none"
      >
        <defs>
          <pattern id={`${id}-stripes`} patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)">
            <rect width="7" height="7" fill="transparent" />
            <line x1="0" y1="0" x2="0" y2="7" stroke="#5A6474" strokeOpacity="0.55" strokeWidth="1.6" />
          </pattern>
          <pattern id={`${id}-stripes-on`} patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)">
            <rect width="7" height="7" fill="transparent" />
            <line x1="0" y1="0" x2="0" y2="7" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.6" />
          </pattern>
        </defs>

        {PLACE_SHAPES.map(({ code, d }) => {
          const small = SMALL.includes(code);
          const on = isOn(code);
          return (
            <path
              key={code}
              d={d}
              data-place={code}
              data-selected={on || undefined}
              data-outside={isOut(code) || undefined}
              role={small ? undefined : 'button'}
              tabIndex={small ? undefined : 0}
              aria-hidden={small || undefined}
              aria-pressed={small ? undefined : on}
              aria-label={small ? undefined : w.placeName(stateNames[code], isOut(code))}
              vectorEffect="non-scaling-stroke"
              strokeWidth={1}
              strokeLinejoin="round"
              className={cn(
                'cursor-pointer stroke-white transition-[fill] duration-150 outline-none',
                on ? 'fill-signboard hover:fill-signboard-hover' : 'fill-[#DCE1E8] hover:fill-[#C5CEDA]',
              )}
              onClick={() => onToggle(code)}
              onKeyDown={small ? undefined : keyToggle(code)}
              {...pointer(code)}
            />
          );
        })}

        {PLACE_SHAPES.filter(({ code }) => isOut(code)).map(({ code, d }) => (
          <path key={`stripes-${code}`} d={d} aria-hidden="true" pointerEvents="none" fill={`url(#${id}-stripes${isOn(code) ? '-on' : ''})`} />
        ))}

        {MAP_CALLOUTS.map(({ code, anchor }) => {
          const centre = PLACE_SHAPES.find((shape) => shape.code === code)?.centre ?? anchor;
          const on = isOn(code);
          return (
            <g key={`marker-${code}`} aria-hidden="true">
              <line
                x1={anchor[0]} y1={anchor[1]} x2={centre[0]} y2={centre[1]}
                vectorEffect="non-scaling-stroke" strokeWidth={1} className="hidden stroke-control sm:inline"
              />
              <circle
                cx={centre[0]} cy={centre[1]} r={4.5}
                vectorEffect="non-scaling-stroke" strokeWidth={2}
                className={cn('cursor-pointer stroke-white', on ? 'fill-signboard' : 'fill-control')}
                onClick={() => onToggle(code)}
                onMouseEnter={() => setPointed(code)}
                onMouseLeave={() => release(code)}
              />
            </g>
          );
        })}

        {pointed && (
          <path
            d={PLACE_SHAPES.find((shape) => shape.code === pointed)?.d}
            aria-hidden="true"
            pointerEvents="none"
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeWidth={focused === pointed ? 3 : 1.5}
            strokeLinejoin="round"
            className="stroke-ink"
          />
        )}
      </svg>

      <div role="group" aria-label={w.federalTerritories} className="mt-3 flex flex-wrap items-center gap-2 sm:mt-0 sm:contents">
        <span aria-hidden="true" className="text-meta font-semibold text-ink-muted sm:hidden">{w.federalTerritories}</span>
        {MAP_CALLOUTS.map(({ code, anchor, side }) => {
          const { left, top } = percentOf(anchor);
          const on = isOn(code);
          const out = isOut(code);
          return (
            <button
              key={code}
              type="button"
              aria-pressed={on}
              aria-label={w.placeName(stateNames[code], out)}
              data-callout={code}
              style={{ '--x': `${left}%`, '--y': `${top}%` } as CSSProperties}
              className={cn(
                'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-meta font-semibold whitespace-nowrap transition-colors',
                'sm:absolute sm:top-(--y) sm:left-(--x) sm:h-7 sm:-translate-y-1/2 sm:px-2.5',
                side === 'left' ? 'sm:-translate-x-full' : '',
                on ? 'border-signboard bg-signboard text-white hover:bg-signboard-hover' : 'border-control bg-panel text-ink hover:bg-panel-hover',
                out && !on && 'callout-outside',
                out && on && 'callout-outside-on',
              )}
              onClick={() => onToggle(code)}
              {...pointer(code)}
            >
              {on && <Check aria-hidden="true" strokeWidth={3} className="size-3.5 shrink-0" />}
              {stateNames[code]}
            </button>
          );
        })}
      </div>

      {pointed && <MapTooltip code={pointed} on={isOn(pointed)} out={isOut(pointed)} />}
    </div>
  );
}

/** Names the place pointed at, over its centre, with whether it is chosen and whether it is outside the scope. */
function MapTooltip({ code, on, out }: { code: StateCode; on: boolean; out: boolean }) {
  const centre = PLACE_SHAPES.find((shape) => shape.code === code)?.centre;
  if (!centre) return null;
  const { left, top } = percentOf(centre);
  // Kept inside the map near its edges, so it never pushes the page sideways.
  const align = left > 65 ? '-translate-x-[calc(100%-16px)]' : left < 35 ? '-translate-x-4' : '-translate-x-1/2';
  return (
    <div
      aria-hidden="true"
      data-tooltip={code}
      style={{ left: `${left}%`, top: `${top}%` }}
      className={cn(
        'pointer-events-none absolute z-10 -translate-y-[calc(100%+12px)] rounded-control border border-hairline bg-panel px-3 py-2 shadow-overlay',
        align,
      )}
    >
      <p className="text-table font-semibold whitespace-nowrap text-ink">{stateNames[code]}</p>
      <p className="text-caption whitespace-nowrap text-ink-muted">
        {on ? w.tooltipSelected : w.tooltipUnselected}
        {out && ` · ${w.legendOutside}`}
      </p>
    </div>
  );
}
