import { createHash } from 'node:crypto';
import {
  MICROSIM_CAVEAT, retestSummary,
  type ChangeIntent, type ImpactDelta, type Issue, type IssueStatus, type Journey, type Outcome, type PolicyVersion,
  type PopulationImpact, type Project, type RetestResult, type Severity, type TransitionKind,
} from '@civic/core';
import type { ReportFacts, ReportStateIndicator, RetestWorse } from '../../services/ai/reportWriter.js';

export type { ReportStateIndicator };

// The verified facts of a report, read by code from the project in the UI words. The sections show them, and
// buildFacts hands the AI the subset it may see: counts, issue titles, clause ids, versions and intents, data source
// names, sign-off lines and the limits. Never a citizen's name, story or raw facts, a private row, an AI note or the
// officer's own notes.

// What the data pack adds: the names of the data behind the population, state names by code, and optional state indicators.
export interface ReportContext {
  dataSources: string[];
  stateNames: Record<string, string>;
  stateIndicators?: ReportStateIndicator[];
  populationImpact?: PopulationImpact;
  impactDelta?: ImpactDelta;
}
export interface SignOff { at: string; what: string }
// How one citizen moved in a retest. Core's catch-all unchanged_other splits into no_change (the same outcome) and
// other_change (another move, such as Unknown to Blocked).
export type Move = Exclude<TransitionKind, 'unchanged_other'> | 'no_change' | 'other_change';

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, medium: 1, low: 2 };
// A citizen from a private list is numbered by its row; the AI never sees which row.
const PRIVATE_ROW_ID = /CZ-ROW-\d+/g;

export const OUTCOMES: Outcome[] = ['route_open', 'blocked', 'excluded', 'unknown'];
export const MOVES: Move[] = ['fixed', 'still_broken', 'side_effect', 'intended_change', 'still_works', 'no_change', 'other_change'];
export const OUTCOME_WORDS: Record<Outcome, string> = {
  route_open: 'Can claim', blocked: 'Blocked', excluded: 'Not covered by this policy', unknown: 'Unknown',
};
export const MOVE_WORDS: Record<Move, string> = {
  fixed: 'Fixed', still_broken: 'Still blocked', side_effect: 'Side effect of your change', intended_change: 'Intended change',
  still_works: 'Can still claim', no_change: 'No change', other_change: 'Other change',
};
export const SEVERITY_WORDS: Record<Severity, string> = { critical: 'Critical', medium: 'Medium', low: 'Low' };
export const STATUS_WORDS: Record<IssueStatus, string> = { new: 'New', open: 'Open', fixed: 'Fixed', reopened: 'Reopened' };
export const INTENT_WORDS: Record<ChangeIntent, string> = {
  add_route: 'Add another way to complete a step', change_eligibility: 'Change who qualifies', clarify_wording: 'Make the wording clearer',
};

// The limits of the evidence; buildLimits keeps the ones that hold for the project.
const SYNTHETIC_LIMIT = 'Every test citizen is synthetic, with a made-up name. None of them is a real person.';
const LIST_LIMIT = "People built from your own list carry the figures from its rows under made-up names. Nobody's real claim was checked.";
const DOSM_LIMIT = 'DOSM income figures come in percentile bins, so every share of households is approximate.';
const STRATIFIED_LIMIT = 'Projected Malaysian household figures are OpenDOSM-weighted estimates from synthetic stratified citizens, not individual claim records.';
const AI_LIMIT = 'People the AI proposed are marked Assumed for this test. Their facts do not come from data.';
const UNKNOWN_LIMIT = 'A fact nobody knows is marked Unknown and counted. It is never guessed.';
const RULES_LIMIT = 'Eligibility outcomes come from the rules engine, using the confirmed reading of the policy only. Anything that reading missed was not tested.';

/** Writes a count with its noun, as in "1 issue" or "2 issues". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Finds the latest confirmed version: the reading the tests, issues and examples use. */
export function latestConfirmed(project: Project): PolicyVersion | undefined {
  return project.versions.filter((version) => version.confirmedAt).at(-1);
}

/** Sorts issues by severity, critical first, then by id. */
export function sortIssues(issues: Issue[]): Issue[] {
  const byId = (a: Issue, b: Issue): number => a.id.localeCompare(b.id, 'en', { numeric: true });
  return [...issues].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || byId(a, b));
}

/** Counts journeys by outcome, with a zero for every outcome. */
export function countOutcomes(journeys: Journey[]): Record<Outcome, number> {
  const counts: Record<Outcome, number> = { route_open: 0, blocked: 0, excluded: 0, unknown: 0 };
  for (const journey of journeys) counts[journey.outcome] += 1;
  return counts;
}

/** Says, when the estimate had to assume who qualifies, which facts the app can't check, that Blocked is an upper bound
 * and that Can claim is a minimum (or can't be estimated when it is 0, since assumed households never count as Can
 * claim); nothing when it assumed nobody, so other reports keep their words and hash. */
export function assumedCoverageLines(impact: PopulationImpact | undefined): string[] {
  const assumed = impact?.assumedCoverage;
  if (!impact || !assumed) return [];
  const eligible = impact.overall.eligible;
  const blocked = `So Blocked is an upper bound: up to ${assumed.blockedHouseholds.toLocaleString('en-US')} of the Blocked households are Blocked `;
  const canClaim = Math.round(eligible.households) > 0
    ? `only if they qualify. At least ${Math.round(eligible.households).toLocaleString('en-US')} households (${eligible.pct}%) Can claim. More may qualify.`
    : "only if they qualify, and how many households Can claim can't be estimated.";
  return [
    `Who qualifies depends on facts the app can't check: ${assumed.unchecked.join(', ')}. ` +
    `The estimate assumed ${assumed.households.toLocaleString('en-US')} households (${assumed.pct}%) qualify, to test their later steps. ` +
    blocked + canClaim,
  ];
}

/** Lists the limits that hold for the project: who its test citizens are, whether DOSM data was used, whether the AI
 * proposed anyone, whether the estimate assumed who qualifies, and how unknown facts and outcomes were handled. */
export function buildLimits(project: Project, context?: Pick<ReportContext, 'populationImpact'>): string[] {
  const mode = project.population?.mode;
  const hasStratified = project.suite.some((citizen) => citizen.origin === 'stratified');
  const aiProposed = project.suite.some((citizen) => citizen.origin === 'architect');
  const impact = context?.populationImpact;
  const microsimCaveat = impact?.caveat
    ?? (impact?.method === 'statistical_microsimulation' ? MICROSIM_CAVEAT : undefined);
  return [
    mode === 'private' ? LIST_LIMIT : SYNTHETIC_LIMIT, ...(mode === 'public' ? [DOSM_LIMIT] : []),
    ...(microsimCaveat ? [microsimCaveat] : hasStratified ? [STRATIFIED_LIMIT] : []), ...assumedCoverageLines(impact),
    ...(aiProposed ? [AI_LIMIT] : []), UNKNOWN_LIMIT, RULES_LIMIT,
  ];
}

/** Counts a retest's moves; the catch-all splits by whether each person's outcome stayed the same. */
export function countMoves(result: RetestResult): Record<Move, number> {
  const other = result.transitions.filter((t) => t.kind === 'unchanged_other' && t.before !== t.after).length;
  const { unchanged_other: catchAll, ...named } = result.counts;
  return { ...named, no_change: catchAll - other, other_change: other };
}

/** Names a retest's change, as in "V1 to V2". */
export function changeName(result: RetestResult): string {
  return `V${result.fromVersion} to V${result.toVersion}`;
}

/** Lists what the latest confirmed reading couldn't test: each requirement no rule can check, clauses with no rule, and
 * those still unclear. */
export function untestedClauses(project: Project): string[] {
  return (latestConfirmed(project)?.model.readings ?? []).flatMap((reading) => {
    const unmodelled = (reading.notModelled ?? []).map((item) => `Clause ${reading.clauseId} requires something the data can't check, so it was not tested: ${item}`);
    if (reading.status === 'no_rule') return unmodelled.length > 0 ? unmodelled : [`Clause ${reading.clauseId} has no rule a computer can check.`];
    return [...(reading.status === 'unclear' ? [`Clause ${reading.clauseId} is still unclear.`] : []), ...unmodelled];
  });
}

/** Lists every sign-off oldest first: the approvals lines, plus any version confirmation they don't already hold. */
export function signOffs(project: Project): SignOff[] {
  const recorded = new Set(project.approvals.map((approval) => approval.what));
  const confirmations = project.versions.flatMap((version) => {
    const what = `Confirmed the reading of version ${version.number}`;
    return version.confirmedAt && !recorded.has(what) ? [{ at: version.confirmedAt, what }] : [];
  });
  return [...project.approvals, ...confirmations].sort((a, b) => a.at.localeCompare(b.at));
}

/** Words an issue's status: "New" only when it was first seen in the current version, else "Open". */
export function statusFact(issue: Issue, currentVersion: number | undefined): string {
  return issue.status === 'new' && issue.firstSeenVersion !== currentVersion ? STATUS_WORDS.open : STATUS_WORDS[issue.status];
}

/** Gives the facts of one issue: its title, clause, severity, status and how many test citizens it affects. */
function issueFact(issue: Issue, currentVersion: number | undefined): ReportFacts['issues'][number] {
  return {
    id: issue.id, title: issue.title, clauseId: issue.clauseId, severity: SEVERITY_WORDS[issue.severity],
    status: statusFact(issue, currentVersion), peopleAffected: issue.witnessIds.length,
  };
}

/** Gives the retest its modelled change: its own, else the report's delta when that covers the same two versions. */
export function withDelta(result: RetestResult, delta?: ImpactDelta): RetestResult {
  if (result.impactDelta || !delta) return result;
  return delta.fromVersion === result.fromVersion && delta.toVersion === result.toVersion ? { ...result, impactDelta: delta } : result;
}

/** Says what one retest made worse, from core's shared summary that the Results screen also reads. */
export function retestWorse(project: Project, result: RetestResult, delta?: ImpactDelta): RetestWorse {
  const summary = retestSummary(project, withDelta(result, delta));
  return {
    issues: summary.worseIssueIds, citizensWhoLostTheirClaim: summary.regressions,
    moreBlockedHouseholds: summary.moreBlockedHouseholds, fewerEligibleHouseholds: summary.fewerEligibleHouseholds,
  };
}

/** Gives the facts of one retest: its change, the count of each kind of move in the UI words, and what got worse. */
function retestFact(project: Project, result: RetestResult, delta?: ImpactDelta): ReportFacts['retests'][number] {
  const moves = countMoves(result);
  const counts = Object.fromEntries(MOVES.map((move) => [MOVE_WORDS[move], moves[move]]));
  return { change: changeName(result), counts, newIssues: result.newIssueKeys.length, gotWorse: retestWorse(project, result, delta) };
}

/** Gives the facts of the latest run: how many citizens it tested on which version, by outcome, and its coverage. */
function runFacts(project: Project): Pick<ReportFacts, 'evidence' | 'coverage'> {
  const run = project.runs.at(-1);
  if (!run) return { evidence: null, coverage: null };
  const counts = countOutcomes(run.journeys);
  const outcomes = Object.fromEntries(OUTCOMES.map((outcome) => [OUTCOME_WORDS[outcome], counts[outcome]]));
  const { total, covered, noData, uncovered } = run.coverage;
  return {
    evidence: { version: run.version, citizensTested: run.journeys.length, outcomes },
    coverage: { situations: total, tested: covered, notTested: uncovered.length, couldNotMeasure: noData },
  };
}

/** Builds what the AI may see: code-built numbers, titles, clause ids and lines; never a person, a raw row or a note. */
export function buildFacts(project: Project, context: ReportContext): ReportFacts {
  const versions = project.versions.map((version) => ({
    number: version.number, confirmed: Boolean(version.confirmedAt),
    changes: (version.intent ?? []).map((intent) => INTENT_WORDS[intent]), clausesChanged: version.editedClauseIds,
  }));
  const current = latestConfirmed(project);
  return {
    versions, ...runFacts(project), clausesNotTested: untestedClauses(project),
    issues: sortIssues(project.issues).map((issue) => issueFact(issue, current?.number)),
    retests: project.retests.map((result) => retestFact(project, result, context.impactDelta)), dataSources: context.dataSources,
    approvals: signOffs(project).map((record) => record.what.replace(PRIVATE_ROW_ID, 'a person from your list')),
    limits: buildLimits(project, context),
    ...(context.stateIndicators && context.stateIndicators.length > 0 ? { stateIndicators: context.stateIndicators } : {}),
    ...(context.populationImpact ? { populationImpact: context.populationImpact } : {}),
    ...(context.impactDelta ? { impactDelta: context.impactDelta } : {}),
  };
}

/** Fingerprints the facts the AI is given, so a saved summary can tell when the results have changed since. */
export function hashFacts(facts: ReportFacts): string {
  return createHash('sha256').update(JSON.stringify(facts)).digest('hex');
}
