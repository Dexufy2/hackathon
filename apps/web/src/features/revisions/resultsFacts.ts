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

/** How the retest went, for the headline's colour and sign: better when fewer face a barrier than in version 1 (or,
 * with no barrier figures, when every targeted issue is fixed and nothing got worse), worse when more do, else mixed. */
export type HeadlineTone = 'better' | 'mixed' | 'worse';

export interface Headline {
  title: string;
  /** What the version fixed and what got worse, under the title; empty when the title says it all. */
  detail: string;
  /** What the retest could and could not re-check, when some targeted issues are unverified: the barrier hits on the
   * re-checkable ones and why the rest can't be re-checked by rules. */
  recheck?: string;
  /** The regressions, on a line of their own with a warning sign, so good news never hides them. */
  regressions?: string;
  tone: HeadlineTone;
  /** The title already states the barrier change, so the comparison below doesn't repeat it. */
  barrierLed: boolean;
}

/** How many more face a barrier after the version than in the baseline (negative when fewer); undefined when unknown. */
export function barrierShift(barriers: BarrierView | undefined): number | undefined {
  if (!barriers) return undefined;
  if (barriers.kind === 'modelled') return -barriers.comparison.fewerHouseholds;
  if (barriers.comparison.total === 0) return undefined;
  return barriers.comparison.after - barriers.comparison.before;
}

/** Says whether either estimate the retest compares assumed households qualify, so its Blocked figures are upper
 * bounds and its Can claim figures can't be compared. */
export function assumedIn(result: RetestResult): boolean {
  if (result.impactDelta?.assumedCoverage) return true;
  const sides = result.impacts ? [result.impacts.baseline, result.impacts.before, result.impacts.after] : [];
  return sides.some((side) => side.impact.assumedCoverage !== undefined);
}

/** The headline when the barrier change leads: more or fewer households, or test citizens, than in the baseline. */
function barrierTitle(barriers: BarrierView | undefined, shift: number, summary: OutcomeSummary, result: RetestResult): string {
  if (!barriers || barrierShift(barriers) === undefined) {
    const more = summary.moreBlockedHouseholds;
    return assumedIn(result) ? resultsWords.headlineBoundHigher(more, result.fromVersion) : resultsWords.headlineMoreHouseholds(more, result.fromVersion);
  }
  const baseline = barriers.kind === 'modelled' ? barriers.comparison.before.version : barriers.comparison.baselineVersion;
  const count = Math.abs(shift);
  if (barriers.kind === 'modelled' && barriers.upperBound) return shift > 0 ? resultsWords.headlineBoundHigher(count, baseline) : resultsWords.headlineBoundLower(count, baseline);
  if (barriers.kind === 'modelled') return shift > 0 ? resultsWords.headlineMoreHouseholds(count, baseline) : resultsWords.headlineFewerHouseholds(count, baseline);
  return shift > 0 ? resultsWords.headlineMoreScenarios(count, baseline) : resultsWords.headlineFewerScenarios(count, baseline);
}

/**
 * Writes the headline so it tells the truth about the outcome. When more face a barrier than in version 1, that leads
 * in the title and the colour turns to warning, even if some targeted issues were fixed. When fewer do, the colour is
 * positive, and regressions still show on their own warning line. With no barrier figures, the fix count leads.
 */
export function headlineOf(project: Project, result: RetestResult, outcomes: readonly IssueOutcome[], summary: OutcomeSummary, barriers?: BarrierView): Headline {
  const fix = fixScoreOf(project, result, outcomes);
  // Tone keeps "every targeted issue fixed", so the box never turns positive while some can't be re-checked.
  const allFixed = fix.targeted > 0 && fix.fixed === fix.targeted;
  const shift = barrierShift(barriers);
  const rose = shift === undefined ? summary.moreBlockedHouseholds > 0 : shift > 0;
  const fell = shift !== undefined && shift < 0;
  const tone: HeadlineTone = rose ? 'worse' : fell || (allFixed && !summary.gotWorse) ? 'better' : 'mixed';
  const barrierLed = rose || (fell && fix.fixed === 0);
  const title = barrierLed ? barrierTitle(barriers, shift ?? summary.moreBlockedHouseholds, summary, result) : fixTitle(project, fix);
  const regressions = summary.regressions > 0 ? resultsWords.regressions(summary.regressions) : undefined;
  const recheck = fix.unchecked.total > 0 ? resultsWords.recheckLine(fix) : undefined;
  return { title, detail: detailOf(summary, barrierLed, fix, { hasRegressions: regressions !== undefined, assumed: assumedIn(result) }), recheck, regressions, tone, barrierLed };
}

/** Why the rules can't re-check targeted issues, counted by the basis of their unverified verdict. */
export interface UncheckedCounts { total: number; simulation: number; judgement: number; notReplayed: number }

/** What the retest could say about the issues the version set out to fix. Re-checkable means any verdict but
 * unverified; hits are summed per issue, so a test citizen who hits two issues counts twice. */
export interface FixScore {
  version: number;
  targeted: number;
  fixed: number;
  rechecked: number;
  unchecked: UncheckedCounts;
  hitsBefore: number;
  hitsAfter: number;
  /** The targeted issue ids, for the all-critical check in the title. */
  ids: string[];
}

/** Splits the targeted issues into the ones the rules re-checked and the ones they can't, from verdicts alone. A
 * targeted issue with no outcome counts as re-checked and not fixed, as before. */
export function fixScoreOf(project: Project, result: RetestResult, outcomes: readonly IssueOutcome[]): FixScore {
  const ids = targetedIssueIds(project, result);
  const byId = new Map(outcomes.map((outcome) => [outcome.issueId, outcome]));
  const unchecked: UncheckedCounts = { total: 0, simulation: 0, judgement: 0, notReplayed: 0 };
  const score: FixScore = { version: result.toVersion, targeted: ids.length, fixed: 0, rechecked: 0, unchecked, hitsBefore: 0, hitsAfter: 0, ids };
  for (const id of ids) {
    const outcome = byId.get(id);
    if (outcome?.verdict === 'unverified') {
      unchecked.total += 1;
      if (outcome.basis === 'needs_judgement') unchecked.judgement += 1;
      else if (outcome.basis === 'not_reproduced') unchecked.simulation += 1;
      else unchecked.notReplayed += 1;
      continue;
    }
    score.rechecked += 1;
    if (outcome?.verdict === 'fixed') score.fixed += 1;
    score.hitsBefore += outcome?.witnessesBefore ?? 0;
    score.hitsAfter += outcome?.witnessesAfter ?? 0;
  }
  return score;
}

/** The headline when the fix count leads. With every targeted issue re-checked it reads as before; when some can't be
 * re-checked, it counts only the re-checkable ones, or says none can be. */
function fixTitle(project: Project, fix: FixScore): string {
  if (fix.unchecked.total === 0) {
    const allCritical = fix.targeted > 0 && fix.ids.every((id) => project.issues.find((issue) => issue.id === id)?.severity === 'critical');
    if (fix.targeted > 0 && fix.fixed === fix.targeted) return resultsWords.headlineResolved(fix.fixed, allCritical ? 'critical' : 'targeted');
    if (fix.fixed > 0) return resultsWords.headlinePartial(fix.fixed, fix.targeted, 'targeted');
    return resultsWords.headlineNone(fix.version);
  }
  if (fix.rechecked === 0) return resultsWords.headlineNotRechecked(fix.version);
  if (fix.fixed === fix.rechecked) return resultsWords.headlineResolved(fix.fixed, 're-checkable');
  if (fix.fixed > 0) return resultsWords.headlinePartial(fix.fixed, fix.rechecked, 're-checkable');
  return resultsWords.headlineNoneRechecked(fix.version, fix.rechecked);
}

/** Says how the modelled households got worse, as a clause, or undefined when they didn't. When households were
 * assumed to qualify, the Blocked rise is a rise in the upper bound, and a fall in Can claim is left out: those
 * households are never counted as Can claim, so it is no lost claim. */
function householdsWorse(summary: OutcomeSummary, assumed: boolean): string | undefined {
  const { moreBlockedHouseholds, fewerEligibleHouseholds } = summary;
  if (assumed) return moreBlockedHouseholds > 0 ? resultsWords.boundWorse(moreBlockedHouseholds) : undefined;
  return moreBlockedHouseholds > 0 || fewerEligibleHouseholds > 0 ? resultsWords.householdsWorse(moreBlockedHouseholds, fewerEligibleHouseholds) : undefined;
}

/** The modelled households' change as a sentence of its own, for the section on what got worse. */
export function householdsLine(summary: OutcomeSummary, assumed = false): string | undefined {
  const clause = householdsWorse(summary, assumed);
  return clause ? resultsWords.sentence(clause) : undefined;
}

/**
 * Says what the version fixed (when the barrier change took the title) and what got worse, or that nothing did. The
 * regressions are left out: the headline shows them on their own line.
 */
function detailOf(summary: OutcomeSummary, barrierLed: boolean, fix: FixScore, flags: { hasRegressions: boolean; assumed: boolean }): string {
  const { hasRegressions, assumed } = flags;
  const parts = [
    barrierLed ? resultsWords.fixedSentence(fix) : '',
    summary.worseIssueIds.length > 0 ? resultsWords.worseIssues(summary.worseIssueIds) : '',
  ].filter(Boolean);
  const households = householdsWorse(summary, assumed);
  if (barrierLed) {
    // The title already gives the barrier change; only the lost claims are new here, and none when Can claim can't be compared.
    if (!assumed && summary.fewerEligibleHouseholds > 0) parts.push(resultsWords.fewerEligible(summary.fewerEligibleHouseholds));
    return parts.join(' ');
  }
  if (households) parts.push(parts.length === 0 && !hasRegressions ? resultsWords.onlyHouseholdsWorse(households) : resultsWords.sentence(households));
  if (parts.length === 0 && !hasRegressions) return resultsWords.noRegressions;
  return parts.join(' ');
}

/** The evaluated test citizens facing a barrier in the baseline and the retested version, over the same citizens. */
export interface ScenarioComparison { baselineVersion: number; before: number; after: number; total: number }

/** A modelled comparison's upperBound is set when households were assumed to qualify, so both sides are upper bounds. */
export type BarrierView = { kind: 'modelled'; comparison: BarrierComparison; upperBound?: true } | { kind: 'scenarios'; comparison: ScenarioComparison };

/** The baseline outcome of each test citizen: the first retest out of version 1, else the version 1 run. */
function baselineOutcomes(project: Project): Map<string, string> | undefined {
  const first = project.retests.find((retest) => retest.fromVersion === 1);
  if (first) return new Map(first.transitions.map((t) => [t.citizenId, t.before]));
  const run = project.runs.filter((candidate) => candidate.version === 1).at(-1);
  return run ? new Map(run.journeys.map((journey) => [journey.citizenId, journey.outcome])) : undefined;
}

/** Compares barriers before (version 1) and after: modelled households when the retest has them, else test citizens. */
export function barrierViewOf(project: Project, result: RetestResult): BarrierView | undefined {
  if (result.impacts) {
    const comparison = compareBarriers(result.impacts.baseline, result.impacts.after);
    return assumedIn(result) ? { kind: 'modelled', comparison, upperBound: true } : { kind: 'modelled', comparison };
  }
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
  /** The issues the version set out to fix. */
  targeted: string[];
}

/** Works out the scorecard for a retest. */
export function scorecardOf(project: Project, result: RetestResult): Scorecard {
  const outcomes = retestOutcomes(project, result);
  const summary = summarizeOutcomes(outcomes, result);
  const barriers = barrierViewOf(project, result);
  return {
    outcomes, summary, headline: headlineOf(project, result, outcomes, summary, barriers),
    barriers, remaining: remainingIssueIds(outcomes), targeted: targetedIssueIds(project, result),
  };
}
