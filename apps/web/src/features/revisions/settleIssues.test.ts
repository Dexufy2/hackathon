import { describe, expect, it } from 'vitest';
import type { Issue, RetestResult, Transition } from '@civic/core';
import { settleStateOf, settleWordsOf } from './settleIssues';

const KEY = '10:step:acknowledge:channel';
const OTHER_KEY = '12:step:collect:channel';
const NAMES: Record<string, string> = { H2: 'Bob', H3: 'Kong Ah Seng', H4: 'Mei', H7: 'Siti' };

/** An open confirmed issue on clause 10 with the given witnesses. */
function issue(witnessIds: string[], change: Partial<Issue> = {}): Issue {
  return {
    id: 'CZ-001', key: KEY, kind: 'no_route', severity: 'critical', type: 'confirmed', title: 'No way to acknowledge', clauseId: '10',
    witnessIds, firstSeenVersion: 1, status: 'open', history: [], ...change,
  };
}

/** A retest of version 2 with these transitions. */
function retest(transitions: Transition[]): RetestResult {
  const counts = { fixed: 0, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 0, unchanged_other: 0 };
  return { fromVersion: 1, toVersion: 2, transitions, newIssueKeys: [], counts };
}

const fixed = (citizenId: string): Transition => ({ citizenId, before: 'blocked', after: 'route_open', kind: 'fixed', issueKeyBefore: KEY });
const sameKey = (citizenId: string): Transition => ({
  citizenId, before: 'blocked', after: 'blocked', kind: 'still_broken', issueKeyBefore: KEY, issueKeyAfter: KEY,
});

/** The row's words for this issue and retest. */
function wordsOf(subject: Issue, result: RetestResult, clauseUnclear = false) {
  const state = settleStateOf(subject, result, clauseUnclear);
  return { state, ...settleWordsOf(subject, state, result.toVersion, (id) => NAMES[id] ?? id) };
}

describe('settleStateOf and settleWordsOf', () => {
  it('says every test citizen can claim only when every one of them can', () => {
    const { state, line, heldReason, evidence } = wordsOf(issue(['H2']), retest([fixed('H2')]));
    expect(state.verdict).toBe('can_claim');
    expect(line).toBe('The test citizen can claim now.');
    expect(heldReason).toBeUndefined();
    expect(evidence).toContain('shows the test citizen can now claim: Bob.');
  });

  it('holds Mark fixed while a test citizen keeps the issue key', () => {
    const { state, line, heldReason } = wordsOf(issue(['H2', 'H3']), retest([fixed('H2'), sameKey('H3')]));
    expect(state.verdict).toBe('blocked');
    expect(state.blocked).toEqual(['H3']);
    expect(line).toBe('Kong Ah Seng is blocked by this issue.');
    expect(heldReason).toBe('Fix the clause for everyone blocked by this issue first.');
  });

  it('counts someone outside the issue who now has its key, as the API does', () => {
    const siti: Transition = { citizenId: 'H7', before: 'route_open', after: 'blocked', kind: 'side_effect', issueKeyAfter: KEY };
    const { state, line } = wordsOf(issue(['H2']), retest([fixed('H2'), siti]));
    expect(state.verdict).toBe('blocked');
    expect(line).toBe('Siti is blocked by this issue.');
  });

  it('does not say "can claim now" when a test citizen is blocked at another step', () => {
    const later: Transition = { citizenId: 'H3', before: 'blocked', after: 'blocked', kind: 'still_broken', issueKeyBefore: KEY, issueKeyAfter: OTHER_KEY };
    const { state, line, heldReason, evidence } = wordsOf(issue(['H2', 'H3']), retest([fixed('H2'), later]));
    expect(state.verdict).toBe('cleared');
    expect(line).toBe('No test citizen is blocked by this issue now. Kong Ah Seng is blocked at another step.');
    expect(heldReason).toBeUndefined();
    expect(evidence).toContain('shows no test citizen is blocked by this issue. Kong Ah Seng is blocked at another step.');
    expect(evidence).not.toContain('can now claim');
  });

  it('says who is no longer covered, and whose outcome is unknown', () => {
    const excluded: Transition = { citizenId: 'H3', before: 'blocked', after: 'excluded', kind: 'unchanged_other', issueKeyBefore: KEY };
    const unknown: Transition = { citizenId: 'H4', before: 'blocked', after: 'unknown', kind: 'unchanged_other', issueKeyBefore: KEY };
    const { state, line } = wordsOf(issue(['H3', 'H4']), retest([excluded, unknown]));
    expect(state.verdict).toBe('cleared');
    expect(line).toBe('No test citizen is blocked by this issue now. Kong Ah Seng is not covered by this policy now. The outcome is unknown for Mei.');
  });

  it('treats a test citizen missing from the retest as not retested yet', () => {
    const { state, line, heldReason } = wordsOf(issue(['H2', 'H3']), retest([fixed('H2')]));
    expect(state.verdict).toBe('not_retested');
    expect(line).toBe("Kong Ah Seng hasn't been retested yet.");
    expect(heldReason).toBe("Some test citizens in this issue haven't been retested yet.");
  });

  it('holds a judgement issue while one of its test citizens is still unknown', () => {
    const unknown: Transition = { citizenId: 'H4', before: 'unknown', after: 'unknown', kind: 'unchanged_other' };
    const { state, line, heldReason } = wordsOf(issue(['H4'], { type: 'judgement' }), retest([unknown]));
    expect(state.verdict).toBe('blocked');
    expect(line).toBe('The outcome is still unknown for Mei.');
    expect(heldReason).toBe('Reword the clause so their outcome is known first.');
  });

  it('settles a wording issue by how the version reads its clause, never by "0 test citizens"', () => {
    const wording = issue([], { kind: 'wording', key: '10:wording' });
    const clear = wordsOf(wording, retest([]), false);
    expect(clear.line).toBe('Version 2 reads clause 10 clearly.');
    expect(clear.heldReason).toBeUndefined();
    expect(clear.evidence).toBe("Version 2 reads clause 10 clearly. We'll record the decision and the time in the report.");
    expect(wordsOf(wording, retest([]), true)).toMatchObject({
      line: 'Version 2 still reads clause 10 as unclear.',
      heldReason: 'Reword the clause until it reads clearly first.',
    });
  });

  it('says only that nobody is blocked when the issue has no test citizens left', () => {
    const { state, line } = wordsOf(issue([]), retest([fixed('H2')]));
    expect(state.verdict).toBe('cleared');
    expect(line).toBe('No test citizen is blocked by this issue now.');
  });
});
