import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type Ref, type RefObject } from 'react';
import { stateNames } from '@constants/copy';
import { colors } from '@constants/theme';
import { cn } from '@utils/cn';
import { emergence, startClock } from './populationEntrance';
import { INNER, pointOf, radiusOf, type FieldFrame, type FieldLayout } from './populationLayout';
import { HIGHLIGHT_BIT, profileId, sliceOf, type Guide, type Highlight, type ShowcasePopulation } from './populationShowcaseModel';

// All 10,000 synthetic profiles as points on a canvas, placed by populationLayout in a wide ellipse. The page's one authored moment
// plays here: the points arrive state by state, in the order the generator allocated them, while the count above
// climbs to 10,000. Afterwards the canvas redraws only when the selection changes. The ten representative profiles
// sit on top as a radio group, so every profile a keyboard can reach is a real control; a click anywhere else picks the
// nearest profile.

const RIM = 9;
const TAU = Math.PI * 2;
/** Width over height, as the reference draws the population. */
const ASPECT = 1.31;

interface Size { width: number; height: number }
interface View { count: number; highlight: Highlight | null; guide: Guide | null; selected: number }

/** The largest ellipse of the field's proportions that fits the box, with room for the state rim. */
function frameOf({ width, height }: Size): FieldFrame {
  const rx = Math.max(0, Math.min(width / 2 - RIM, (height / 2 - RIM) * ASPECT));
  return { x: width / 2, y: height / 2, rx, ry: rx / ASPECT };
}

function paint(canvas: HTMLCanvasElement, size: Size, population: ShowcasePopulation, layout: FieldLayout, view: View) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const scale = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(size.width * scale) || canvas.height !== Math.round(size.height * scale)) {
    canvas.width = Math.round(size.width * scale);
    canvas.height = Math.round(size.height * scale);
  }
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, size.width, size.height);
  const frame = frameOf(size);
  const { x: cx, y: cy, rx, ry } = frame;
  const dot = Math.min(0.95, Math.max(0.55, Math.sqrt(rx * ry) / 150));

  const bit = view.highlight ? HIGHLIGHT_BIT[view.highlight] : 0;
  const layer = (lit: boolean, fill: string, alpha: number, size: number) => {
    context.globalAlpha = alpha;
    context.fillStyle = fill;
    context.beginPath();
    for (let index = 0; index < view.count; index += 1) {
      if (Boolean(population.traits[index]! & bit) !== lit) continue;
      const { x, y } = pointOf(layout, index, frame);
      context.moveTo(x + size, y);
      context.arc(x, y, size, 0, TAU);
    }
    context.fill();
  };
  layer(false, colors.railSoft, bit ? 0.24 : 0.55, dot);
  if (bit) layer(true, colors.panel, 0.95, dot * 1.45);

  // Guides sit over the points, in the panel's blue, so they read as cuts through the population.
  context.globalAlpha = 1;
  context.strokeStyle = '#123F69';
  context.lineWidth = ry > 80 ? 1.5 : 1;
  context.beginPath();
  if (view.guide === 'percentile') {
    for (const share of [0.2, 0.4, 0.6, 0.8]) {
      const ring = radiusOf(share);
      context.moveTo(cx + rx * ring, cy);
      context.ellipse(cx, cy, rx * ring, ry * ring, 0, 0, TAU);
    }
  }
  if (view.guide === 'states') {
    for (const { from } of layout.sectors) {
      context.moveTo(cx + rx * INNER * Math.sin(from), cy - ry * INNER * Math.cos(from));
      context.lineTo(cx + (rx + 3) * Math.sin(from), cy - (ry + 3) * Math.cos(from));
    }
  }
  context.stroke();

  if (view.count === population.count) {
    // The selected profile's state, marked on the rim, and the profile itself when no marker shows it.
    const sector = layout.sectors[population.stateIndex[view.selected]!]!;
    context.globalAlpha = 0.9;
    context.strokeStyle = colors.panel;
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(cx, cy, rx + 5, ry + 5, 0, sector.from - Math.PI / 2, sector.to - Math.PI / 2);
    context.stroke();
    if (!population.representatives.includes(view.selected)) {
      const { x, y } = pointOf(layout, view.selected, frame);
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(x, y, 5.5, 0, TAU);
      context.stroke();
      context.fillStyle = colors.panel;
      context.beginPath();
      context.arc(x, y, 2.2, 0, TAU);
      context.fill();
    }
  }
  context.globalAlpha = 1;
}

export interface PopulationFieldProps {
  population: ShowcasePopulation;
  layout: FieldLayout;
  highlight: Highlight | null;
  guide: Guide | null;
  selected: number;
  onSelect: (index: number) => void;
  clock: RefObject<number | null>;
  ref?: Ref<HTMLDivElement>;
}

export function PopulationField({ population, layout, highlight, guide, selected, onSelect, clock, ref }: PopulationFieldProps) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const markers = useRef<(HTMLButtonElement | null)[]>([]);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ width: Math.floor(width), height: Math.floor(height) });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (!element || size.width === 0 || size.height === 0) return;
    const start = startClock(clock);
    let request = 0;
    const draw = (now: number) => {
      const progress = emergence(now, start);
      paint(element, size, population, layout, { count: Math.round(progress * population.count), highlight, guide, selected });
      if (progress < 1) request = requestAnimationFrame(draw);
    };
    draw(performance.now());
    return () => cancelAnimationFrame(request);
  }, [population, layout, size, highlight, guide, selected, clock]);

  const frame = frameOf(size);

  const pick = (event: MouseEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    let nearest = -1;
    let best = 10 ** 2;
    for (let index = 0; index < population.count; index += 1) {
      const point = pointOf(layout, index, frame);
      const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
      if (distance < best) {
        best = distance;
        nearest = index;
      }
    }
    if (nearest >= 0) onSelect(nearest);
  };

  const step = (event: KeyboardEvent<HTMLButtonElement>, position: number) => {
    const last = population.representatives.length - 1;
    const keys: Record<string, number> = {
      ArrowRight: position + 1, ArrowDown: position + 1, ArrowLeft: position - 1, ArrowUp: position - 1, Home: 0, End: last,
    };
    const next = keys[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const wrapped = (next + last + 1) % (last + 1);
    onSelect(population.representatives[wrapped]!);
    markers.current[wrapped]?.focus();
  };

  const representative = population.representatives.indexOf(selected);

  return (
    <div ref={ref} className="relative my-[clamp(0.25rem,1vh,0.75rem)] min-h-32 w-full flex-1">
      <div ref={box} className="pointer-events-none absolute inset-0" />
      <div className="absolute inset-0">
        <canvas ref={canvas} aria-hidden="true" onClick={pick} className="absolute inset-0 size-full cursor-crosshair" />
        <div role="radiogroup" aria-label="Representative synthetic profiles, one per income decile" className="pe-fade pointer-events-none absolute inset-0 [--pe-delay:1850ms]">
          {frame.rx > 0 && population.representatives.map((index, position) => {
            const point = pointOf(layout, index, frame);
            const checked = index === selected;
            return (
              <button
                key={index}
                ref={(element) => { markers.current[position] = element; }}
                type="button"
                role="radio"
                aria-checked={checked}
                tabIndex={checked || (representative === -1 && position === 0) ? 0 : -1}
                aria-label={`${profileId(index)}, ${stateNames[sliceOf(population, index).code]}, income decile ${position + 1}`}
                onClick={() => onSelect(index)}
                onKeyDown={(event) => step(event, position)}
                style={{ left: point.x, top: point.y }}
                className="group pointer-events-auto absolute grid size-6 -translate-1/2 cursor-pointer place-items-center rounded-full"
              >
                <span className={cn(
                  'block rounded-full border-[1.5px] border-white transition-[width,height,background-color] duration-150',
                  checked ? 'size-3 bg-white shadow-[0_0_0_4px_rgb(255_255_255/0.22)]' : 'size-2.5 bg-[#123F69] group-hover:bg-white/60',
                )} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
