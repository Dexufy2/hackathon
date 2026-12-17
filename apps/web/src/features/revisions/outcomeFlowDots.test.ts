import { describe, expect, it } from 'vitest';
import { buildOutcomeFlow, OUTCOME_ORDER } from './outcomeFlow';
import { MAX_FLOW_DOTS } from './outcomeFlowDots';
import { makeRetest, STR_SARA, type PairSpec } from './outcomeFlowFixtures';

describe('flow chart dots', () => {
  it('draws one dot per citizen up to 300, each settling at its static position', () => {
    const flow = buildOutcomeFlow(STR_SARA);
    expect(flow.sampled).toBe(false);
    expect(flow.dots).toHaveLength(STR_SARA.transitions.length);
    for (const dot of flow.dots) {
      // Final delta settles at (0, 0) so static cx/cy is the settled after-box position.
      expect(dot.deltas.at(-1)).toEqual({ x: 0, y: 0 });
      expect(dot.deltas[0]!.x).toBeLessThan(0);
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
});
