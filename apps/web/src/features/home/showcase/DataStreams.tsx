import { useId } from 'react';
import { delay } from './populationEntrance';
import { DOMAINS, type DomainKey } from './populationShowcaseModel';

// The streams that join the three parts of page 01, drawn over the whole section from measured positions. Ten flow in,
// one per domain, from beside the two columns of domains into the engine's outer ring; five flow out of the engine,
// across the edge of the blue panel, to where the population is drawn. Sampled domains flow as solid lines, context
// domains as dashed ones. The shown domain's stream is lit; choosing a domain sends one pulse along its path, through the
// engine and into the population, and then the page is still again.

export interface StreamGeometry {
  width: number;
  height: number;
  /** Where each domain's stream starts, in DOMAINS order. */
  ports: { x: number; y: number }[];
  /** The engine's centre and the radius its streams meet. */
  engine: { x: number; y: number; r: number };
  /** The x of the white and blue edge. */
  edge: number;
  /** Where the five outflows meet, just inside the blue panel. */
  target: { x: number; y: number };
}

/** The angle between neighbouring inflows where they meet the ring, and between neighbouring outflows. */
const IN_STEP = (2.6 * Math.PI) / 180;
const OUT_STEP = (6 * Math.PI) / 180;
const OUTFLOWS = [-2, -1, 0, 1, 2];
const round = (value: number) => Math.round(value * 10) / 10;

function onRing({ engine }: StreamGeometry, angle: number): [number, number] {
  return [engine.x + engine.r * Math.sin(angle), engine.y - engine.r * Math.cos(angle)];
}

function inflow(geometry: StreamGeometry, index: number, rank: number): string {
  const port = geometry.ports[index]!;
  // The streams meet the ring's left side in a tight fan, in the order they start, top to bottom.
  const angle = 1.5 * Math.PI + ((geometry.ports.length - 1) / 2 - rank) * IN_STEP;
  const [x, y] = onRing(geometry, angle);
  const reach = Math.max(24, x - port.x);
  return `M${round(port.x)} ${round(port.y)}C${round(port.x + reach * 0.55)} ${round(port.y)} ${round(x - reach * 0.4)} ${round(y)} ${round(x)} ${round(y)}`;
}

function outflow(geometry: StreamGeometry, offset: number): string {
  const [x, y] = onRing(geometry, Math.PI / 2 + offset * OUT_STEP);
  const { target } = geometry;
  const reach = Math.max(16, target.x - x);
  return `M${round(x)} ${round(y)}C${round(x + reach * 0.5)} ${round(y)} ${round(target.x - reach * 0.45)} ${round(target.y)} ${round(target.x)} ${round(target.y)}`;
}

export function DataStreams({ geometry, shown, pulse }: { geometry: StreamGeometry; shown: DomainKey; pulse: number }) {
  const id = useId();
  const active = DOMAINS.findIndex((domain) => domain.key === shown);
  // Each stream's place in the fan follows where it starts, so no two cross.
  const order = geometry.ports.map((port, index) => ({ y: port.y, index })).sort((a, b) => a.y - b.y).map(({ index }) => index);
  const rank = (index: number) => order.indexOf(index);
  const left = Math.min(...geometry.ports.map((port) => port.x)) - 4;
  const outs = OUTFLOWS.map((offset) => ({ offset, d: outflow(geometry, offset) }));
  const centre = outs[2]!.d;

  return (
    <svg
      aria-hidden="true"
      width={geometry.width}
      height={geometry.height}
      className="pointer-events-none absolute inset-0 overflow-visible max-[899px]:hidden"
    >
      <defs>
        <clipPath id={`${id}-in`}>
          <rect className="pe-wipe" x={left} y={0} width={Math.max(0, geometry.engine.x - left)} height={geometry.height} style={delay(400)} />
        </clipPath>
        <clipPath id={`${id}-white`}>
          <rect x={0} y={0} width={geometry.edge} height={geometry.height} />
        </clipPath>
        <clipPath id={`${id}-blue`}>
          <rect x={geometry.edge} y={0} width={Math.max(0, geometry.width - geometry.edge)} height={geometry.height} />
        </clipPath>
      </defs>

      <g clipPath={`url(#${id}-in)`} fill="none">
        {DOMAINS.map((domain, index) => index === active ? null : (
          <path
            key={domain.key}
            d={inflow(geometry, index, rank(index))}
            className="stroke-rail-line"
            strokeOpacity={0.5}
            strokeWidth={1}
            strokeDasharray={domain.role === 'context' ? '2 3' : undefined}
          />
        ))}
        {active >= 0 && (
          <path
            d={inflow(geometry, active, rank(active))}
            className="stroke-signboard"
            strokeWidth={2}
            strokeDasharray={DOMAINS[active]!.role === 'context' ? '5 3' : undefined}
          />
        )}
      </g>
      {active >= 0 && (
        <circle className="pe-fade fill-signboard" cx={round(geometry.ports[active]!.x)} cy={round(geometry.ports[active]!.y)} r={2.75} style={delay(400)} />
      )}

      {/* The same five paths, signboard blue over white and white over blue, so each line keeps to its ground. */}
      <g clipPath={`url(#${id}-white)`} fill="none" className="stroke-signboard">
        {outs.map(({ offset, d }) => (
          <path key={offset} d={d} pathLength={1} className="pe-draw" strokeOpacity={offset === 0 ? 0.85 : 0.4} strokeWidth={offset === 0 ? 1.75 : 1} style={delay(1250 + Math.abs(offset) * 40)} />
        ))}
      </g>
      <g clipPath={`url(#${id}-blue)`} fill="none" className="stroke-white">
        {outs.map(({ offset, d }) => (
          <path key={offset} d={d} pathLength={1} className="pe-draw" strokeOpacity={offset === 0 ? 0.85 : 0.45} strokeWidth={offset === 0 ? 1.75 : 1} style={delay(1250 + Math.abs(offset) * 40)} />
        ))}
      </g>
      <circle cx={round(geometry.target.x)} cy={round(geometry.target.y)} r={3.5} className="pe-fade fill-white" style={delay(1450)} />

      {/* One pulse per choice: down the chosen stream, through the engine, out into the population. */}
      {pulse > 0 && active >= 0 && (
        <g key={pulse} fill="none" strokeLinecap="round">
          <path d={inflow(geometry, active, rank(active))} pathLength={1} className="pe-pulse stroke-signboard" strokeWidth={4} />
          <path d={centre} pathLength={1} clipPath={`url(#${id}-white)`} className="pe-pulse stroke-signboard" strokeWidth={4} style={delay(520)} />
          <path d={centre} pathLength={1} clipPath={`url(#${id}-blue)`} className="pe-pulse stroke-white" strokeWidth={4} style={delay(520)} />
        </g>
      )}
    </svg>
  );
}
