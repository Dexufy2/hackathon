import { describe, expect, it } from 'vitest';
import type { RetestResult, Transition, TransitionKind } from '@civic/core';
import { changedAway, rowKindOf, tableRows } from './transitionRows';

/** Builds one transition; the kind decides nothing else here. */
function move(citizenId: string, before: Transition['before'], after: Transition['after'], kind: TransitionKind): Transition {
  return { citizenId, before, after, kind };
}

/** Wraps transitions in a retest between two versions. */
function retest(fromVersion: number, transitions: Transition[]): RetestResult {
  const counts = { fixed: 0, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 0, unchanged_other: 0 };
  for (const t of transitions) counts[t.kind] += 1;
  return { fromVersion, toVersion: fromVersion + 1, transitions, newIssueKeys: [], counts };
}

describe('rowKindOf', () => {
  it('calls a citizen still fixed when an earlier retest fixed them and they can still claim', () => {
    const first = retest(1, [move('H2', 'blocked', 'route_open', 'fixed')]);
    const second = move('H2', 'route_open', 'route_open', 'still_works');
    expect(rowKindOf(second, [first])).toBe('still_fixed');
  });

  it('follows the chain back through retests where they could still claim', () => {
    const first = retest(1, [move('H2', 'blocked', 'route_open', 'fixed')]);
    const second = retest(2, [move('H2', 'route_open', 'route_open', 'still_works')]);
    expect(rowKindOf(move('H2', 'route_open', 'route_open', 'still_works'), [first, second])).toBe('still_fixed');
  });

  it('says can still claim when the citizen could always claim, or the chain broke', () => {
    const always = retest(1, [move('H1', 'route_open', 'route_open', 'still_works')]);
    expect(rowKindOf(move('H1', 'route_open', 'route_open', 'still_works'), [always])).toBe('still_works');
    const broke = retest(1, [move('H3', 'unknown', 'route_open', 'unchanged_other')]);
    expect(rowKindOf(move('H3', 'route_open', 'route_open', 'still_works'), [broke])).toBe('still_works');
  });

  it('splits the catch-all kind into no change and other change', () => {
    expect(rowKindOf(move('H5', 'excluded', 'excluded', 'unchanged_other'), [])).toBe('no_change');
    expect(rowKindOf(move('H4', 'blocked', 'unknown', 'unchanged_other'), [])).toBe('other_change');
  });
});

describe('tableRows', () => {
  it('lists side effects first, then intended changes, fixed and still blocked, and counts the rest as unchanged', () => {
    const result = retest(2, [
      move('A', 'blocked', 'route_open', 'fixed'),
      move('B', 'excluded', 'excluded', 'unchanged_other'),
      move('C', 'blocked', 'blocked', 'still_broken'),
      move('D', 'route_open', 'blocked', 'side_effect'),
      move('E', 'route_open', 'route_open', 'still_works'),
      move('F', 'route_open', 'excluded', 'intended_change'),
      move('G', 'unknown', 'blocked', 'unchanged_other'),
    ]);
    const rows = tableRows(result, []);
    expect(rows.listed.map((row) => row.transition.citizenId)).toEqual(['D', 'F', 'A', 'C', 'G']);
    expect(rows.sameOutcome).toBe(2);
  });

  it('keeps a still fixed citizen in the table', () => {
    const first = retest(1, [move('H2', 'blocked', 'route_open', 'fixed')]);
    const rows = tableRows(retest(2, [move('H2', 'route_open', 'route_open', 'still_works')]), [first]);
    expect(rows.listed.map((row) => row.kind)).toEqual(['still_fixed']);
    expect(rows.sameOutcome).toBe(0);
  });
});

describe('changedAway', () => {
  it('lists the citizens who could claim before and cannot now, side effects first', () => {
    const result = retest(2, [
      move('F', 'route_open', 'excluded', 'intended_change'),
      move('A', 'blocked', 'route_open', 'fixed'),
      move('D', 'route_open', 'blocked', 'side_effect'),
    ]);
    expect(changedAway(result).map((t) => t.citizenId)).toEqual(['D', 'F']);
  });
});
