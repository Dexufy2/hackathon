import type { Outcome, RetestResult, Transition } from '@civic/core';
import { FLOW_BADGE_HEIGHT, placeBadges } from './outcomeFlowBadges';
import { buildDots, type FlowDot } from './outcomeFlowDots';
import { BOX_PAD_Y, isKeptBand, round1, type FlowBand, type FlowBox, type FlowCurve } from './outcomeFlowGeometry';

// The layout of the "who moved" flow chart on Results (step 6): counts every before -> after outcome pair, stacks the
// two columns of outcome boxes and draws a Sankey band between them for each pair, then hands the moved bands to
// outcomeFlowBadges for their count badges and every band to outcomeFlowDots for the moving dots. Pure, so the chart
// only renders.

/** Outcome display order in both columns, the same order as every Test step screen (testRunCopy's OUTCOME_ORDER):
 * Can claim, Blocked, Not covered by this policy, Unclear. */
export const OUTCOME_ORDER: readonly Outcome[] = ['route_open', 'blocked', 'excluded', 'unknown'];

/** The narrowest coordinate width: two 196-unit boxes with room for the bands between them. */
export const FLOW_CHART_WIDTH = 640;
const HEADER_HEIGHT = 28;
const BOTTOM_PAD = 12;
const BOX_X_LEFT = 2;
const BOX_WIDTH = 196;
const DOCK_WIDTH = 22;
const DOCK_INSET = 4;
const MIN_BOX_HEIGHT = 48;
const BOX_GAP = 12;
const BAND_SCALE = 152;
const MIN_BAND_THICKNESS = 4;

export interface OutcomeFlowLayout {
  width: number;
  height: number;
  fromVersion: number;
  toVersion: number;
  total: number;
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

interface ColumnSpec {
  side: 'before' | 'after';
  /** The left edge of the column's boxes. */
  x: number;
  totals: Record<Outcome, number>;
}

/** Lays out one column of non-zero outcome boxes with heights large enough for labels and attached bands. */
function buildColumn({ side, x, totals }: ColumnSpec, pairs: readonly RawPair[]): { boxes: FlowBox[]; columnHeight: number } {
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

/** A band before its count badge is placed. */
type BandShape = Omit<FlowBand, 'label'>;

/** The two columns of boxes the bands run between. */
interface Columns {
  beforeBoxes: readonly FlowBox[];
  afterBoxes: readonly FlowBox[];
  /** The left edge of the after column, where every band ends. */
  afterX: number;
}

/** Builds each pair's closed ribbon SVG path, centreline and curve from the before column to the after column. */
function bandShapes(pairs: readonly RawPair[], { beforeBoxes, afterBoxes, afterX }: Columns): BandShape[] {
  const leftY = bandAnchors(beforeBoxes, pairs, 'before');
  const rightY = bandAnchors(afterBoxes, pairs, 'after');
  const x0 = BOX_X_LEFT + BOX_WIDTH;
  const x1 = afterX;
  const span = x1 - x0;
  const cx0 = round1(x0 + span * 0.45);
  const cx1 = round1(x1 - span * 0.45);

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
    return {
      key: pair.key,
      before: pair.before,
      after: pair.after,
      count: pair.citizenIds.length,
      citizenIds: [...pair.citizenIds],
      thickness: pair.thickness,
      path,
      centerPath,
      curve,
    };
  });
}

/** Builds every band with its ribbon path; only moved bands get a placed count badge, so kept bands leave them room. */
function buildBands(pairs: readonly RawPair[], columns: Columns, chartHeight: number): FlowBand[] {
  const shapes = bandShapes(pairs, columns);
  const moved = shapes.filter((shape) => !isKeptBand(shape));
  const badges = placeBadges(moved, { minY: HEADER_HEIGHT + FLOW_BADGE_HEIGHT / 2, maxY: chartHeight - BOTTOM_PAD - FLOW_BADGE_HEIGHT / 2 });
  return shapes.map((shape) => ({ ...shape, label: badges.get(shape.key) ?? null }));
}

/**
 * Computes the complete before-to-after outcome flow layout and dot paths for one retest. A wider width (in SVG units,
 * at least FLOW_CHART_WIDTH) moves the after column right and lengthens the bands; boxes, text and height stay the same.
 */
export function buildOutcomeFlow(result: RetestResult, width = FLOW_CHART_WIDTH): OutcomeFlowLayout {
  const chartWidth = Math.max(FLOW_CHART_WIDTH, Math.round(width));
  const afterX = chartWidth - BOX_WIDTH - 2;
  const total = result.transitions.length;
  const { pairs, beforeTotals, afterTotals } = groupPairs(result.transitions);
  const left = buildColumn({ side: 'before', x: BOX_X_LEFT, totals: beforeTotals }, pairs);
  const right = buildColumn({ side: 'after', x: afterX, totals: afterTotals }, pairs);
  const maxColHeight = Math.max(left.columnHeight, right.columnHeight);
  const beforeBoxes = offsetColumn(left.boxes, HEADER_HEIGHT + (maxColHeight - left.columnHeight) / 2);
  const afterBoxes = offsetColumn(right.boxes, HEADER_HEIGHT + (maxColHeight - right.columnHeight) / 2);
  const height = total === 0 ? HEADER_HEIGHT + MIN_BOX_HEIGHT + BOTTOM_PAD : round1(HEADER_HEIGHT + maxColHeight + BOTTOM_PAD);
  const bands = buildBands(pairs, { beforeBoxes, afterBoxes, afterX }, height);
  const { dots, sampled } = buildDots(bands, beforeBoxes, afterBoxes, total);

  return {
    width: chartWidth,
    height,
    fromVersion: result.fromVersion,
    toVersion: result.toVersion,
    total,
    beforeBoxes,
    afterBoxes,
    bands,
    dots,
    sampled,
  };
}
