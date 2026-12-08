import { z } from 'zod';
import {
  applyIssueOutcomes, compareVersions, computeImpactDelta, fail, groupIssues, ok, resolveIssueOutcomes, runJourney,
  runStatisticalMicrosimulation,
  type ChangeDecision, type Citizen, type DataPack, type Issue, type Journey, type PolicyVersion, type PopulationImpact,
  type Project, type Result, type RetestResult, type VersionImpact,
} from '@civic/core';
import { loadDataPack } from '../../services/dataPackService.js';
import { loadProject, updateProject } from '../../services/projectStore.js';

// Retests and the officer's decisions on them. A retest never calls the AI: it replays the saved suite (every citizen
// of every test round) through runJourney on two versions, compares them, regroups the confirmed issues and gives each
// issue an evidence-based verdict, marking the ones whose barrier is gone as fixed. In public mode it also models the
// baseline, the version before and the retested version on the same 10,000 synthetic households (one seed, one set
// of weights), so a difference comes from the policy change, not from sampling. "Needs your judgement" issues pass
// through as they are. Each write goes through updateProject, so it applies to the project as it is then.

export type DecisionInput = Omit<ChangeDecision, 'at'>;
interface VersionPair { from: PolicyVersion; to: PolicyVersion }

/** The stages of a retest, in order, as the approval job reports them. */
export type RetestStage = 'replay' | 'issues' | 'regressions' | 'impact';
/** Called as each stage starts; awaited, so a job can stream the stage before the work goes on. */
export type StageHook = (stage: RetestStage) => void | Promise<void>;

/** A retest worked out on one reading of the project, ready to be saved onto it. */
interface ComputedRetest { result: RetestResult; issues: Issue[] }

const CONFIRM_NEW = 'Confirm the new reading first.';
const NOT_LATEST = 'Retest the latest confirmed version.';
const NO_SUITE = 'Run the tests first.';
const RETEST_GONE = 'This retest no longer exists.';
const NO_DECISION = 'Only a side effect or an intended change needs a decision.';
const PICK_DECISION = 'Choose "This is intended" or "Undo this change" for one person.';
const NEEDS_DECISION: readonly string[] = ['side_effect', 'intended_change'];

const DecisionSchema = z.object({ citizenId: z.string().min(1), decision: z.enum(['approve', 'reject']) });

/** Finds the two versions a retest compares: toVersion, the latest confirmed version and at least 2, and the one before. */
function findPair(project: Project, toVersion: number): Result<VersionPair> {
  const to = project.versions.find((version) => version.number === toVersion);
  if (!to?.confirmedAt) return fail(CONFIRM_NEW, 'conflict');
  // An older version would regroup the issues on outdated rules and let mark-fixed pass on them.
  if (project.versions.filter((version) => version.confirmedAt).at(-1) !== to) return fail(NOT_LATEST, 'conflict');
  const from = project.versions.find((version) => version.number === toVersion - 1);
  return from ? ok({ from, to }) : fail(CONFIRM_NEW, 'conflict');
}

/** Walks every citizen of the suite through one version with runJourney. */
function replaySuite(suite: Citizen[], version: PolicyVersion): Journey[] {
  return suite.map((citizen) => runJourney(version.model, version.number, citizen));
}

/** Models one version on the project's fixed synthetic population: the same seed gives the same households and weights. */
function modelVersion(project: Project, version: PolicyVersion, dataPack: DataPack): PopulationImpact | null {
  if (project.population?.mode !== 'public') return null;
  return runStatisticalMicrosimulation({
    model: version.model, dataPack, states: project.population.states, seed: `${project.id}:microsim`, version: version.number,
  });
}

/** Models the baseline (the first confirmed version), the version before and the retested version, reusing equal ones. */
function modelImpacts(project: Project, pair: VersionPair, dataPack?: DataPack): Pick<RetestResult, 'impactDelta' | 'impacts'> {
  if (!dataPack || project.population?.mode !== 'public') return {};
  const baselineVersion = project.versions.find((version) => version.confirmedAt) ?? pair.from;
  const before = modelVersion(project, pair.from, dataPack);
  const after = modelVersion(project, pair.to, dataPack);
  if (!before || !after) return {};
  const baseline = baselineVersion.number === pair.from.number ? before : modelVersion(project, baselineVersion, dataPack);
  const at = (version: PolicyVersion, impact: PopulationImpact): VersionImpact => ({ version: version.number, impact });
  return {
    impactDelta: computeImpactDelta(before, after, pair.from.number, pair.to.number),
    ...(baseline ? { impacts: { baseline: at(baselineVersion, baseline), before: at(pair.from, before), after: at(pair.to, after) } } : {}),
  };
}

/** Lets a job's progress event reach its listeners before the next stage's work starts. */
function nextTick(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** Works out a retest on one reading of the project, stage by stage, without saving anything. */
async function computeRetest(project: Project, toVersion: number, dataPack?: DataPack, onStage?: StageHook): Promise<Result<ComputedRetest>> {
  const pair = findPair(project, toVersion);
  if (!pair.ok) return pair;
  if (project.suite.length === 0) return fail(NO_SUITE, 'conflict');
  const { from, to } = pair.data;
  await onStage?.('replay');
  const before = replaySuite(project.suite, from);
  const after = replaySuite(project.suite, to);
  const compared = compareVersions({ before, after, intents: to.intent ?? [] });
  await onStage?.('issues');
  // Judgement issues pass through groupIssues untouched; only a full test run regroups them.
  const regrouped = groupIssues({ journeys: after, model: to.model, version: to.number, previous: project.issues });
  const issueOutcomes = resolveIssueOutcomes({ issues: regrouped, previous: project.issues, result: compared, model: to.model });
  await onStage?.('regressions');
  const issues = applyIssueOutcomes(regrouped, issueOutcomes, to.number);
  await onStage?.('impact');
  if (onStage) await nextTick();
  const result: RetestResult = { ...compared, issueOutcomes, ...modelImpacts(project, pair.data, dataPack) };
  return ok({ result, issues });
}

/** Saves a computed retest when it was worked out on the project as it still is; otherwise the retest is refused. */
function saveComputed(project: Project, basis: Project, toVersion: number, computed: ComputedRetest): Result<Project> {
  const pair = findPair(project, toVersion);
  if (!pair.ok) return pair;
  const unchanged = JSON.stringify(project.issues) === JSON.stringify(basis.issues) && project.suite.length === basis.suite.length
    && JSON.stringify(pair.data.to.model) === JSON.stringify(basis.versions.find((v) => v.number === toVersion)?.model);
  if (!unchanged) return fail('The project changed while it was being retested. Retest it again.', 'conflict');
  return ok({ ...project, issues: computed.issues, retests: [...project.retests, computed.result] });
}

/** Retests a version, reporting each stage through onStage, and saves the result; the AI is never called. */
export async function retestInStages(projectId: string, toVersion: number, onStage?: StageHook): Promise<Result<RetestResult>> {
  const [loaded, pack] = await Promise.all([loadProject(projectId), loadDataPack()]);
  if (!loaded.ok) return loaded;
  const computed = await computeRetest(loaded.data, toVersion, pack.ok ? pack.data : undefined, onStage);
  if (!computed.ok) return computed;
  const saved = await updateProject(projectId, (project) => saveComputed(project, loaded.data, toVersion, computed.data));
  if (!saved.ok) return saved;
  const result = saved.data.retests.at(-1);
  return result ? ok(result) : fail(RETEST_GONE, 'not_found');
}

/** Retests the latest confirmed version against the one before it, with no AI call, and appends the result. */
export async function retest(projectId: string, toVersion: number): Promise<Result<RetestResult>> {
  return retestInStages(projectId, toVersion);
}

/** Reads the officer's decision from a request body: one person, and approve or reject. */
export function readDecision(body: unknown): Result<DecisionInput> {
  const parsed = DecisionSchema.safeParse(body);
  return parsed.success ? ok(parsed.data) : fail(PICK_DECISION, 'invalid_input');
}

/** Writes the approvals line for a decision, as in "Marked the change for CZ-003 (V1 to V2) as intended". */
function approvalLine(result: RetestResult, input: DecisionInput): string {
  const change = `the change for ${input.citizenId} (V${result.fromVersion} to V${result.toVersion})`;
  return input.decision === 'approve' ? `Marked ${change} as intended` : `Asked to undo ${change}`;
}

/** Records a decision on one side effect or intended change, replacing any earlier one for that person, and logs it. */
function applyDecision(project: Project, index: number, input: DecisionInput): Result<Project> {
  const result = project.retests[index];
  if (!result) return fail(RETEST_GONE, 'not_found');
  const transition = result.transitions.find((candidate) => candidate.citizenId === input.citizenId);
  if (!transition || !NEEDS_DECISION.includes(transition.kind)) return fail(NO_DECISION, 'invalid_input');
  const at = new Date().toISOString();
  const others = (result.decisions ?? []).filter((decision) => decision.citizenId !== input.citizenId);
  result.decisions = [...others, { ...input, at }];
  project.approvals.push({ at, what: approvalLine(result, input) });
  return ok(project);
}

/** Saves the officer's decision on one change of a retest and gives the retest as saved. */
export async function decideChange(projectId: string, index: number, input: DecisionInput): Promise<Result<RetestResult>> {
  const saved = await updateProject(projectId, (project) => applyDecision(project, index, input));
  if (!saved.ok) return saved;
  const result = saved.data.retests[index];
  return result ? ok(result) : fail(RETEST_GONE, 'not_found');
}
