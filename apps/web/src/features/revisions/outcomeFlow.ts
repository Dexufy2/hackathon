import type { Outcome, RetestResult, Transition } from '@civic/core';

// Pure geometry and counting helper for the "who moved" flow chart on Results (step 6).
// Counts every before -> after outcome pair, computes responsive SVG box and Sankey band paths, places non-overlapping
// band count pills, and precomputes evenly sampled dot trajectories (capped at 300) so rendering and GSAP stay light.

/** Outcome display order in both columns: Can claim, Unclear, Blocked, Not covered by this policy. */
export const OUTCOME_ORDER: readonly Outcome[] = ['route_open', 'unknown', 'blocked', 'excluded'];

/** Maximum number of moving dots drawn so large retests stay smooth at 60 fps. */
export const MAX_FLOW_DOTS = 300;

export const FLOW_CHART_WIDTH = 640;
const HEADER_HEIGHT = 28;
const BOTTOM_PAD = 12;
const BOX_X_LEFT = 2;
const BOX_WIDTH = 196;
const BOX_X_RIGHT = FLOW_CHART_WIDTH - BOX_WIDTH - 2;
const DOCK_WIDTH = 22;
const DOCK_INSET = 4;
const MIN_BOX_HEIGHT = 48;
const BOX_GAP = 12;
const BOX_PAD_Y = 6;
const BAND_SCALE = 152;
const MIN_BAND_THICKNESS = 4;
const LABEL_T_CANDIDATES = [0.5, 0.36, 0.64, 0.25, 0.75, 0.16, 0.84] as const;

export interface FlowPoint {
  x: number;
  y: number;
}

export interface FlowBox {
  side: 'before' | 'after';
  outcome: Outcome;
  count: number;
  x: number;
  y: number;
  width: number;
  height: number;
  dockX: number;
  dockWidth: number;
}

export interface FlowCurve {
  x0: number;
  y0: number;
  cx0: number;
  cy0: number;
  cx1: number;
  cy1: number;
  x1: number;
  y1: number;
}

export interface FlowBand {
  key: string;
  before: Outcome;
  after: Outcome;
  count: number;
  citizenIds: string[];
  thickness: number;
  path: string;
  centerPath: string;
  label: FlowPoint;
  curve: FlowCurve;
}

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

export interface OutcomeFlowLayout {
  width: number;
  height: number;
  fromVersion: number;
  toVersion: number;
  total: number;
  beforeTotals: Record<Outcome, number>;
  afterTotals: Record<Outcome, number>;
  beforeBoxes: FlowBox[];
  afterBoxes: FlowBox[];
  bands: FlowBand[];
  dots: FlowDot[];
  sampled: boolean;
}

interface RawPair {
  key: string;
  before: Outcome;
  after: Outcome;
  citizenIds: string[];
  thickness: number;
}

/** Rounds an SVG coordinate to 1 decimal place for deterministic, compact paths. */
function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Evaluates a cubic Bézier curve at parameter t in [0, 1]. */
function bezierAt(curve: FlowCurve, t: number): FlowPoint {
  const u = 1 - t;
  const u2 = u * u;
  const t2 = t * t;
  const x = u2 * u * curve.x0 + 3 * u2 * t * curve.cx0 + 3 * u * t2 * curve.cx1 + t2 * t * curve.x1;
  const y = u2 * u * curve.y0 + 3 * u2 * t * curve.cy0 + 3 * u * t2 * curve.cy1 + t2 * t * curve.y1;
  return { x: round1(x), y: round1(y) };
}

/** Returns zeroed totals keyed by every outcome. */
function emptyTotals(): Record<Outcome, number> {
  return { route_open: 0, unknown: 0, blocked: 0, excluded: 0 };
}

/** Groups transitions into ordered before -> after pairs with band thicknesses. */
function groupPairs(transitions: readonly Transition[]): {
  pairs: RawPair[];
  beforeTotals: Record<Outcome, number>;
  afterTotals: Record<Outcome, number>;
} {
  const beforeTotals = emptyTotals();
  const afterTotals = emptyTotals();
  const buckets = new Map<string, string[]>();

  for (const t of transitions) {
    beforeTotals[t.before] += 1;
    afterTotals[t.after] += 1;
    const key = `${t.before}->${t.after}`;
    const list = buckets.get(key);
    if (list) list.push(t.citizenId);
    else buckets.set(key, [t.citizenId]);
  }

  const total = transitions.length;
  const pairs: RawPair[] = [];
  for (const before of OUTCOME_ORDER) {
    for (const after of OUTCOME_ORDER) {
      const key = `${before}->${after}`;
      const citizenIds = buckets.get(key);
      if (!citizenIds || citizenIds.length === 0) continue;
      const thickness = round1(Math.max(MIN_BAND_THICKNESS, (citizenIds.length / total) * BAND_SCALE));
      pairs.push({ key, before, after, citizenIds, thickness });
    }
  }
  return { pairs, beforeTotals, afterTotals };
}

/** Lays out one column of non-zero outcome boxes with heights large enough for labels and attached bands. */
function buildColumn(
  side: 'before' | 'after',
  totals: Record<Outcome, number>,
  pairs: readonly RawPair[],
): { boxes: FlowBox[]; columnHeight: number } {
  const x = side === 'before' ? BOX_X_LEFT : BOX_X_RIGHT;
  const dockX = side === 'before' ? x + BOX_WIDTH - DOCK_WIDTH - DOCK_INSET : x + DOCK_INSET;
  const boxes: FlowBox[] = [];
  let cursorY = 0;

  for (const outcome of OUTCOME_ORDER) {
    const count = totals[outcome];
    if (count === 0) continue;
    const bandSum = pairs
      .filter((pair) => (side === 'before' ? pair.before : pair.after) === outcome)
      .reduce((sum, pair) => sum + pair.thickness, 0);
    const height = round1(Math.max(MIN_BOX_HEIGHT, bandSum + BOX_PAD_Y * 2));
    boxes.push({ side, outcome, count, x, y: round1(cursorY), width: BOX_WIDTH, height, dockX, dockWidth: DOCK_WIDTH });
    cursorY += height + BOX_GAP;
  }
  return { boxes, columnHeight: boxes.length > 0 ? round1(cursorY - BOX_GAP) : 0 };
}

/** Shifts a column vertically so both columns sit centered beneath the version header. */
function offsetColumn(boxes: FlowBox[], offsetY: number): FlowBox[] {
  return boxes.map((box) => ({ ...box, y: round1(box.y + offsetY) }));
}

/** Computes stacked anchor y-offsets for each band along a box's inner edge. */
function bandAnchors(boxes: readonly FlowBox[], pairs: readonly RawPair[], side: 'before' | 'after'): Map<string, number> {
  const anchors = new Map<string, number>();
  for (const box of boxes) {
    const attached = pairs.filter((pair) => (side === 'before' ? pair.before : pair.after) === box.outcome);
    const totalThickness = attached.reduce((sum, pair) => sum + pair.thickness, 0);
    let y = box.y + (box.height - totalThickness) / 2;
    for (const pair of attached) {
      anchors.set(pair.key, round1(y + pair.thickness / 2));
      y += pair.thickness;
    }
  }
  return anchors;
}

/** Picks a non-overlapping point along the band's centerline for its count badge. */
function pickLabelPoint(curve: FlowCurve, placed: readonly FlowPoint[]): FlowPoint {
  const preferred = curve.y0 === curve.y1 ? LABEL_T_CANDIDATES : [0.38, 0.62, 0.5, 0.26, 0.74, 0.16, 0.84];
  let best = bezierAt(curve, preferred[0]!);
  let bestClearance = -1;

  for (const t of preferred) {
    const candidate = bezierAt(curve, t);
    const clearance = placed.length === 0
      ? Number.POSITIVE_INFINITY
      : Math.min(...placed.map((other) => Math.hypot((candidate.x - other.x) * 0.75, candidate.y - other.y)));
    if (clearance >= 22) return candidate;
    if (clearance > bestClearance) {
      bestClearance = clearance;
      best = candidate;
    }
  }
  return best;
}

/** Builds closed ribbon SVG paths and badge anchors for every non-empty before -> after pair. */
function buildBands(
  pairs: readonly RawPair[],
  beforeBoxes: readonly FlowBox[],
  afterBoxes: readonly FlowBox[],
): FlowBand[] {
  const leftY = bandAnchors(beforeBoxes, pairs, 'before');
  const rightY = bandAnchors(afterBoxes, pairs, 'after');
  const x0 = BOX_X_LEFT + BOX_WIDTH;
  const x1 = BOX_X_RIGHT;
  const span = x1 - x0;
  const cx0 = round1(x0 + span * 0.45);
  const cx1 = round1(x1 - span * 0.45);
  const placedLabels: FlowPoint[] = [];

  return pairs.map((pair) => {
    const y0 = leftY.get(pair.key) ?? 0;
    const y1 = rightY.get(pair.key) ?? 0;
    const half = pair.thickness / 2;
    const top0 = round1(y0 - half);
    const bot0 = round1(y0 + half);
    const top1 = round1(y1 - half);
    const bot1 = round1(y1 + half);
    const curve: FlowCurve = { x0, y0, cx0, cy0: y0, cx1, cy1: y1, x1, y1 };
    const path = [
      `M ${x0} ${top0}`,
      `C ${cx0} ${top0}, ${cx1} ${top1}, ${x1} ${top1}`,
      `L ${x1} ${bot1}`,
      `C ${cx1} ${bot1}, ${cx0} ${bot0}, ${x0} ${bot0}`,
      'Z',
    ].join(' ');
    const centerPath = `M ${x0} ${y0} C ${cx0} ${y0}, ${cx1} ${y1}, ${x1} ${y1}`;
    const label = pickLabelPoint(curve, placedLabels);
    placedLabels.push(label);
    return {
      key: pair.key,
      before: pair.before,
      after: pair.after,
      count: pair.citizenIds.length,
      citizenIds: [...pair.citizenIds],
      thickness: pair.thickness,
      path,
      centerPath,
      label,
      curve,
    };
  });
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
  // Trim excess if minimum-1 floors exceeded maxDots (only possible when bands > maxDots).
  const byRemainderDesc = [...base].sort((a, b) => b.remainder - a.remainder);
  for (const item of byRemainderDesc) {
    if (assigned >= maxDots) break;
    item.floor += 1;
    assigned += 1;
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
function buildDots(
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

/** Computes the complete before-to-after outcome flow layout and dot paths for one retest. */
export function buildOutcomeFlow(result: RetestResult): OutcomeFlowLayout {
  const total = result.transitions.length;
  const { pairs, beforeTotals, afterTotals } = groupPairs(result.transitions);
  const left = buildColumn('before', beforeTotals, pairs);
  const right = buildColumn('after', afterTotals, pairs);
  const maxColHeight = Math.max(left.columnHeight, right.columnHeight);
  const beforeBoxes = offsetColumn(left.boxes, HEADER_HEIGHT + (maxColHeight - left.columnHeight) / 2);
  const afterBoxes = offsetColumn(right.boxes, HEADER_HEIGHT + (maxColHeight - right.columnHeight) / 2);
  const bands = buildBands(pairs, beforeBoxes, afterBoxes);
  const { dots, sampled } = buildDots(bands, beforeBoxes, afterBoxes, total);
  const height = total === 0 ? HEADER_HEIGHT + MIN_BOX_HEIGHT + BOTTOM_PAD : round1(HEADER_HEIGHT + maxColHeight + BOTTOM_PAD);

  return {
    width: FLOW_CHART_WIDTH,
    height,
    fromVersion: result.fromVersion,
    toVersion: result.toVersion,
    total,
    beforeTotals,
    afterTotals,
    beforeBoxes,
    afterBoxes,
    bands,
    dots,
    sampled,
  };
}
