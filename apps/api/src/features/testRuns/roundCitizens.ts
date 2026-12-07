import {
  StateCodeSchema, buildFactorCatalogue, casesToCitizens, fail, generatePairwise, generateStratifiedCitizens, levelOf, ok,
  rowsToCitizens,
  type Citizen, type DataPack, type Fact, type Factor, type FactKey, type FactorKey, type PolicyModel, type PolicyVersion,
  type Population, type Project, type Result, type StateCode,
} from '@civic/core';
import type { ProposedCitizen } from '../../services/ai/testArchitect.js';
import { loadDataPack } from '../../services/dataPackService.js';
import { loadRows } from '../../services/uploadStore.js';

// Who each round tests. Round 1 is built by code: 100 seeded OpenDOSM stratified citizens for a public population
// (falling back to pairwise only if the data pack is unavailable), or the officer's own rows for a private one.
// Rounds 2 and 3, and a discovery round after an edit, turn the AI's proposed levels into citizens through the same
// citizen factory, so every fact's value and source is set by code, and never 'data'.

export interface RunPlan {
  projectId: string;
  mode: Population['mode'];
  model: PolicyModel;
  version: number;
  states: StateCode[];
  factors: Factor[];
  firstCitizens: Citizen[];
  dataPack?: DataPack;
}
export interface CitizenIds { round: number; idPrefix: string; first?: number }
interface Ready { version: PolicyVersion; population: Population }

const NOT_CONFIRMED = 'Confirm the policy reading first.';
const NO_POPULATION = 'Choose who to test first.';

/** Checks a project can be tested: it needs a confirmed reading and a population. Gives the latest confirmed version. */
export function checkReady(project: Project): Result<Ready> {
  const version = project.versions.filter((v) => v.confirmedAt).at(-1);
  if (!version) return fail(NOT_CONFIRMED, 'conflict');
  return project.population ? ok({ version, population: project.population }) : fail(NO_POPULATION, 'conflict');
}

/** Names round 1 citizens after the one picked state, as in CZ-SWK-0001, or plain CZ when several are picked. */
function idPrefixFor(states: StateCode[]): string {
  return states.length === 1 ? `CZ-${states[0]}` : 'CZ';
}

/** Builds round 1 for a public population: a small set covering every pair of factor levels at least once. */
function pairwiseCitizens(model: PolicyModel, version: number, states: StateCode[]): Citizen[] {
  const cases = generatePairwise(buildFactorCatalogue(model, states));
  return casesToCitizens(cases, model, { round: 1, version, idPrefix: idPrefixFor(states), states });
}

/** Reads round 1 for a private population: the officer's stored rows, read with the saved column mapping. */
async function rowCitizens(projectId: string, mapping: Record<string, FactKey>, version: number): Promise<Result<Citizen[]>> {
  const upload = await loadRows(projectId);
  if (!upload.ok) return upload;
  const { citizens } = rowsToCitizens(upload.data.rows, upload.data.headers, mapping);
  return ok(citizens.map((citizen) => ({ ...citizen, createdInVersion: version })));
}

/** Lists the states found in citizens' state facts, each once, in first-seen order. */
function statesIn(model: PolicyModel, citizens: Citizen[]): StateCode[] {
  const found = citizens.map((citizen) => StateCodeSchema.safeParse(levelOf('state', model, citizen)));
  return [...new Set(found.flatMap((state) => (state.success ? [state.data] : [])))];
}

/** Plans a run: the latest confirmed version, round 1's citizens, and the states and factors coverage is measured on. */
export async function planRun(project: Project): Promise<Result<RunPlan>> {
  const ready = checkReady(project);
  if (!ready.ok) return ready;
  const { version: { model, number: version }, population } = ready.data;
  if (population.mode === 'public') {
    const pack = await loadDataPack();
    const firstCitizens = pack.ok
      ? generateStratifiedCitizens({
        dataPack: pack.data,
        states: population.states,
        seed: project.id,
        version,
        count: 100,
        round: 1,
        idPrefix: idPrefixFor(population.states),
      })
      : pairwiseCitizens(model, version, population.states);
    return ok({
      projectId: project.id,
      mode: 'public',
      model,
      version,
      states: population.states,
      factors: buildFactorCatalogue(model, population.states),
      firstCitizens,
      ...(pack.ok ? { dataPack: pack.data } : {}),
    });
  }
  const first = await rowCitizens(project.id, population.mapping, version);
  if (!first.ok) return first;
  const states = statesIn(model, first.data);
  return ok({
    projectId: project.id,
    mode: 'private',
    model,
    version,
    states,
    factors: buildFactorCatalogue(model, states),
    firstCitizens: first.data,
  });
}

/** Marks a fact assumed where code would mark it from data: a person the AI proposed is never from data. */
function neverFromData(fact: Fact): Fact {
  return fact.source === 'data' ? { ...fact, source: 'assumed' } : fact;
}

/** Gives a factory-built citizen the AI's name and story, the architect's origin, and no fact from data. */
function asProposed(citizen: Citizen, proposal: ProposedCitizen): Citizen {
  return { ...citizen, name: proposal.name, story: proposal.story, origin: 'architect', facts: citizen.facts.map(neverFromData) };
}

/** Turns the AI's proposals into citizens numbered from ids.first (default 1), as in CZ-R2-0001; only levels set facts. */
export function proposalsToCitizens(proposals: ProposedCitizen[], plan: RunPlan, ids: CitizenIds): Citizen[] {
  // Rows hold only the factors the AI chose levels for, as pairwise rows hold only the factors in play.
  const cases = proposals.map((proposal) => proposal.levels as Record<FactorKey, string>);
  const { round, idPrefix, first = 1 } = ids;
  const built = casesToCitizens(cases, plan.model, { round, version: plan.version, idPrefix, states: plan.states });
  return proposals.flatMap((proposal, i) => {
    const citizen = built[i];
    return citizen ? [{ ...asProposed(citizen, proposal), id: `${idPrefix}-${String(first + i).padStart(4, '0')}` }] : [];
  });
}

/** Plans a discovery round on a confirmed version: the states and factors the suite is measured on, and no round 1. */
export function planDiscovery(project: Project, version: PolicyVersion): RunPlan {
  const { model, number } = version;
  const mode: Population['mode'] = project.population?.mode ?? 'public';
  const states = project.population?.mode === 'public' ? project.population.states : statesIn(model, project.suite);
  return { projectId: project.id, mode, model, version: number, states, factors: buildFactorCatalogue(model, states), firstCitizens: [] };
}

/** Counts the citizens tested so far by their factor levels, as in "3 × incomeBand below, appAccess usable". */
export function summariseLevels(plan: RunPlan, citizens: Citizen[]): string[] {
  const counts = new Map<string, number>();
  for (const citizen of citizens) {
    const line = plan.factors.map((factor) => `${factor.key} ${levelOf(factor.key, plan.model, citizen) ?? 'not known'}`).join(', ');
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  return [...counts].map(([line, count]) => `${count} × ${line}`);
}
