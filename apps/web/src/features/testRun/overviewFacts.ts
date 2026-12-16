import { issuesSeenIn, issueTally, type IssueTally } from '@civic/core';
import type {
  AiCallResponse as AiCall, Citizen, Issue, Journey, Outcome, PolicyModel, PopulationImpact, ProjectResponse as Project, RunResponse as Run, StateCode, VulnerableGroupImpact,
} from '@civic/core';
import { stateNames } from '@constants/copy';

// The facts the completed overview is built from, each read straight off the saved run, its citizens, the issue
// register and the AI log: nothing here is estimated or made up for the screen. Overlapping vulnerable groups are
// ranked, never added together.

/** The AI calls a test run makes, by their logged purpose. */
export const RUN_PURPOSES = ['citizen simulation', 'test architect', 'citizen judgement'] as const;

/** The register's count of the issues a run saw (found = open + fixed), plus how many the policy rules confirm. */
export interface IssueSummary extends IssueTally { confirmed: number }

/** The issues a run's own version's test saw, including any a later version has since fixed. A run that tested no one
 * saw none, though the register may still hold an earlier run's. */
export function runIssues(issues: readonly Issue[], version: number, tested: boolean): Issue[] {
  return tested ? issuesSeenIn(issues, version) : [];
}

/** Counts issues the way every step counts them (issueTally), adding those confirmed by the policy rules. */
export function issueSummary(issues: readonly Issue[]): IssueSummary {
  return { ...issueTally(issues), confirmed: issues.filter((issue) => issue.type === 'confirmed').length };
}

/** The run's statistical estimate, only when it came from the 10,000-household microsimulation. */
export function modelledImpact(run: Run | undefined): PopulationImpact | undefined {
  return run?.populationImpact?.method === 'statistical_microsimulation' ? run.populationImpact : undefined;
}

/** Counts the run's simulated citizens by outcome: a count of scenarios, not a population estimate. */
export function sampleOutcomes(journeys: Journey[]): Record<Outcome, number> {
  const counts: Record<Outcome, number> = { route_open: 0, blocked: 0, excluded: 0, unknown: 0 };
  for (const journey of journeys) counts[journey.outcome] += 1;
  return counts;
}

/** Says whether a run tested anyone and every outcome came out Unclear, so it decided nothing. */
export function allJourneysUnclear(journeys: Journey[]): boolean {
  return journeys.length > 0 && journeys.every((journey) => journey.outcome === 'unknown');
}

/** How the executive summary reads: issues found, a run stopped early, a run that decided nothing, or clear. */
export type SummaryState = 'issues' | 'stopped' | 'undecided' | 'clear';

/** Picks the summary's state; issues come first, then a stopped run, then a run whose citizens all came out Unclear. */
export function summaryState(run: Pick<Run, 'status' | 'journeys'>, found: number): SummaryState {
  if (found > 0) return 'issues';
  if (run.status === 'incomplete') return 'stopped';
  return allJourneysUnclear(run.journeys) ? 'undecided' : 'clear';
}

/** The facts the app can't check, as named by the journeys left Unclear by them, each once in the order first seen. */
export function uncheckedFactsOf(journeys: Journey[]): string[] {
  const facts = journeys.flatMap((journey) => (journey.unknownCause?.kind === 'not_checkable' ? journey.unknownCause.unchecked ?? [] : []));
  return [...new Set(facts)];
}

/** Says whether an estimate decided no household: none can claim, is blocked or is not covered, and some are Unclear. */
export function allHouseholdsUnclear(impact: PopulationImpact): boolean {
  const { eligible, blocked, notCovered, unclear } = impact.overall;
  return eligible.sampleCount + blocked.sampleCount + notCovered.sampleCount === 0 && unclear.sampleCount > 0;
}

/** Ranks the vulnerable groups the estimate found anyone in by their blocked share, highest first; ties keep order. */
export function mostAffected(impact: PopulationImpact): VulnerableGroupImpact[] {
  return impact.vulnerableGroups
    .filter((group) => group.sampleSize > 0)
    .map((group, index) => ({ group, index }))
    .sort((a, b) => b.group.outcomes.blocked.pct - a.group.outcomes.blocked.pct || a.index - b.index)
    .map(({ group }) => group);
}

/** Joins place names as "Sabah", "Sabah and Sarawak" or "Sabah, Sarawak and Labuan". */
export function placesText(states: StateCode[]): string {
  const names = states.map((code) => stateNames[code] ?? code);
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** The regions the run covered: the estimate's states, else the citizens' own, else the saved population's. */
export function runStates(run: Run | undefined, citizenStates: StateCode[], project: Pick<Project, 'population'>): StateCode[] {
  if (run?.populationImpact?.statesIncluded.length) return run.populationImpact.statesIncluded;
  if (citizenStates.length > 0) return citizenStates;
  return project.population?.mode === 'public' ? project.population.states : [];
}

/** A requirement the reading could not turn into a checkable rule: clauses marked unclear that set no rule, and each
 * requirement the reading listed as not modelled. */
export interface UnmodelledClause { clauseId: string; summary: string }

/** Lists the requirements no outcome applies, because the reading set no rule for them or no fact can check them. */
export function unmodelledClauses(model: PolicyModel | undefined): UnmodelledClause[] {
  if (!model) return [];
  return model.readings.flatMap((reading) => [
    ...(reading.status === 'unclear' && reading.ruleIds.length === 0 ? [{ clauseId: reading.clauseId, summary: reading.plainSummary }] : []),
    ...(reading.notModelled ?? []).map((item) => ({ clauseId: reading.clauseId, summary: item })),
  ]);
}

/** Who a run tested, counted by where they came from: round 1's base profiles and each later round's additions. */
export interface CitizenMix { total: number; byRound: { round: number; count: number }[]; simulated: number; proposed: number }

/** Counts a run's citizens by round, how many the AI simulated (Bedrock notes) and how many it proposed. */
export function citizenMix(cases: { citizen: Citizen; journey: Journey }[]): CitizenMix {
  const rounds = new Map<number, number>();
  for (const { citizen } of cases) rounds.set(citizen.round, (rounds.get(citizen.round) ?? 0) + 1);
  return {
    total: cases.length,
    byRound: [...rounds].sort((a, b) => a[0] - b[0]).map(([round, count]) => ({ round, count })),
    simulated: cases.filter(({ journey }) => journey.simulation !== undefined).length,
    proposed: cases.filter(({ citizen }) => citizen.origin === 'architect').length,
  };
}

/** The AI calls made for one run: test-run purposes logged from its start until the next run started. */
export function runCalls(run: Run, project: Pick<Project, 'aiLog' | 'runs'>): AiCall[] {
  const start = Date.parse(run.startedAt);
  const next = project.runs.map((candidate) => Date.parse(candidate.startedAt)).filter((time) => time > start).sort((a, b) => a - b)[0];
  return project.aiLog
    .filter((call) => (RUN_PURPOSES as readonly string[]).includes(call.purpose))
    .filter((call) => {
      const at = Date.parse(call.at);
      return at >= start && (next === undefined || at < next);
    })
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** How the run stopped, for its notice: by the officer, by the AI budget, or for another reason. */
export function stopKind(reason: string | undefined): 'cancelled' | 'budget' | 'other' {
  if (!reason) return 'other';
  if (/^cancel/i.test(reason)) return 'cancelled';
  return /cost limit|budget/i.test(reason) ? 'budget' : 'other';
}
