import { describe, expect, it } from 'vitest';
import type { Issue, RetestResult, Transition } from '@civic/core';
import { settleStateOf } from './settleIssues';

const KEY = '10:step:acknowledge:channel';

/** An open confirmed issue on clause 10 with the given witnesses. */
function issue(witnessIds: string[], type: Issue['type'] = 'confirmed'): Issue {
  return {
    id: 'CZ-001', key: KEY, kind: 'no_route', severity: 'critical', type, title: 'No way to acknowledge', clauseId: '10',
    witnessIds, firstSeenVersion: 1, status: 'open', history: [],
  };
}

/** A retest with these transitions. */
function retest(transitions: Transition[]): RetestResult {
  const counts = { fixed: 0, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 0, unchanged_other: 0 };
  return { fromVersion: 1, toVersion: 2, transitions, newIssueKeys: [], counts };
}

describe('settleStateOf', () => {
  it('finds the witnesses still blocked by the issue after the retest', () => {
    const result = retest([
      { citizenId: 'H2', before: 'blocked', after: 'route_open', kind: 'fixed', issueKeyBefore: KEY },
      { citizenId: 'H3', before: 'blocked', after: 'blocked', kind: 'still_broken', issueKeyBefore: KEY, issueKeyAfter: KEY },
    ]);
    expect(settleStateOf(issue(['H2', 'H3']), result)).toEqual({ witnessIds: ['H2', 'H3'], stillBlocked: ['H3'] });
  });

  it('counts a judgement witness left unknown as still blocked', () => {
    const result = retest([{ citizenId: 'H4', before: 'unknown', after: 'unknown', kind: 'unchanged_other' }]);
    expect(settleStateOf(issue(['H4'], 'judgement'), result).stillBlocked).toEqual(['H4']);
  });

  it('finds nobody still blocked once every witness can claim', () => {
    const result = retest([{ citizenId: 'H2', before: 'blocked', after: 'route_open', kind: 'fixed', issueKeyBefore: KEY }]);
    expect(settleStateOf(issue(['H2']), result).stillBlocked).toEqual([]);
  });
});
