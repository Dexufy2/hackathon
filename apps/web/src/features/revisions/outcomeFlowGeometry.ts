import type { Outcome } from '@civic/core';

// The shapes the "who moved" flow chart is built from, and the curve maths its layout, count badges and dots share:
// points, boxes, bands, the cubic Bézier each band follows, and the rounding that keeps every path compact.

/** The space between a box's top or bottom edge and the bands or dots inside it. */
export const BOX_PAD_Y = 6;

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
  /** The centre of the band's count badge, or null for a kept band, which shows no badge. */
  label: FlowPoint | null;
  curve: FlowCurve;
}

/** True when a band's test citizens kept the same outcome in both versions (before === after). */
export function isKeptBand(band: Pick<FlowBand, 'before' | 'after'>): boolean {
  return band.before === band.after;
}

/** Rounds an SVG coordinate to 1 decimal place for deterministic, compact paths. */
export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Evaluates a cubic Bézier curve at parameter t in [0, 1]. */
export function bezierAt(curve: FlowCurve, t: number): FlowPoint {
  const u = 1 - t;
  const u2 = u * u;
  const t2 = t * t;
  const x = u2 * u * curve.x0 + 3 * u2 * t * curve.cx0 + 3 * u * t2 * curve.cx1 + t2 * t * curve.x1;
  const y = u2 * u * curve.y0 + 3 * u2 * t * curve.cy0 + 3 * u * t2 * curve.cy1 + t2 * t * curve.y1;
  return { x: round1(x), y: round1(y) };
}
