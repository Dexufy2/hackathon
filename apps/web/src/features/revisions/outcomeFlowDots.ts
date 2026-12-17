import type { Outcome } from '@civic/core';
import { BOX_PAD_Y, bezierAt, round1, type FlowBand, type FlowBox, type FlowPoint } from './outcomeFlowGeometry';

// The moving dots of the "who moved" flow chart: one dot per test citizen (evenly sampled above 300), each with a
// settled slot in its after box and the path it travels from its before box along its band, precomputed so the
// render and the GSAP timeline only read numbers.

/** Maximum number of moving dots drawn so large retests stay smooth at 60 fps. */
export const MAX_FLOW_DOTS = 300;

export interface FlowDot {
  id: string;
  bandKey: string;
  after: Outcome;
  /** Final settled coordinates inside the after box, rendered as the static SVG circle position. */
  endX: number;
  endY: number;
  /** Relative transform deltas (dx, dy from endX/endY) starting in the before box and ending at (0, 0). */
  deltas: FlowPoint[];
  /** Normalized stagger position in [0, 1] for deterministic timeline ordering. */
  stagger: number;
}

/** Allocates at most maxDots evenly across bands using largest-remainder rounding, keeping at least 1 per band. */
function allocateDotsPerBand(bands: readonly FlowBand[], total: number, maxDots: number): Map<string, number> {
  const counts = new Map<string, number>();
  if (total <= maxDots) {
    for (const band of bands) counts.set(band.key, band.count);
    return counts;
  }

  const base = bands.map((band) => {
    const exact = (band.count / total) * maxDots;
    const floor = Math.max(1, Math.floor(exact));
    return { key: band.key, floor, remainder: exact - Math.floor(exact) };
  });

  let assigned = base.reduce((sum, item) => sum + item.floor, 0);
  const byRemainderDesc = [...base].sort((a, b) => b.remainder - a.remainder);
  for (const item of byRemainderDesc) {
    if (assigned >= maxDots) break;
    item.floor += 1;
    assigned += 1;
  }

  // Minimum-1 floors across many small bands can push the sum above maxDots; trim from the largest band first.
  while (assigned > maxDots) {
    let largest = base[0];
    for (const item of base) {
      if (largest && item.floor > largest.floor) largest = item;
    }
    if (!largest || largest.floor <= 1) break;
    largest.floor -= 1;
    assigned -= 1;
  }

  for (const item of base) counts.set(item.key, item.floor);
  return counts;
}

/** Computes grid coordinates for dots stacked inside one box's inner dock strip. */
function dockSlots(box: FlowBox, count: number): FlowPoint[] {
  if (count <= 0) return [];
  const innerY = box.y + BOX_PAD_Y;
  const innerH = Math.max(10, box.height - BOX_PAD_Y * 2);
  const innerW = box.dockWidth;
  const cols = Math.max(2, Math.min(8, Math.ceil(Math.sqrt((count * innerW) / innerH))));
  const rows = Math.max(1, Math.ceil(count / cols));
  const stepX = cols > 1 ? innerW / (cols + 1) : innerW / 2;
  const stepY = rows > 1 ? innerH / (rows + 1) : innerH / 2;

  const points: FlowPoint[] = [];
  for (let i = 0; i < count; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    points.push({
      x: round1(box.dockX + stepX * (col + 1)),
      y: round1(innerY + stepY * (row + 1)),
    });
  }
  return points;
}

/** Computes relative transform deltas along one band from its before-box slot to its settled after-box slot. */
function dotDeltas(band: FlowBand, start: FlowPoint, end: FlowPoint, lane: number): FlowPoint[] {
  const p1 = bezierAt(band.curve, 0.2);
  const p2 = bezierAt(band.curve, 0.5);
  const p3 = bezierAt(band.curve, 0.8);
  const waypoints: FlowPoint[] = [
    start,
    { x: p1.x, y: round1(p1.y + lane * 0.7) },
    { x: p2.x, y: round1(p2.y + lane) },
    { x: p3.x, y: round1(p3.y + lane * 0.7) },
    end,
  ];
  return waypoints.map((pt) => ({ x: round1(pt.x - end.x), y: round1(pt.y - end.y) }));
}

/** Precomputes dot slots for each box in a column given per-band dot counts. */
function columnDotSlots(
  boxes: readonly FlowBox[],
  bands: readonly FlowBand[],
  perBand: ReadonlyMap<string, number>,
): Map<Outcome, FlowPoint[]> {
  const slots = new Map<Outcome, FlowPoint[]>();
  for (const box of boxes) {
    const count = bands
      .filter((band) => (box.side === 'before' ? band.before : band.after) === box.outcome)
      .reduce((sum, band) => sum + (perBand.get(band.key) ?? 0), 0);
    slots.set(box.outcome, dockSlots(box, count));
  }
  return slots;
}

/** Precomputes dot trajectories from stacked before-box slots along each band to stacked after-box slots. */
export function buildDots(
  bands: readonly FlowBand[],
  beforeBoxes: readonly FlowBox[],
  afterBoxes: readonly FlowBox[],
  total: number,
): { dots: FlowDot[]; sampled: boolean } {
  if (total === 0) return { dots: [], sampled: false };
  const sampled = total > MAX_FLOW_DOTS;
  const perBand = allocateDotsPerBand(bands, total, MAX_FLOW_DOTS);
  const beforeSlots = columnDotSlots(beforeBoxes, bands, perBand);
  const afterSlots = columnDotSlots(afterBoxes, bands, perBand);
  const beforeCursor = new Map<Outcome, number>();
  const afterCursor = new Map<Outcome, number>();
  const totalDots = Array.from(perBand.values()).reduce((sum, n) => sum + n, 0);
  const dots: FlowDot[] = [];

  for (const band of bands) {
    const count = perBand.get(band.key) ?? 0;
    const spread = Math.max(0, band.thickness * 0.32 - 1.5);
    for (let i = 0; i < count; i += 1) {
      const bIdx = beforeCursor.get(band.before) ?? 0;
      const aIdx = afterCursor.get(band.after) ?? 0;
      beforeCursor.set(band.before, bIdx + 1);
      afterCursor.set(band.after, aIdx + 1);
      const start = beforeSlots.get(band.before)?.[bIdx] ?? { x: band.curve.x0 - 8, y: band.curve.y0 };
      const end = afterSlots.get(band.after)?.[aIdx] ?? { x: band.curve.x1 + 8, y: band.curve.y1 };
      const lane = count > 1 ? (i / (count - 1) - 0.5) * 2 * spread : 0;
      const index = dots.length;
      dots.push({
        id: `${band.key}:${i}`,
        bandKey: band.key,
        after: band.after,
        endX: end.x,
        endY: end.y,
        deltas: dotDeltas(band, start, end, lane),
        stagger: totalDots > 1 ? round1((index / (totalDots - 1)) * 1000) / 1000 : 0,
      });
    }
  }
  return { dots, sampled };
}

