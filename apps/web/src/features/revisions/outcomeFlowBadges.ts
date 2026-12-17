import { bezierAt, round1, type FlowBand, type FlowCurve, type FlowPoint } from './outcomeFlowGeometry';

// Where each band's count badge sits on the "who moved" flow chart: on the band's own curve where it can, nudged off
// it only when bands crowd together, so no two badges ever overlap. Largest band first, so the big numbers sit on
// their bands' midpoints. The layout passes only the moved bands; a kept band shows no badge.

export const FLOW_BADGE_HEIGHT = 24;
export const FLOW_BADGE_GAP = 2;
const BADGE_NUDGE_STEP = FLOW_BADGE_HEIGHT + FLOW_BADGE_GAP;

/** Candidate t positions from 0.1 to 0.9 in 0.05 steps, ordered outward from the midpoint 0.5. */
const LABEL_T_CANDIDATES: readonly number[] = [
  0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7, 0.25, 0.75, 0.2, 0.8, 0.15, 0.85, 0.1, 0.9,
];

/** The part of a band that badge placement reads. */
export type BadgeBand = Pick<FlowBand, 'key' | 'count' | 'thickness' | 'curve'>;

/** The highest and lowest badge centre that keeps a badge inside the chart. */
export interface BadgeBounds {
  minY: number;
  maxY: number;
}

interface BadgeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Measures pill width for a count badge so 1- to 4-digit numbers sit comfortably inside. */
export function pillWidth(count: number): number {
  const digits = count.toLocaleString('en-GB').length;
  if (digits <= 2) return 34;
  if (digits === 3) return 42;
  return 52;
}

/** Tests whether two centered badge rectangles overlap or come closer than FLOW_BADGE_GAP. */
function rectsOverlap(a: BadgeRect, b: BadgeRect): boolean {
  return (
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 + FLOW_BADGE_GAP
    && Math.abs(a.y - b.y) < (a.height + b.height) / 2 + FLOW_BADGE_GAP
  );
}

/** Measures minimum edge-to-edge clearance from a candidate badge to all already-placed badges. */
function minRectClearance(candidate: BadgeRect, placed: readonly BadgeRect[]): number {
  if (placed.length === 0) return Number.POSITIVE_INFINITY;
  let worst = Number.POSITIVE_INFINITY;
  for (const other of placed) {
    const dx = Math.abs(candidate.x - other.x) - (candidate.width + other.width) / 2 - FLOW_BADGE_GAP;
    const dy = Math.abs(candidate.y - other.y) - (candidate.height + other.height) / 2 - FLOW_BADGE_GAP;
    const clearance = Math.max(dx, dy);
    if (clearance < worst) worst = clearance;
  }
  return worst;
}

/** Lists y-nudge offsets in multiples of 26 px within a symmetric vertical limit. */
function yNudgeOffsets(maxOffset: number): number[] {
  const offsets = [0];
  for (let step = BADGE_NUDGE_STEP; step <= maxOffset; step += BADGE_NUDGE_STEP) {
    offsets.push(-step, step);
  }
  return offsets;
}

/** Picks a non-overlapping badge point along the band's curve, trying t in 0.05 steps then y nudges by 26 px. */
function pickLabelPoint(
  curve: FlowCurve,
  width: number,
  thickness: number,
  placed: readonly BadgeRect[],
  chartBounds: BadgeBounds,
): FlowPoint {
  const inBandOffsets = yNudgeOffsets(Math.floor(thickness / 2));
  const fallbackLimit = Math.max(BADGE_NUDGE_STEP * 4, chartBounds.maxY - chartBounds.minY);
  const allOffsets = yNudgeOffsets(fallbackLimit);

  // First pass: stay on the centerline (dy = 0) or within the band's own thickness.
  for (const dy of inBandOffsets) {
    for (const t of LABEL_T_CANDIDATES) {
      const base = bezierAt(curve, t);
      const y = round1(base.y + dy);
      if (y < chartBounds.minY || y > chartBounds.maxY) continue;
      const candidate: BadgeRect = { x: base.x, y, width, height: FLOW_BADGE_HEIGHT };
      if (!placed.some((other) => rectsOverlap(candidate, other))) return { x: candidate.x, y: candidate.y };
    }
  }

  // Second pass (dense thin bands): allow multiples of 26 px within the chart height so no two badges collide.
  let best = bezierAt(curve, 0.5);
  let bestClearance = -Infinity;
  for (const dy of allOffsets) {
    if (Math.abs(dy) <= Math.floor(thickness / 2)) continue;
    for (const t of LABEL_T_CANDIDATES) {
      const base = bezierAt(curve, t);
      const y = round1(base.y + dy);
      if (y < chartBounds.minY || y > chartBounds.maxY) continue;
      const candidate: BadgeRect = { x: base.x, y, width, height: FLOW_BADGE_HEIGHT };
      if (!placed.some((other) => rectsOverlap(candidate, other))) return { x: candidate.x, y: candidate.y };
      const clearance = minRectClearance(candidate, placed);
      if (clearance > bestClearance) {
        bestClearance = clearance;
        best = { x: candidate.x, y: candidate.y };
      }
    }
  }
  return best;
}

/** Places every band's count badge greedily, largest band first, so no two badges overlap; keyed by band key. */
export function placeBadges(bands: readonly BadgeBand[], bounds: BadgeBounds): Map<string, FlowPoint> {
  const order = bands
    .map((band, index) => ({ index, count: band.count }))
    .sort((a, b) => b.count - a.count || a.index - b.index);
  const placed: BadgeRect[] = [];
  const points = new Map<string, FlowPoint>();

  for (const { index } of order) {
    const band = bands[index]!;
    const width = pillWidth(band.count);
    const point = pickLabelPoint(band.curve, width, band.thickness, placed, bounds);
    points.set(band.key, point);
    placed.push({ x: point.x, y: point.y, width, height: FLOW_BADGE_HEIGHT });
  }
  return points;
}
