import { z } from 'zod';
import {
  compareVersions, computeImpactDelta, fail, groupIssues, ok, runJourney, runStatisticalMicrosimulation,
  type ChangeDecision, type Citizen, type DataPack, type Journey, type PolicyVersion, type Project, type Result, type RetestResult,
} from '@civic/core';
import { loadDataPack } from '../../services/dataPackService.js';
import { updateProject } from '../../services/projectStore.js';

// Retests and the officer's decisions on them. A retest never calls the AI: it replays the saved suite through runJourney
// on two versions, compares them, and regroups the confirmed issues. "Needs your judgement" issues pass through as they
// are. Each write goes through updateProject, so it applies to the project as it is then.

export type DecisionInput = Omit<ChangeDecision, 'at'>;
interface VersionPair { from: PolicyVersion; to: PolicyVersion }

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

/** Replays the whole suite on both versions, compares them, regroups the issues on the newer one and keeps the result. */
function applyRetest(project: Project, toVersion: number, dataPack?: DataPack): Result<Project> {
  const pair = findPair(project, toVersion);
  if (!pair.ok) return pair;
  if (project.suite.length === 0) return fail(NO_SUITE, 'conflict');
  const { from, to } = pair.data;
  const before = replaySuite(project.suite, from);
  const after = replaySuite(project.suite, to);
  const compared = compareVersions({ before, after, intents: to.intent ?? [] });
  let result: RetestResult = compared;
  if (project.population?.mode === 'public' && dataPack) {
    const microsimSeed = `${project.id}:microsim`;
    const beforeImpact = runStatisticalMicrosimulation({
      model: from.model,
      dataPack,
      states: project.population.states,
      seed: microsimSeed,
      version: from.number,
    });
    const afterImpact = runStatisticalMicrosimulation({
      model: to.model,
      dataPack,
      states: project.population.states,
      seed: microsimSeed,
      version: to.number,
    });
    if (beforeImpact && afterImpact) {
      result = {
        ...compared,
        impactDelta: computeImpactDelta(beforeImpact, afterImpact, from.number, to.number),
      };
    }
  }
  // Judgement issues pass through groupIssues untouched; only a full test run regroups them.
  const issues = groupIssues({ journeys: after, model: to.model, version: to.number, previous: project.issues });
  return ok({ ...project, issues, retests: [...project.retests, result] });
}

/** Retests the latest confirmed version against the one before it, with no AI call, and appends the result. */
export async function retest(projectId: string, toVersion: number): Promise<Result<RetestResult>> {
  const pack = await loadDataPack();
  const dataPack = pack.ok ? pack.data : undefined;
  const saved = await updateProject(projectId, (project) => applyRetest(project, toVersion, dataPack));
  if (!saved.ok) return saved;
  const result = saved.data.retests.at(-1);
  return result ? ok(result) : fail(RETEST_GONE, 'not_found');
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
