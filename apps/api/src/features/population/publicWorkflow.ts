import {
  estimateHouseholds, estimateShareBelow, fail, ok,
  type DataPack, type HouseholdRange, type PolicyModel, type Project, type Result, type ShareRange, type StateCode, type StateData,
} from '@civic/core';
import { loadDataPack } from '../../services/dataPackService.js';
import { loadProject, updateProject } from '../../services/projectStore.js';

// Public population: the officer picks states, and each comes back with its DOSM evidence: households, the
// share under the confirmed income limit, internet access, sources, and what the data can't tell.

export interface IncomeLimit { op: '<' | '<='; value: number }
export interface StateEvidence {
  code: StateCode; name: string;
  households: { year: number; count: number } | null;
  shareBelow: ShareRange | null;
  householdsBelow: HouseholdRange | null;
  internetAccessPct: { year: number; value: number } | null;
  sources: string[];
  unknowns: string[];
}
export interface PublicEvidence { incomeLimit: IncomeLimit | null; states: StateEvidence[] }

const NOT_CONFIRMED = 'Confirm the policy reading first.';
const ALWAYS_UNKNOWN = ['How many of these households can use the app', 'How far people live from a counter'];
const NO_LIMIT = 'The policy sets no income limit';

/** Finds the model of the latest confirmed version, or asks for a confirmed reading first. */
function confirmedModel(project: Project): Result<PolicyModel> {
  const confirmed = project.versions.filter((version) => version.confirmedAt).at(-1);
  return confirmed ? ok(confirmed.model) : fail(NOT_CONFIRMED, 'conflict');
}

/** Finds the first eligibility condition that caps household income, such as < 4670, or null when none does. */
function findIncomeLimit(model: PolicyModel): IncomeLimit | null {
  const conditions = model.rules.flatMap((rule) => (rule.kind === 'eligibility' ? rule.conditions : []));
  for (const condition of conditions) {
    if (condition.field === 'householdIncome' && (condition.op === '<' || condition.op === '<=')) return { op: condition.op, value: condition.value };
  }
  return null;
}

/** Picks the data pack's figures for each state, in the order given. */
function pickStates(pack: DataPack, codes: StateCode[]): Result<StateData[]> {
  const picked: StateData[] = [];
  for (const code of codes) {
    const state = pack.states.find((candidate) => candidate.code === code);
    if (!state) return fail(`The data pack has no figures for ${code}. Rebuild it with npm run datapack.`, 'invalid_data');
    picked.push(state);
  }
  return ok(picked);
}

/** Describes one state: its households, the share under the limit, internet access, sources and what is unknown. */
function describeState(state: StateData, limit: IncomeLimit | null): StateEvidence {
  const shareBelow = limit ? estimateShareBelow(state.incomePercentiles, limit.value, limit.op) : null;
  return {
    code: state.code,
    name: state.name,
    households: state.households ?? null,
    shareBelow,
    householdsBelow: shareBelow ? estimateHouseholds(state, shareBelow) : null,
    internetAccessPct: state.internetAccessPct ?? null,
    sources: state.sources,
    unknowns: limit ? [...ALWAYS_UNKNOWN] : [...ALWAYS_UNKNOWN, NO_LIMIT],
  };
}

/** Saves the picked states as the project's public population and returns each state's evidence. */
export async function choosePublicStates(projectId: string, codes: StateCode[]): Promise<Result<PublicEvidence>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const model = confirmedModel(loaded.data);
  if (!model.ok) return model;
  const pack = await loadDataPack();
  if (!pack.ok) return pack;
  const states = pickStates(pack.data, codes);
  if (!states.ok) return states;
  const saved = await updateProject(projectId, (project) => ok({ ...project, population: { mode: 'public', states: codes } }));
  if (!saved.ok) return saved;
  const incomeLimit = findIncomeLimit(model.data);
  return ok({ incomeLimit, states: states.data.map((state) => describeState(state, incomeLimit)) });
}
