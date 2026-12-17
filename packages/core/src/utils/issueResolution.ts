import type { ImpactDelta } from '../types/impact.js';
import type { Issue, IssueStatus, Severity } from '../types/issue.js';
import type { PolicyModel } from '../types/policy.js';
import type { Project } from '../types/project.js';
import type { RetestResult, Transition } from '../types/retest.js';
import type { IssueOutcome, IssueVerdict, VerdictBasis } from '../types/remediation.js';

// Evidence-based issue resolution: after a retest, each issue's verdict comes from what the replay showed, never from
// a button. A confirmed blocking or unclear-rule issue is read from the transitions' issue keys (who hit its barrier
// before and after), a wording issue from the new version's reading of its clause, and a "Needs your judgement" issue
// stays unverified because rules cannot decide it. The register then follows the verdicts, with history: fixed issues
// are marked fixed, and a fixed issue that came back is reopened.

export interface ResolveInput {
  /** The issue register after the retest regrouped it. */
  issues: Issue[];
  /** The register before the retest, for the test citizens each issue was found with. */
  previous: Issue[];
  result: RetestResult;
  /** The retested version's model, to read a wording issue's clause. */
  model: PolicyModel;
}

export interface OutcomeSummary {
  resolved: number;
  remaining: number;
  newIssues: number;
  /** Test citizens who could claim before and can't now, less the ones the officer recorded as intended. */
  regressions: number;
  /** Issues that got worse: a new issue, a regression, a reopened issue, or an open one that more test citizens hit
   * than before. */
  worseIssueIds: string[];
  /** Modelled households facing a barrier now that didn't in the version before (such as Unclear to Blocked); 0 when
   * fewer do or the retest has no population model. */
  moreBlockedHouseholds: number;
  /** Modelled households that could claim in the version before and can't now; 0 when none or not modelled. */
  fewerEligibleHouseholds: number;
  /** Something got worse in this retest: a test citizen's claim, an issue, or the modelled households. The headline,
   * the regression section and the report all read this one fact. */
  gotWorse: boolean;
  /** Remaining issues by severity. */
  remainingBySeverity: Record<Severity, number>;
}

const OPEN_VERDICTS: readonly IssueVerdict[] = ['open', 'reopened', 'unverified', 'new', 'regression'];
const WORSE_VERDICTS: readonly IssueVerdict[] = ['new', 'regression', 'reopened'];

/** Says whether every test citizen the issue was found with was replayed in the retest. */
function allReplayed(witnessIds: string[], replayed: Set<string>): boolean {
  return witnessIds.length > 0 && witnessIds.every((id) => replayed.has(id));
}

/** Gives the verdict and its basis for a confirmed blocking or unclear-rule issue, from who hit its key. */
function keyVerdict(before: Transition[], after: Transition[], replayed: Set<string>, previous?: Issue): [IssueVerdict, VerdictBasis] {
  const newlyBroken = after.some((transition) => transition.before === 'route_open');
  if (!previous) return newlyBroken ? ['regression', 'newly_broken'] : ['new', 'new_barrier'];
  if (after.length > 0) {
    if (previous.status === 'fixed') return ['reopened', 'barrier_returned'];
    return before.length === 0 && newlyBroken ? ['regression', 'newly_broken'] : ['open', 'barrier_persists'];
  }
  if (previous.status === 'fixed') return ['fixed', 'still_fixed'];
  // A barrier nobody hits counts as fixed only when the replay saw it in the version before. When it didn't (its
  // citizens weren't replayed, or the barrier came from the AI simulation, which the replay leaves out), the retest
  // cannot re-check it, so it stays unverified.
  if (before.length > 0) return ['fixed', 'barrier_gone'];
  return allReplayed(previous.witnessIds, replayed) ? ['unverified', 'not_reproduced'] : ['unverified', 'not_replayed'];
}

/** Works out one issue's verdict. */
function outcomeOf(issue: Issue, input: ResolveInput, replayed: Set<string>): IssueOutcome {
  const previous = input.previous.find((candidate) => candidate.id === issue.id);
  const before = input.result.transitions.filter((transition) => transition.issueKeyBefore === issue.key);
  const after = input.result.transitions.filter((transition) => transition.issueKeyAfter === issue.key);
  const base = { issueId: issue.id, severity: issue.severity, witnessesBefore: before.length, witnessesAfter: after.length };
  const wasFixed = previous?.status === 'fixed';
  if (issue.type === 'judgement') {
    return wasFixed ? { ...base, verdict: 'fixed', basis: 'still_fixed' } : { ...base, verdict: 'unverified', basis: 'needs_judgement' };
  }
  if (issue.kind === 'wording') {
    const unclear = input.model.readings.find((reading) => reading.clauseId === issue.clauseId)?.status === 'unclear';
    if (unclear) return { ...base, verdict: wasFixed ? 'reopened' : 'open', basis: 'still_unclear' };
    return { ...base, verdict: 'fixed', basis: wasFixed ? 'still_fixed' : 'reads_clearly' };
  }
  const [verdict, basis] = keyVerdict(before, after, replayed, previous);
  return { ...base, verdict, basis };
}

/** Gives every issue's evidence-based verdict after a retest, in register order. */
export function resolveIssueOutcomes(input: ResolveInput): IssueOutcome[] {
  const replayed = new Set(input.result.transitions.map((transition) => transition.citizenId));
  return input.issues.map((issue) => outcomeOf(issue, input, replayed));
}

/** The status a verdict sets: fixed when the evidence shows it fixed, reopened when a fixed issue came back. Other
 * verdicts keep the status regrouping gave it. */
function statusFromVerdict(verdict: IssueVerdict | undefined, status: IssueStatus): IssueStatus {
  if (verdict === 'fixed') return 'fixed';
  if (verdict === 'reopened' && status === 'fixed') return 'reopened';
  return status;
}

/** Sets each issue's status from its verdict in this version, adding a history entry: fixed issues are marked fixed,
 * and a fixed issue that came back is reopened, including a wording issue, which regrouping can't reopen because no
 * test citizen finds it. Others stay as grouped. */
export function applyIssueOutcomes(issues: Issue[], outcomes: IssueOutcome[], version: number): Issue[] {
  const verdicts = new Map(outcomes.map((outcome) => [outcome.issueId, outcome.verdict]));
  return issues.map((issue) => {
    const status = statusFromVerdict(verdicts.get(issue.id), issue.status);
    if (status === issue.status) return issue;
    const last = issue.history.at(-1);
    const history = last?.version === version && last.status === status ? issue.history : [...issue.history, { version, status }];
    return { ...issue, status, history };
  });
}

/** Counts the transitions that took a claim away and that the officer hasn't recorded as intended. */
export function countRegressions(result: RetestResult): number {
  const intended = new Set((result.decisions ?? []).filter((d) => d.decision === 'approve').map((d) => d.citizenId));
  return result.transitions.filter((t) => t.kind === 'side_effect' && !intended.has(t.citizenId)).length;
}

/** Says whether an issue got worse: it is new, someone who could claim now hits it, it came back, or more test
 * citizens hit it. */
export function isWorse(outcome: IssueOutcome): boolean {
  if (WORSE_VERDICTS.includes(outcome.verdict)) return true;
  return outcome.verdict === 'open' && outcome.witnessesAfter > outcome.witnessesBefore;
}

/** Reads how the modelled households moved against the version before, in whole households as the screens show them.
 * When either side assumed who qualifies, Can claim is a minimum there, so a drop in it is not counted as people losing
 * their claim. */
function populationWorse(delta: ImpactDelta | undefined): Pick<OutcomeSummary, 'moreBlockedHouseholds' | 'fewerEligibleHouseholds'> {
  if (!delta) return { moreBlockedHouseholds: 0, fewerEligibleHouseholds: 0 };
  return {
    moreBlockedHouseholds: Math.max(0, Math.round(delta.blockedHouseholdsDelta)),
    fewerEligibleHouseholds: delta.assumedCoverage ? 0 : Math.max(0, -Math.round(delta.eligibleHouseholdsDelta)),
  };
}

/** Sums the verdicts into what the results scorecard shows. */
export function summarizeOutcomes(outcomes: IssueOutcome[], result: RetestResult): OutcomeSummary {
  const remainingBySeverity: Record<Severity, number> = { critical: 0, medium: 0, low: 0 };
  let resolved = 0;
  let newIssues = 0;
  for (const outcome of outcomes) {
    if (outcome.verdict === 'fixed' && outcome.basis !== 'still_fixed') resolved += 1;
    if (outcome.verdict === 'new' || outcome.verdict === 'regression') newIssues += 1;
    if (OPEN_VERDICTS.includes(outcome.verdict)) remainingBySeverity[outcome.severity] += 1;
  }
  const remaining = remainingBySeverity.critical + remainingBySeverity.medium + remainingBySeverity.low;
  const regressions = countRegressions(result);
  const worseIssueIds = outcomes.filter(isWorse).map((outcome) => outcome.issueId);
  const population = populationWorse(result.impactDelta);
  const gotWorse = regressions > 0 || worseIssueIds.length > 0 || population.moreBlockedHouseholds > 0 || population.fewerEligibleHouseholds > 0;
  return { resolved, remaining, newIssues, regressions, worseIssueIds, ...population, gotWorse, remainingBySeverity };
}

/** Gives each issue's verdict for a retest: as saved, or worked out from its transitions for a retest saved before
 * verdicts were. */
export function retestOutcomes(project: Pick<Project, 'versions' | 'issues'>, result: RetestResult): IssueOutcome[] {
  if (result.issueOutcomes) return result.issueOutcomes;
  const model = project.versions.find((version) => version.number === result.toVersion)?.model;
  if (!model) return [];
  return resolveIssueOutcomes({ issues: project.issues, previous: project.issues, result, model });
}

/** The one summary of a retest that every screen and the report read. */
export function retestSummary(project: Pick<Project, 'versions' | 'issues'>, result: RetestResult): OutcomeSummary {
  return summarizeOutcomes(retestOutcomes(project, result), result);
}

/** Says whether the latest confirmed version came from a fix (version 2 or later) and has been retested: the fix loop
 * then goes on to the report instead of round again. */
export function fixRetested(project: Pick<Project, 'versions' | 'retests'>): boolean {
  const latest = project.versions.filter((version) => version.confirmedAt).at(-1)?.number ?? 0;
  return latest >= 2 && project.retests.some((retest) => retest.toVersion === latest);
}
