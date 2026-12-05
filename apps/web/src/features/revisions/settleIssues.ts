import type { Issue, RetestResult } from '@civic/core';

// Whether a retest cleared an issue, read the way the API's mark-fixed check reads it: a witness is still blocked when
// the retest leaves them with the issue's key, or, for a "Needs your judgement" issue, with an unknown outcome. The API
// has the final say (it also refuses when a witness was never retested, or the clause still reads as unclear); this
// only decides whether "Mark fixed" is offered or held back with its reason.

export interface SettleState {
  witnessIds: string[];
  /** The witnesses this retest still leaves blocked, or unknown for a judgement issue. */
  stillBlocked: string[];
}

/** Works out which of an issue's witnesses the retest still leaves blocked. */
export function settleStateOf(issue: Issue, result: RetestResult): SettleState {
  const byCitizen = new Map(result.transitions.map((transition) => [transition.citizenId, transition]));
  const stillBlocked = issue.witnessIds.filter((id) => {
    const transition = byCitizen.get(id);
    if (!transition) return false;
    return issue.type === 'judgement' ? transition.after === 'unknown' : transition.issueKeyAfter === issue.key;
  });
  return { witnessIds: issue.witnessIds, stillBlocked };
}
