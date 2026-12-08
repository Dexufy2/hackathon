import {
  compareBarriers, retestOutcomes, summarizeOutcomes,
  type BarrierComparison, type IssueOutcome, type IssueVerdict, type OutcomeSummary, type ProjectResponse as Project, type RetestResult,
} from '@civic/core';
import { resultsWords } from './revisionsCopy';

// What Step 6's executive scorecard reads from the project and its latest retest: each issue's evidence-based verdict
// and the one summary core gives every screen and the report (retestOutcomes, summarizeOutcomes), the issues the version
// set out to fix, the headline, and the before-and-after barrier comparison against the baseline (version 1), from the
// modelled population when the retest has it, else from the evaluated test citizens.

const REMAINING: readonly IssueVerdict[] = ['open', 'reopened', 'unverified', 'new', 'regression'];

/** The issues the retested version set out to fix: the ones its amendments address, else the ones on its changed clauses. */
export function targetedIssueIds(project: Project, result: RetestResult): string[] {
  const version = project.versions.find((candidate) => candidate.number === result.toVersion);
  if (version?.amendments && version.amendments.length > 0) return [...new Set(version.amendments.flatMap((a) => a.addressesIssueIds))];
  const edited = version?.editedClauseIds ?? [];
  return project.issues.filter((issue) => edited.includes(issue.clauseId) && issue.firstSeenVersion < result.toVersion).map((issue) => issue.id);
}

/** Lists the issues still to fix after the retest, in register order. */
export function remainingIssueIds(outcomes: readonly IssueOutcome[]): string[] {
  return outcomes.filter((outcome) => REMAINING.includes(outcome.verdict)).map((outcome) => outcome.issueId);
}

export interface Headline { title: string; detail: string; tone: 'success' | 'warning' }

/** Writes the headline: how many targeted issues the version resolved, then whether anything got worse. */
export function headlineOf(project: Project, result: RetestResult, outcomes: readonly IssueOutcome[], summary: OutcomeSummary): Headline {
  const targeted = targetedIssueIds(project, result);
  const fixed = targeted.filter((id) => outcomes.find((outcome) => outcome.issueId === id)?.verdict === 'fixed');
  const allCritical = targeted.length > 0 && targeted.every((id) => project.issues.find((issue) => issue.id === id)?.severity === 'critical');
  let title: string;
  if (targeted.length > 0 && fixed.length === targeted.length) title = resultsWords.headlineResolved(fixed.length, allCritical);
  else if (fixed.length > 0) title = resultsWords.headlinePartial(fixed.length, targeted.length);
  else title = resultsWords.headlineNone(result.toVersion);
  const tone = targeted.length > 0 && fixed.length === targeted.length && !summary.gotWorse ? 'success' : 'warning';
  return { title, detail: worseDetail(summary), tone };
}

/** Says how the modelled households got worse, as a clause, or undefined when they didn't. */
function householdsWorse(summary: OutcomeSummary): string | undefined {
  const { moreBlockedHouseholds, fewerEligibleHouseholds } = summary;
  return moreBlockedHouseholds > 0 || fewerEligibleHouseholds > 0 ? resultsWords.householdsWorse(moreBlockedHouseholds, fewerEligibleHouseholds) : undefined;
}

/** The modelled households' change as a sentence of its own, for the section on what got worse. */
export function householdsLine(summary: OutcomeSummary): string | undefined {
  const clause = householdsWorse(summary);
  return clause ? resultsWords.sentence(clause) : undefined;
}

/** Says what got worse in the retest, or that nothing did; when only the modelled households moved, it says so plainly. */
function worseDetail(summary: OutcomeSummary): string {
  const households = householdsWorse(summary);
  const others = [
    summary.worseIssueIds.length > 0 ? resultsWords.worseIssues(summary.worseIssueIds) : '',
    summary.regressions > 0 ? resultsWords.regressions(summary.regressions) : '',
  ].filter(Boolean);
  if (others.length === 0) return households ? resultsWords.onlyHouseholdsWorse(households) : resultsWords.noRegressions;
  return households ? [...others, resultsWords.sentence(households)].join(' ') : others.join(' ');
}

/** The evaluated test citizens facing a barrier in the baseline and the retested version, over the same citizens. */
export interface ScenarioComparison { baselineVersion: number; before: number; after: number; total: number }

export type BarrierView = { kind: 'modelled'; comparison: BarrierComparison } | { kind: 'scenarios'; comparison: ScenarioComparison };

/** The baseline outcome of each test citizen: the first retest out of version 1, else the version 1 run. */
function baselineOutcomes(project: Project): Map<string, string> | undefined {
  const first = project.retests.find((retest) => retest.fromVersion === 1);
  if (first) return new Map(first.transitions.map((t) => [t.citizenId, t.before]));
  const run = project.runs.filter((candidate) => candidate.version === 1).at(-1);
  return run ? new Map(run.journeys.map((journey) => [journey.citizenId, journey.outcome])) : undefined;
}

/** Compares barriers before (version 1) and after: modelled households when the retest has them, else test citizens. */
export function barrierViewOf(project: Project, result: RetestResult): BarrierView | undefined {
  if (result.impacts) return { kind: 'modelled', comparison: compareBarriers(result.impacts.baseline, result.impacts.after) };
  const baseline = baselineOutcomes(project);
  if (!baseline) return undefined;
  // Only the citizens in both the baseline and this retest count, so both sides share one denominator.
  const shared = result.transitions.filter((transition) => baseline.has(transition.citizenId));
  return {
    kind: 'scenarios',
    comparison: {
      baselineVersion: 1,
      before: shared.filter((transition) => baseline.get(transition.citizenId) === 'blocked').length,
      after: shared.filter((transition) => transition.after === 'blocked').length,
      total: shared.length,
    },
  };
}

/** Everything the scorecard shows for one retest. */
export interface Scorecard {
  outcomes: IssueOutcome[];
  summary: OutcomeSummary;
  headline: Headline;
  barriers?: BarrierView;
  remaining: string[];
}

/** Works out the scorecard for a retest. */
export function scorecardOf(project: Project, result: RetestResult): Scorecard {
  const outcomes = retestOutcomes(project, result);
  const summary = summarizeOutcomes(outcomes, result);
  return {
    outcomes, summary, headline: headlineOf(project, result, outcomes, summary),
    barriers: barrierViewOf(project, result), remaining: remainingIssueIds(outcomes),
  };
}
