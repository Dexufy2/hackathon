import type { Ref } from 'react';
import { cn } from '@utils/cn';
import { delay } from './populationEntrance';

// The statistical engine: three concentric rings round a dense disc of particles and a white Σ medallion. Each ring is
// one of the generator's methods, drawn from the real figures:
//   Outer ring   allocation: one arc per state, as long as the state's share of the 10,000 profiles.
//   Middle ring  sampling: one tick for each of the 100 income percentile strata every state is drawn across.
//   Inner ring   weighting: each profile stands for its state's households divided by its profiles.
// The state arcs come from the drawn population; until it arrives the outer ring is whole.

export type EngineFocus = 'strata' | 'allocation' | 'weighting';

const C = 100;
const OUTER = 96;
const MIDDLE = 78;
const INNER = 59;
const MEDALLION = 31;

function at(radius: number, angle: number): [number, number] {
  return [C + radius * Math.sin(angle), C - radius * Math.cos(angle)];
}

function arc(radius: number, from: number, to: number): string {
  const [x0, y0] = at(radius, from);
  const [x1, y1] = at(radius, to);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${radius} ${radius} 0 ${to - from > Math.PI ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

const ticks = Array.from({ length: 100 }, (_, index) => {
  const angle = (index / 100) * Math.PI * 2;
  const [x0, y0] = at(MIDDLE, angle);
  const [x1, y1] = at(MIDDLE + (index % 10 === 0 ? 5 : 3), angle);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}L${x1.toFixed(2)} ${y1.toFixed(2)}`;
}).join('');

// A sunflower disc between the medallion and the outer ring, densest towards the middle of the annulus.
const particles = Array.from({ length: 170 }, (_, index) => {
  const share = Math.sqrt((index + 0.5) / 170);
  const radius = MEDALLION + 5 + share * (OUTER - MEDALLION - 9);
  const angle = index * Math.PI * (3 - Math.sqrt(5));
  const [x, y] = at(radius, angle);
  return { x, y, size: index % 7 === 0 ? 1.6 : 1.15, opacity: 0.32 + 0.3 * Math.sin(share * Math.PI) };
});

/** One arc per state on the outer ring, clockwise from twelve o'clock, each as long as the state's share. */
function arcsOf(shares: number[]): { index: number; path: string }[] {
  let angle = 0;
  return shares.map((share, index) => {
    const from = angle;
    angle += share * Math.PI * 2;
    const gap = Math.min(0.03, share * Math.PI * 0.5);
    return { index, path: arc(OUTER, from + gap / 2, angle - gap / 2) };
  });
}

export interface EngineProps {
  /** Each state's share of the profiles, in data-pack order; null until the population is drawn. */
  shares: number[] | null;
  /** The state of the profile in the inspector, lit on the outer ring. */
  activeState: number | null;
  /** The ring the shown domain or method concerns. */
  focus: EngineFocus | null;
  ref?: Ref<SVGSVGElement>;
}

export function StatisticalEngine({ shares, activeState, focus, ref }: EngineProps) {
  const arcs = arcsOf(shares ?? []);
  const ring = (which: EngineFocus) => (focus === which ? 'stroke-signboard/75' : 'stroke-rail-soft');

  return (
    <svg ref={ref} aria-hidden="true" viewBox="0 0 200 200" className="pe-engine block size-full overflow-visible" data-focus={focus ?? undefined}>
      {arcs.length > 0
        ? arcs.map(({ index, path }) => (
          <path key={index} d={path} pathLength={1} fill="none" strokeLinecap="round"
            strokeWidth={activeState === index ? 3.5 : focus === 'allocation' ? 2 : 1.5}
            className={cn('pe-draw transition-[stroke,stroke-width] duration-200', activeState === index || focus === 'allocation' ? 'stroke-signboard' : 'stroke-rail-soft')}
            style={delay(900 + index * 18)} />
        ))
        : <circle cx={C} cy={C} r={OUTER} fill="none" strokeWidth="1.5" className="pe-fade stroke-rail-soft" style={delay(900)} />}
      <circle cx={C} cy={C} r={MIDDLE} pathLength={1} fill="none" strokeWidth={1.25}
        transform={`rotate(-90 ${C} ${C})`} className={cn('pe-draw transition-[stroke] duration-200', ring('strata'))} style={delay(960)} />
      <path d={ticks} strokeWidth=".8" className={cn('pe-fade transition-[stroke] duration-200', ring('strata'))} style={delay(1080)} />
      <circle cx={C} cy={C} r={INNER} pathLength={1} fill="none" strokeWidth={1.25}
        transform={`rotate(-90 ${C} ${C})`} className={cn('pe-draw transition-[stroke] duration-200', ring('weighting'))} style={delay(1020)} />
      <g className="pe-turn-in fill-signboard" style={delay(1060)}>
        {particles.map(({ x, y, size, opacity }, index) => <circle key={index} cx={x.toFixed(2)} cy={y.toFixed(2)} r={size} opacity={opacity.toFixed(2)} />)}
      </g>
      <g className="pe-core" style={delay(1150)}>
        <circle cx={C} cy={C} r={MEDALLION} className="fill-panel stroke-hairline" strokeWidth="1.25" />
        <path d="M114 87V83H86l15 17-15 17h28v-4" fill="none" strokeWidth="3.2" strokeLinejoin="round" className="stroke-signboard" />
      </g>
    </svg>
  );
}
