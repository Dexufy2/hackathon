import type {
  ChangeIntent, Issue, IssueStatus, Journey, Outcome, PolicyVersion, Project, RetestResult, Severity, TransitionKind,
} from '@civic/core';
import type { ReportFacts } from '../../services/ai/reportWriter.js';

// The verified facts of a report, read by code from the project in the UI words. The sections show them, and
// buildFacts hands the AI the subset it may see: counts, issue titles, clause ids, versions and intents, data source
// names, sign-off lines and the limits. Never a citizen's name, story or raw facts, a private row, an AI note or the
// officer's own notes.

// What the data pack adds: the names of the data behind the population, and state names by code.
export interface ReportContext { dataSources: string[]; stateNames: Record<string, string> }
export interface SignOff { at: string; what: string }

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, medium: 1, low: 2 };
// A citizen from a private list is numbered by its row; the AI never sees which row.
const PRIVATE_ROW_ID = /CZ-ROW-\d+/g;

export const OUTCOMES: Outcome[] = ['route_open', 'blocked', 'excluded', 'unknown'];
export const TRANSITIONS: TransitionKind[] = ['fixed', 'still_broken', 'side_effect', 'intended_change', 'still_works', 'unchanged_other'];
export const OUTCOME_WORDS: Record<Outcome, string> = {
  route_open: 'Can claim', blocked: 'Blocked', excluded: 'Not covered by this policy', unknown: 'Unknown',
};
export const TRANSITION_WORDS: Record<TransitionKind, string> = {
  fixed: 'Fixed', still_broken: 'Still broken', side_effect: 'Side effect of your change', intended_change: 'Intended change',
  still_works: 'Still can claim', unchanged_other: 'No change',
};
export const SEVERITY_WORDS: Record<Severity, string> = { critical: 'Critical', medium: 'Medium', low: 'Low' };
export const STATUS_WORDS: Record<IssueStatus, string> = { new: 'New', open: 'Open', fixed: 'Fixed', reopened: 'Reopened' };
export const INTENT_WORDS: Record<ChangeIntent, string> = {
  add_route: 'Add another way to complete a step', change_eligibility: 'Change who qualifies', clarify_wording: 'Make the wording clearer',
};

// The fixed limits of the evidence, the same in every report.
export const LIMITS: readonly string[] = [
  'Every test citizen is synthetic. None of them is a real person.',
  'DOSM income figures come in percentile bins, so every share of households is approximate.',
  'People the AI proposed are marked Assumed for this test. Their facts do not come from data.',
  'A fact nobody knows is marked Unknown and counted. It is never guessed.',
  'Every outcome comes from the rules engine, using the confirmed reading of the policy only. Anything that reading missed was not tested.',
];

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

/** Names a retest's change, as in "V1 to V2". */
export function changeName(result: RetestResult): string {
  return `V${result.fromVersion} to V${result.toVersion}`;
}

/** Lists the clauses the latest confirmed reading couldn't test: those with no rule, and those still unclear. */
export function untestedClauses(project: Project): string[] {
  return (latestConfirmed(project)?.model.readings ?? []).flatMap((reading) => {
    if (reading.status === 'no_rule') return [`Clause ${reading.clauseId} has no rule a computer can check.`];
    return reading.status === 'unclear' ? [`Clause ${reading.clauseId} is still unclear.`] : [];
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

/** Gives the facts of one issue: its title, clause, severity, status and how many test citizens it affects. */
function issueFact(issue: Issue): ReportFacts['issues'][number] {
  return {
    id: issue.id, title: issue.title, clauseId: issue.clauseId, severity: SEVERITY_WORDS[issue.severity],
    status: STATUS_WORDS[issue.status], peopleAffected: issue.witnessIds.length,
  };
}

/** Gives the facts of one retest: its change and the count of each kind of move, in the UI words. */
function retestFact(result: RetestResult): ReportFacts['retests'][number] {
  const counts = Object.fromEntries(TRANSITIONS.map((kind) => [TRANSITION_WORDS[kind], result.counts[kind]]));
  return { change: changeName(result), counts, newIssues: result.newIssueKeys.length };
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
  return {
    versions, ...runFacts(project), clausesNotTested: untestedClauses(project), issues: sortIssues(project.issues).map(issueFact),
    retests: project.retests.map(retestFact), dataSources: context.dataSources,
    approvals: signOffs(project).map((record) => record.what.replace(PRIVATE_ROW_ID, 'a person from your list')),
    limits: [...LIMITS],
  };
}
