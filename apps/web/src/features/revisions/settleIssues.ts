import type { Issue, Outcome, RetestResult } from '@civic/core';
import { retestWords } from '@constants/copy';

// Whether a retest settled an issue, read the way the API's mark-fixed check reads it, and what the row can truthfully
// say about it. The API refuses while a test citizen of the issue was never retested, while anyone at all is still
// blocked with the issue's key (a "Needs your judgement" issue: while one of its test citizens is still unknown), and,
// for a wording issue, while the clause still reads as unclear. "Can claim now" is said only when every test citizen
// of the issue can claim; someone no longer blocked by the issue may still be blocked at another step, or no longer
// covered, and the row says so. The API keeps the final say; this decides whether "Mark fixed" is offered.

/** Where an issue stands after a retest. */
export type SettleVerdict =
  /** A test citizen of the issue wasn't replayed in this retest. */
  | 'not_retested'
  /** Someone still has the issue's key, or a judgement issue's test citizen is still unknown. */
  | 'blocked'
  /** A wording issue whose clause still reads as unclear. */
  | 'unclear'
  /** A wording issue whose clause now reads clearly. */
  | 'reads_clearly'
  /** Nobody is blocked by the issue, but not every one of its test citizens can claim. */
  | 'cleared'
  /** Every test citizen of the issue can claim now. */
  | 'can_claim';

export interface SettleState {
  verdict: SettleVerdict;
  witnessIds: string[];
  /** Blocked by the issue (anyone with its key), or still unknown for a judgement issue. */
  blocked: string[];
  notRetested: string[];
  /** The issue's test citizens no longer held by it who still can't claim: blocked at another step, not covered, unknown. */
  elsewhere: string[];
  notCovered: string[];
  unknown: string[];
}

/** What the row says: its line, why Mark fixed is held back (if it is), and the evidence the confirm names. */
export interface SettleWords { line: string; heldReason?: string; evidence: string }

/** Works out where an issue stands after the retest; clauseUnclear says the retested version reads its clause as unclear. */
export function settleStateOf(issue: Issue, result: RetestResult, clauseUnclear = false): SettleState {
  const after = new Map(result.transitions.map((transition) => [transition.citizenId, transition.after]));
  const witnessIds = issue.witnessIds;
  const notRetested = witnessIds.filter((id) => !after.has(id));
  const blocked =
    issue.type === 'judgement'
      ? witnessIds.filter((id) => after.get(id) === 'unknown')
      : result.transitions.filter((transition) => transition.issueKeyAfter === issue.key).map((transition) => transition.citizenId);
  const settled = witnessIds.filter((id) => after.has(id) && !blocked.includes(id));
  const endedAs = (outcome: Outcome) => settled.filter((id) => after.get(id) === outcome);
  const state = { witnessIds, blocked, notRetested, elsewhere: endedAs('blocked'), notCovered: endedAs('excluded'), unknown: endedAs('unknown') };
  return { ...state, verdict: verdictOf(issue, state, clauseUnclear) };
}

/** Picks the verdict in the order the API checks: a judgement by its test citizens, wording by the reading, else by key. */
function verdictOf(issue: Issue, state: Omit<SettleState, 'verdict'>, clauseUnclear: boolean): SettleVerdict {
  if (issue.type !== 'judgement' && issue.kind === 'wording') return clauseUnclear ? 'unclear' : 'reads_clearly';
  if (state.notRetested.length > 0) return 'not_retested';
  if (state.blocked.length > 0) return 'blocked';
  const cantClaim = state.elsewhere.length + state.notCovered.length + state.unknown.length;
  return state.witnessIds.length > 0 && cantClaim === 0 ? 'can_claim' : 'cleared';
}

/** Words the row's line, the reason Mark fixed is held back, and the confirm's evidence, naming people by nameOf. */
export function settleWordsOf(issue: Issue, state: SettleState, version: number, nameOf: (id: string) => string): SettleWords {
  const names = (ids: string[]) => ids.map(nameOf);
  switch (state.verdict) {
    case 'reads_clearly':
      return { line: retestWords.readsClearly(version, issue.clauseId), evidence: retestWords.markBodyWording(version, issue.clauseId) };
    case 'unclear': {
      const line = retestWords.stillUnclear(version, issue.clauseId);
      return { line, heldReason: retestWords.stillUnclearReason, evidence: line };
    }
    case 'not_retested': {
      const line = retestWords.notRetested(names(state.notRetested));
      return { line, heldReason: retestWords.notRetestedReason, evidence: line };
    }
    case 'blocked':
      return blockedWords(issue, names(state.blocked));
    case 'can_claim':
      return { line: retestWords.canClaimNow(state.witnessIds.length), evidence: retestWords.markBody(version, names(state.witnessIds)) };
    case 'cleared': {
      const rest = cantClaimYet(state, names);
      return { line: rest ? `${retestWords.nobodyBlocked} ${rest}` : retestWords.nobodyBlocked, evidence: retestWords.markBodyCleared(version, rest) };
    }
  }
}

/** Words an issue that still holds someone: blocked with its key, or still unknown for a judgement issue. */
function blockedWords(issue: Issue, names: string[]): SettleWords {
  const judgement = issue.type === 'judgement';
  const line = judgement ? retestWords.stillUnknown(names) : retestWords.blockedByIssue(names);
  return { line, heldReason: judgement ? retestWords.stillUnknownReason : retestWords.stillBlockedReason, evidence: line };
}

/** Says why the issue's test citizens no longer held by it still can't claim, or '' when there is no one. */
function cantClaimYet(state: SettleState, names: (ids: string[]) => string[]): string {
  const parts = [
    state.elsewhere.length > 0 ? retestWords.blockedElsewhere(names(state.elsewhere)) : '',
    state.notCovered.length > 0 ? retestWords.notCovered(names(state.notCovered)) : '',
    state.unknown.length > 0 ? retestWords.outcomeUnknown(names(state.unknown)) : '',
  ];
  return parts.filter(Boolean).join(' ');
}
