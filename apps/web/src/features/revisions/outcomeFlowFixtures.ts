import type { Outcome, RetestResult, Transition, TransitionKind } from '@civic/core';

// Retest fixtures for the "who moved" flow chart tests: the saved distributions of the local sample projects
// (transitions and counts only, no citizen names) and a builder for any other shape.

export interface PairSpec {
  before: Outcome;
  after: Outcome;
  kind: TransitionKind;
  count: number;
}

/** Builds a RetestResult from exact pair specs, matching core's transition counts. */
export function makeRetest(fromVersion: number, toVersion: number, specs: readonly PairSpec[]): RetestResult {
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

// Local saved retest distributions (transitions and counts only, no citizen names):
// 1. BUDI MADANI (p-68f242e4): 124 test citizens, nobody can claim, main move is Blocked -> Unclear (16).
export const BUDI_MADANI = makeRetest(1, 2, [
  { before: 'unknown', after: 'unknown', kind: 'unchanged_other', count: 101 },
  { before: 'blocked', after: 'unknown', kind: 'unchanged_other', count: 16 },
  { before: 'blocked', after: 'blocked', kind: 'still_broken', count: 2 },
  { before: 'excluded', after: 'excluded', kind: 'unchanged_other', count: 5 },
]);

// 2. SKAS (p-5d2c7c15): 124 test citizens, 7 fixed, 4 still blocked, 22 still works.
export const SKAS = makeRetest(1, 2, [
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
export const STR_SARA = makeRetest(1, 2, [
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
export const BUDI_MADANI_DENSE = makeRetest(1, 2, [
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
export const MIXED_REGRESSIONS = makeRetest(2, 3, [
  { before: 'blocked', after: 'route_open', kind: 'fixed', count: 4 },
  { before: 'blocked', after: 'blocked', kind: 'still_broken', count: 3 },
  { before: 'route_open', after: 'route_open', kind: 'still_works', count: 10 },
  { before: 'route_open', after: 'blocked', kind: 'side_effect', count: 2 },
  { before: 'route_open', after: 'excluded', kind: 'intended_change', count: 5 },
  { before: 'route_open', after: 'excluded', kind: 'side_effect', count: 1 },
]);
