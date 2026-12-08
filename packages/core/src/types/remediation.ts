import type { ClauseId } from './policy.js';
import type { Severity } from './issue.js';
import type { ChangeIntent } from './retest.js';
import type { PopulationImpact } from './impact.js';

// Shapes for the batch remediation loop: a coordinated set of clause amendments the AI proposes for several issues at
// once (kept as a draft until the officer approves it), and the evidence-based verdict a retest gives each issue.

/** One clause's proposed new wording, with the issues it addresses and why. */
export interface ProposedAmendment {
  clauseId: ClauseId;
  /** The clause's wording in the base version, so the review can show it even if the clause changes later. */
  originalText: string;
  newText: string;
  /** The requested issues this amendment addresses, such as ["CZ-003", "CZ-004"]. */
  addressesIssueIds: string[];
  /** The AI's plain-English reason for the change. */
  rationale: string;
  /** The AI's one-line trade-off: what the change costs or risks. Drafts made before it existed have none. */
  tradeoff?: string;
}

/** A coordinated set of amendments for several issues, proposed against one confirmed version; never a version itself. */
export interface AmendmentDraft {
  baseVersion: number;
  /** The issues the officer asked to fix. */
  issueIds: string[];
  amendments: ProposedAmendment[];
  intents: ChangeIntent[];
  /** Requested issues none of the amendments address. */
  unaddressedIssueIds: string[];
  at: string;
}

/** What a version records about each clause amendment it was made from. */
export interface VersionAmendment {
  clauseId: ClauseId;
  addressesIssueIds: string[];
  rationale: string;
  /** The officer changed the AI's wording before approving it. */
  edited: boolean;
}

/**
 * Where an issue stands after a retest, from evidence alone:
 * fixed (its barrier no longer occurs), open (it persists), reopened (a fixed barrier came back), new (a barrier first
 * seen in this version), regression (someone who could claim before now hits it), unverified (rules can't tell).
 */
export type IssueVerdict = 'fixed' | 'open' | 'reopened' | 'new' | 'regression' | 'unverified';

/** Why the verdict was given, for the screen to word. */
export type VerdictBasis =
  | 'barrier_gone' | 'still_fixed' | 'barrier_persists' | 'barrier_returned' | 'new_barrier' | 'newly_broken'
  | 'reads_clearly' | 'still_unclear' | 'needs_judgement' | 'not_replayed' | 'not_reproduced';

export interface IssueOutcome {
  issueId: string;
  severity: Severity;
  verdict: IssueVerdict;
  basis: VerdictBasis;
  /** Test citizens with the issue's barrier in the version before, and in the retested version. */
  witnessesBefore: number;
  witnessesAfter: number;
}

/** One version's modelled population outcome, from the same 10,000 synthetic households and weights. */
export interface VersionImpact { version: number; impact: PopulationImpact }

/** The modelled population outcome of the baseline (version 1), the version before and the retested version. */
export interface RetestImpacts { baseline: VersionImpact; before: VersionImpact; after: VersionImpact }
