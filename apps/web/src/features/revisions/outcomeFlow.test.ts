import { describe, expect, it } from 'vitest';
import type { Outcome, RetestResult } from '@civic/core';
import { buildOutcomeFlow, FLOW_CHART_WIDTH, OUTCOME_ORDER } from './outcomeFlow';
import { BUDI_MADANI, BUDI_MADANI_DENSE, makeRetest, MIXED_REGRESSIONS, SKAS, STR_SARA } from './outcomeFlowFixtures';
import { isKeptBand } from './outcomeFlowGeometry';

/** Looks up the count of a before -> after band in the computed layout. */
function bandCount(result: RetestResult, before: Outcome, after: Outcome): number {
  const flow = buildOutcomeFlow(result);
  return flow.bands.find((band) => band.before === before && band.after === after)?.count ?? 0;
}

describe('buildOutcomeFlow', () => {
  it.each([
    ['BUDI MADANI', BUDI_MADANI],
    ['BUDI MADANI (dense 13-band)', BUDI_MADANI_DENSE],
    ['SKAS', SKAS],
    ['STR & SARA', STR_SARA],
    ['mixed regressions and intended changes', MIXED_REGRESSIONS],
  ])('matches result.counts and total transitions for %s', (_name, result) => {
    const flow = buildOutcomeFlow(result);

    expect(bandCount(result, 'blocked', 'route_open')).toBe(result.counts.fixed);
    expect(bandCount(result, 'blocked', 'blocked')).toBe(result.counts.still_broken);
    expect(bandCount(result, 'route_open', 'route_open')).toBe(result.counts.still_works);
    expect(
      bandCount(result, 'route_open', 'blocked') + bandCount(result, 'route_open', 'excluded'),
    ).toBe(result.counts.side_effect + result.counts.intended_change);

    const bandSum = flow.bands.reduce((sum, band) => sum + band.count, 0);
    expect(bandSum).toBe(result.transitions.length);

    const leftSum = flow.beforeBoxes.reduce((sum, box) => sum + box.count, 0);
    const rightSum = flow.afterBoxes.reduce((sum, box) => sum + box.count, 0);
    expect(leftSum).toBe(result.transitions.length);
    expect(rightSum).toBe(result.transitions.length);
  });

  it('draws no Can claim box when nobody can claim before or after (BUDI MADANI)', () => {
    const flow = buildOutcomeFlow(BUDI_MADANI);
    expect(flow.beforeBoxes.map((b) => b.outcome)).toEqual(['blocked', 'excluded', 'unknown']);
    expect(flow.afterBoxes.map((b) => b.outcome)).toEqual(['blocked', 'excluded', 'unknown']);
    expect(flow.beforeBoxes.some((b) => b.outcome === 'route_open')).toBe(false);
    expect(flow.afterBoxes.some((b) => b.outcome === 'route_open')).toBe(false);

    const bigMove = flow.bands.find((b) => b.before === 'blocked' && b.after === 'unknown');
    expect(bigMove).toBeDefined();
    expect(bigMove?.count).toBe(16);
    expect(bigMove?.after).toBe('unknown');
  });

  it('orders boxes as the Test step does (Can claim, Blocked, Not covered, Unclear) and omits zero-count boxes', () => {
    expect(OUTCOME_ORDER).toEqual(['route_open', 'blocked', 'excluded', 'unknown']);
    const flow = buildOutcomeFlow(SKAS);
    expect(flow.beforeBoxes.map((b) => b.outcome)).toEqual(OUTCOME_ORDER);
    expect(flow.afterBoxes.map((b) => b.outcome)).toEqual(OUTCOME_ORDER);

    const onlyFixed = makeRetest(1, 2, [{ before: 'blocked', after: 'route_open', kind: 'fixed', count: 3 }]);
    const onlyFixedFlow = buildOutcomeFlow(onlyFixed);
    expect(onlyFixedFlow.beforeBoxes.map((b) => b.outcome)).toEqual(['blocked']);
    expect(onlyFixedFlow.afterBoxes.map((b) => b.outcome)).toEqual(['route_open']);
  });

  it('draws every band as a closed ribbon, with a finite badge point on each moved band and none on a kept band', () => {
    const flow = buildOutcomeFlow(STR_SARA);
    const kept = flow.bands.filter(isKeptBand);
    const moved = flow.bands.filter((band) => !isKeptBand(band));
    expect(kept.length).toBeGreaterThan(0);
    expect(moved.length).toBeGreaterThan(0);
    for (const band of flow.bands) {
      expect(band.path).toMatch(/^M /);
      expect(band.thickness).toBeGreaterThanOrEqual(4);
    }
    for (const band of kept) expect(band.label).toBeNull();
    for (const band of moved) {
      expect(Number.isFinite(band.label?.x)).toBe(true);
      expect(Number.isFinite(band.label?.y)).toBe(true);
    }
  });

  it.each([
    ['STR & SARA', STR_SARA],
    ['BUDI MADANI (p-8c94a877)', BUDI_MADANI_DENSE],
  ])('widens to fill a wider panel without changing counts, box sizes or height for %s', (_name, result) => {
    const narrow = buildOutcomeFlow(result);
    const wide = buildOutcomeFlow(result, 900);
    expect(narrow.width).toBe(FLOW_CHART_WIDTH);
    expect(wide.width).toBe(900);
    expect(wide.height).toBe(narrow.height);
    expect(wide.bands.map((b) => [b.key, b.count])).toEqual(narrow.bands.map((b) => [b.key, b.count]));
    expect(wide.afterBoxes.map((b) => [b.outcome, b.count, b.y, b.height])).toEqual(narrow.afterBoxes.map((b) => [b.outcome, b.count, b.y, b.height]));
    for (const box of wide.afterBoxes) expect(box.x + box.width).toBe(898);
    expect(wide.dots.every((dot) => dot.endX > 700)).toBe(true);
    // Never narrower than the design width.
    expect(buildOutcomeFlow(result, 300).width).toBe(FLOW_CHART_WIDTH);
  });

  it('handles an empty retest without producing NaN geometry', () => {
    const empty = makeRetest(1, 2, []);
    const flow = buildOutcomeFlow(empty);
    expect(flow.total).toBe(0);
    expect(flow.beforeBoxes).toEqual([]);
    expect(flow.afterBoxes).toEqual([]);
    expect(flow.bands).toEqual([]);
    expect(flow.dots).toEqual([]);
    expect(Number.isFinite(flow.height)).toBe(true);
  });
});
