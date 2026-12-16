import {
  confirmedModel, describeState, fail, findIncomeLimit, ok, selectRelevantDomains,
  type DataPack, type IncomeLimit, type PolicyDomain, type Result, type StateCode, type StateData, type StateEvidence,
} from '@civic/core';
import { DATA_UNAVAILABLE, loadDataPack } from '../../services/dataPackService.js';
import { loadProject, updateProject } from '../../services/projectStore.js';

// Public population: the officer picks states, and each comes back with its DOSM evidence: households, the
// share under the confirmed income limit, internet access, sources, and what the data can't tell. The evidence
// itself is worked out in @civic/core, which the web also uses to show any place the officer points at.

export interface PublicEvidence {
  incomeLimit: IncomeLimit | null;
  states: StateEvidence[];
  relevantDomains: PolicyDomain[];
}

const NOT_CONFIRMED = 'Confirm the policy reading first.';

/** Picks the data pack's figures for each state, in the order given. */
function pickStates(pack: DataPack, codes: StateCode[]): Result<StateData[]> {
  const picked: StateData[] = [];
  for (const code of codes) {
    const state = pack.states.find((candidate) => candidate.code === code);
    if (!state) {
      console.error(`[civic-zero] The data pack has no figures for ${code}. Rebuild it with npm run datapack.`);
      return fail(DATA_UNAVAILABLE, 'invalid_data');
    }
    picked.push(state);
  }
  return ok(picked);
}

/** Saves the picked states as the project's public population and returns each state's evidence. */
export async function choosePublicStates(projectId: string, codes: StateCode[]): Promise<Result<PublicEvidence>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const model = confirmedModel(loaded.data.versions);
  if (!model) return fail(NOT_CONFIRMED, 'conflict');
  const pack = await loadDataPack();
  if (!pack.ok) return pack;
  const states = pickStates(pack.data, codes);
  if (!states.ok) return states;
  const saved = await updateProject(projectId, (project) => ok({ ...project, population: { mode: 'public', states: codes } }));
  if (!saved.ok) return saved;
  const incomeLimit = findIncomeLimit(model);
  const relevantDomains = selectRelevantDomains(model);
  return ok({
    incomeLimit,
    relevantDomains,
    states: states.data.map((state) => describeState(state, incomeLimit, relevantDomains)),
  });
}
