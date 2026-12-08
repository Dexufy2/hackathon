import type { Outcome } from './journey.js';
import type { ImpactDelta } from './impact.js';
import type { IssueOutcome, RetestImpacts } from './remediation.js';

// Shapes for a retest: how each citizen's outcome moved between two policy versions.

export type ChangeIntent = 'add_route' | 'change_eligibility' | 'clarify_wording';
export type TransitionKind = 'fixed' | 'still_broken' | 'side_effect' | 'intended_change' | 'still_works' | 'unchanged_other';

export interface Transition { citizenId: string; before: Outcome; after: Outcome; kind: TransitionKind; issueKeyBefore?: string; issueKeyAfter?: string }

// The officer's call on one side effect or intended change: keep it ("This is intended") or undo it.
export interface ChangeDecision { citizenId: string; decision: 'approve' | 'reject'; at: string }

export interface RetestResult {
  fromVersion: number; toVersion: number; transitions: Transition[]; newIssueKeys: string[]; counts: Record<TransitionKind, number>;
  decisions?: ChangeDecision[];                      // the latest one per citizen
  impactDelta?: ImpactDelta;
  issueOutcomes?: IssueOutcome[];                    // each issue's evidence-based verdict; older retests have none
  impacts?: RetestImpacts;                           // baseline, before and after population outcomes, same households
}
