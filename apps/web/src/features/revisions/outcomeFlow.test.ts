import { describe, expect, it } from 'vitest';
import type { Outcome, RetestResult, Transition, TransitionKind } from '@civic/core';
import { buildOutcomeFlow, FLOW_BADGE_GAP, FLOW_BADGE_HEIGHT, MAX_FLOW_DOTS, OUTCOME_ORDER, pillWidth } from './outcomeFlow';

interface PairSpec {
  before: Outcome;
  after: Outcome;
  kind: TransitionKind;
  count: number;
}

/** Builds a RetestResult from exact pair specs, matching core's transition counts. */
function makeRetest(fromVersion: number, toVersion: number, specs: readonly PairSpec[]): RetestResult {
  const transitions: Transition[] = [];
  const counts: RetestResult['counts'] = {
    fixed: 0,
    still_broken: 0,
    side_effect: 0,
    intended_change: 0,
    still_works: 0,
    unchanged_other: 0,
  };
  let seq = 1;
  for (const spec of specs) {
    for (let i = 0; i < spec.count; i += 1) {
      transitions.push({
        citizenId: `C${seq}`,
        before: spec.before,
        after: spec.after,
        kind: spec.kind,
      });
      counts[spec.kind] += 1;
      seq += 1;
    }
  }
  return { fromVersion, toVersion, transitions, newIssueKeys: [], counts };
}

/** Looks up the count of a before -> after band in the computed layout. */
function bandCount(result: RetestResult, before: Outcome, after: Outcome): number {
  const flow = buildOutcomeFlow(result);
  return flow.bands.find((band) => band.before === before && band.after === after)?.count ?? 0;
}

// Local saved retest distributions (transitions and counts only, no citizen names):
// 1. BUDI MADANI (p-68f242e4): 124 test citizens, nobody can claim, main move is Blocked -> Unclear (16).
const BUDI_MADANI = makeRetest(1, 2, [
  { before: 'unknown', after: 'unknown', kind: 'unchanged_other', count: 101 },
  { before: 'blocked', after: 'unknown', kind: 'unchanged_other', count: 16 },
  { before: 'blocked', after: 'blocked', kind: 'still_broken', count: 2 },
  { before: 'excluded', after: 'excluded', kind: 'unchanged_other', count: 5 },
]);

// 2. SKAS (p-5d2c7c15): 124 test citizens, 7 fixed, 4 still blocked, 22 still works.
const SKAS = makeRetest(1, 2, [
  { before: 'route_open', after: 'route_open', kind: 'still_works', count: 22 },
  { before: 'blocked', after: 'route_open', kind: 'fixed', count: 7 },
  { before: 'unknown', after: 'route_open', kind: 'unchanged_other', count: 7 },
  { before: 'excluded', after: 'excluded', kind: 'unchanged_other', count: 79 },
  { before: 'blocked', after: 'excluded', kind: 'unchanged_other', count: 1 },
  { before: 'blocked', after: 'blocked', kind: 'still_broken', count: 4 },
  { before: 'unknown', after: 'excluded', kind: 'unchanged_other', count: 3 },
  { before: 'blocked', after: 'unknown', kind: 'unchanged_other', count: 1 },
]);

// 3. STR & SARA (p-ded7aae2): 124 test citizens, 2 fixed, 5 still blocked, 2 side effects, 20 still works.
const STR_SARA = makeRetest(1, 2, [
  { before: 'excluded', after: 'excluded', kind: 'unchanged_other', count: 81 },
  { before: 'route_open', after: 'route_open', kind: 'still_works', count: 20 },
  { before: 'unknown', after: 'excluded', kind: 'unchanged_other', count: 7 },
  { before: 'route_open', after: 'blocked', kind: 'side_effect', count: 2 },
  { before: 'route_open', after: 'unknown', kind: 'unchanged_other', count: 1 },
  { before: 'blocked', after: 'blocked', kind: 'still_broken', count: 5 },
  { before: 'unknown', after: 'route_open', kind: 'unchanged_other', count: 3 },
  { before: 'unknown', after: 'unknown', kind: 'unchanged_other', count: 3 },
  { before: 'blocked', after: 'route_open', kind: 'fixed', count: 2 },
]);

// 4. BUDI MADANI dense retest (p-8c94a877): 124 test citizens across 13 bands.
const BUDI_MADANI_DENSE = makeRetest(1, 2, [
  { before: 'route_open', after: 'excluded', kind: 'side_effect', count: 16 },
  { before: 'route_open', after: 'route_open', kind: 'still_works', count: 47 },
  { before: 'unknown', after: 'route_open', kind: 'unchanged_other', count: 18 },
  { before: 'excluded', after: 'route_open', kind: 'unchanged_other', count: 2 },
  { before: 'route_open', after: 'unknown', kind: 'unchanged_other', count: 11 },
  { before: 'blocked', after: 'blocked', kind: 'still_broken', count: 8 },
  { before: 'unknown', after: 'unknown', kind: 'unchanged_other', count: 3 },
  { before: 'unknown', after: 'excluded', kind: 'unchanged_other', count: 8 },
  { before: 'blocked', after: 'unknown', kind: 'unchanged_other', count: 2 },
  { before: 'excluded', after: 'unknown', kind: 'unchanged_other', count: 2 },
  { before: 'excluded', after: 'excluded', kind: 'unchanged_other', count: 4 },
  { before: 'blocked', after: 'route_open', kind: 'fixed', count: 2 },
  { before: 'blocked', after: 'excluded', kind: 'unchanged_other', count: 1 },
]);

// 5. Mixed regressions + intended changes (verifies Can claim -> Blocked + Can claim -> Not covered).
const MIXED_REGRESSIONS = makeRetest(2, 3, [
  { before: 'blocked', after: 'route_open', kind: 'fixed', count: 4 },
  { before: 'blocked', after: 'blocked', kind: 'still_broken', count: 3 },
  { before: 'route_open', after: 'route_open', kind: 'still_works', count: 10 },
  { before: 'route_open', after: 'blocked', kind: 'side_effect', count: 2 },
  { before: 'route_open', after: 'excluded', kind: 'intended_change', count: 5 },
  { before: 'route_open', after: 'excluded', kind: 'side_effect', count: 1 },
]);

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
    expect(flow.beforeBoxes.map((b) => b.outcome)).toEqual(['unknown', 'blocked', 'excluded']);
    expect(flow.afterBoxes.map((b) => b.outcome)).toEqual(['unknown', 'blocked', 'excluded']);
    expect(flow.beforeBoxes.some((b) => b.outcome === 'route_open')).toBe(false);
    expect(flow.afterBoxes.some((b) => b.outcome === 'route_open')).toBe(false);

    const bigMove = flow.bands.find((b) => b.before === 'blocked' && b.after === 'unknown');
    expect(bigMove).toBeDefined();
    expect(bigMove?.count).toBe(16);
    expect(bigMove?.after).toBe('unknown');
  });

  it('orders boxes as Can claim, Unclear, Blocked, Not covered and omits zero-count boxes', () => {
    const flow = buildOutcomeFlow(SKAS);
    expect(flow.beforeBoxes.map((b) => b.outcome)).toEqual(OUTCOME_ORDER);
    expect(flow.afterBoxes.map((b) => b.outcome)).toEqual(OUTCOME_ORDER);

    const onlyFixed = makeRetest(1, 2, [{ before: 'blocked', after: 'route_open', kind: 'fixed', count: 3 }]);
    const onlyFixedFlow = buildOutcomeFlow(onlyFixed);
    expect(onlyFixedFlow.beforeBoxes.map((b) => b.outcome)).toEqual(['blocked']);
    expect(onlyFixedFlow.afterBoxes.map((b) => b.outcome)).toEqual(['route_open']);
  });

  it('produces valid geometry and one dot per citizen up to 300', () => {
    const flow = buildOutcomeFlow(STR_SARA);
    expect(flow.sampled).toBe(false);
    expect(flow.dots).toHaveLength(STR_SARA.transitions.length);
    for (const band of flow.bands) {
      expect(band.path).toMatch(/^M /);
      expect(band.thickness).toBeGreaterThanOrEqual(4);
      expect(Number.isFinite(band.label.x)).toBe(true);
      expect(Number.isFinite(band.label.y)).toBe(true);
    }
    for (const dot of flow.dots) {
      // Final delta settles at (0, 0) so static cx/cy is the settled after-box position.
      expect(dot.deltas.at(-1)).toEqual({ x: 0, y: 0 });
      expect(dot.deltas[0]!.x).toBeLessThan(0);
    }
  });

  it.each([
    ['STR & SARA', STR_SARA],
    ['SKAS', SKAS],
    ['BUDI MADANI', BUDI_MADANI],
    ['BUDI MADANI (p-8c94a877)', BUDI_MADANI_DENSE],
  ])('places every band count badge with no overlapping rectangles for %s', (_name, result) => {
    const flow = buildOutcomeFlow(result);
    for (let i = 0; i < flow.bands.length; i += 1) {
      for (let j = i + 1; j < flow.bands.length; j += 1) {
        const a = flow.bands[i]!;
        const b = flow.bands[j]!;
        const minDx = (pillWidth(a.count) + pillWidth(b.count)) / 2 + FLOW_BADGE_GAP;
        const minDy = FLOW_BADGE_HEIGHT + FLOW_BADGE_GAP;
        const overlaps = Math.abs(a.label.x - b.label.x) < minDx && Math.abs(a.label.y - b.label.y) < minDy;
        expect(overlaps, `${a.key} overlaps ${b.key}`).toBe(false);
      }
    }
  });

  it('samples evenly down to 300 dots when a retest has more than 300 transitions', () => {
    const huge = makeRetest(1, 2, [
      { before: 'blocked', after: 'route_open', kind: 'fixed', count: 150 },
      { before: 'route_open', after: 'route_open', kind: 'still_works', count: 250 },
      { before: 'route_open', after: 'blocked', kind: 'side_effect', count: 50 },
    ]);
    const flow = buildOutcomeFlow(huge);
    expect(flow.total).toBe(450);
    expect(flow.sampled).toBe(true);
    expect(flow.dots).toHaveLength(MAX_FLOW_DOTS);
    expect(new Set(flow.dots.map((d) => d.bandKey)).size).toBe(3);
  });

  it('enforces the 300-dot cap across 16 skewed bands (985 in one band and 1 in each other)', () => {
    const specs: PairSpec[] = [];
    for (const before of OUTCOME_ORDER) {
      for (const after of OUTCOME_ORDER) {
        const first = before === 'route_open' && after === 'route_open';
        specs.push({
          before,
          after,
          kind: first ? 'still_works' : 'unchanged_other',
          count: first ? 985 : 1,
        });
      }
    }
    const flow = buildOutcomeFlow(makeRetest(1, 2, specs));
    expect(flow.total).toBe(1000);
    expect(flow.sampled).toBe(true);
    expect(flow.dots).toHaveLength(MAX_FLOW_DOTS);
    expect(new Set(flow.dots.map((d) => d.bandKey)).size).toBe(16);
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
