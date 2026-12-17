import { describe, expect, it } from 'vitest';
import { splitReason } from './batchFacts';

// The AI's reason for an amendment, split from the caution that the review card shows under "Check before approving":
// a "Note:" sentence, or a sentence that starts with another clause's name.

describe('splitReason', () => {
  it('keeps a reason with no note whole, trimmed', () => {
    expect(splitReason('  Adds a counter route for both issues.  ', '10')).toEqual({ reason: 'Adds a counter route for both issues.' });
  });

  it('splits at a "Note:" that starts a new sentence', () => {
    const rationale = "Issue CZ-002 is fixed by opening a written state-level appeal route. Note: Clause 5(3) names 'citizens not captured in the upstream federal STR database' as ineligible; the officer should confirm whether Clause 5(3) needs a conforming edit.";
    expect(splitReason(rationale, '2')).toEqual({
      reason: 'Issue CZ-002 is fixed by opening a written state-level appeal route.',
      caution: "Clause 5(3) names 'citizens not captured in the upstream federal STR database' as ineligible; the officer should confirm whether Clause 5(3) needs a conforming edit.",
    });
  });

  it('splits at a lowercase "note:" and capitalises the caution', () => {
    expect(splitReason('Adds an appeal route! note: the officer should check the deadline.', '2')).toEqual({
      reason: 'Adds an appeal route!',
      caution: 'The officer should check the deadline.',
    });
  });

  it('does not split when the note opens the text', () => {
    expect(splitReason('Note: check the deadline.', '2')).toEqual({ reason: 'Note: check the deadline.' });
  });

  it('does not split at a word that ends in "note:"', () => {
    expect(splitReason('Adds a route. Footnote: see the annex.', '2')).toEqual({ reason: 'Adds a route. Footnote: see the annex.' });
  });

  it('does not split when nothing follows the note', () => {
    expect(splitReason('Adds a route. Note:  ', '2')).toEqual({ reason: 'Adds a route. Note:' });
  });

  it('splits at a sentence that starts with another clause, keeping the clause name', () => {
    const rationale = "Adds a counter route, removing the physical counter-access barrier. Clause 5(1) also requires 'account acknowledgement' before the mid-December 2026 deadline; the officer should confirm it.";
    expect(splitReason(rationale, '4')).toEqual({
      reason: 'Adds a counter route, removing the physical counter-access barrier.',
      caution: "Clause 5(1) also requires 'account acknowledgement' before the mid-December 2026 deadline; the officer should confirm it.",
    });
  });

  it('skips a clause named mid-sentence and splits at the next sentence that starts with another clause', () => {
    const rationale = 'Routes appeals to the Welfare Department already named in Clause 12 (CZ-006). Clause 10 still requires the acknowledgement step — see Clause 10 amendment.';
    expect(splitReason(rationale, '9')).toEqual({
      reason: 'Routes appeals to the Welfare Department already named in Clause 12 (CZ-006).',
      caution: 'Clause 10 still requires the acknowledgement step — see Clause 10 amendment.',
    });
  });

  it('does not split at a sentence that starts with the same clause', () => {
    expect(splitReason('Adds a counter route. Clause 4(2) keeps the deadline.', '4')).toEqual({ reason: 'Adds a counter route. Clause 4(2) keeps the deadline.' });
  });

  it('splits at whichever comes first, a note or another clause', () => {
    expect(splitReason('Adds a route. Note: check staffing. Clause 5 still blocks them.', '4')).toEqual({
      reason: 'Adds a route.',
      caution: 'Check staffing. Clause 5 still blocks them.',
    });
    expect(splitReason('Adds a route. Clause 5 still blocks them. Note: check staffing.', '4')).toEqual({
      reason: 'Adds a route.',
      caution: 'Clause 5 still blocks them. Note: check staffing.',
    });
  });
});
