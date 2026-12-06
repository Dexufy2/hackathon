import {
  estimateShareBelow,
  type Channel, type Issue, type PolicyModel, type Project, type ShareRange, type StateCode,
} from '@civic/core';
import { loadDataPack } from '../../services/dataPackService.js';

// The impact line of a blocking issue in public mode, built by code from DOSM income bins, never from an AI number:
// how many households of each picked state qualify on income, whom among them the issue blocks, and that the
// overlap hasn't been measured. It is left out when the policy has no single income limit or the data pack no bins.

export type ImpactWriter = (issue: Issue) => string | undefined;
interface IncomeLimit { op: '<' | '<='; value: number }
interface StateShare { name: string; share: ShareRange }

const BARRIER_WORDS: Record<Channel, string> = {
  app: 'use the app', counter: 'reach a counter', phone: 'use the phone line', agent: 'get an agent to act for them',
};
const ON_LIST = "This issue blocks those who also aren't on the recipient list.";
const SOME_BLOCKED = 'This issue blocks some of those households.';
const NOT_MEASURED = "How many that is hasn't been measured.";

/** Finds the one income limit the policy sets, such as < 4670, or null when it sets none or more than one. */
function findSingleIncomeLimit(model: PolicyModel): IncomeLimit | null {
  const conditions = model.rules.flatMap((rule) => (rule.kind === 'eligibility' ? rule.conditions : []));
  const income = conditions.flatMap((condition) => (condition.field === 'householdIncome' ? [condition] : []));
  const distinct = new Set(income.map((condition) => `${condition.op}${condition.value}`));
  const [first] = income;
  if (distinct.size !== 1 || !first || (first.op !== '<' && first.op !== '<=')) return null;
  return { op: first.op, value: first.value };
}

/** Looks up each picked state's share of households under the limit; a state with no income bins is left out. */
async function findStateShares(states: StateCode[], limit: IncomeLimit): Promise<StateShare[]> {
  const pack = await loadDataPack();
  if (!pack.ok) return [];
  return states.flatMap((code) => {
    const state = pack.data.states.find((candidate) => candidate.code === code);
    if (!state || state.incomePercentiles.length === 0) return [];
    return [{ name: state.name, share: estimateShareBelow(state.incomePercentiles, limit.value, limit.op) }];
  });
}

/** Says how many of a state's households qualify on income: "About 40%", or "Between 38% and 42%" when the ends differ. */
function describeShare({ name, share }: StateShare): string {
  const lower = Math.round(share.lowerPct);
  const upper = Math.round(share.upperPct);
  return `${lower === upper ? `About ${lower}%` : `Between ${lower}% and ${upper}%`} of ${name} households qualify on income.`;
}

/** Says whom among them the issue blocks, from the requirement in its key; any other requirement gets a general sentence. */
function describeBlock(issue: Issue, model: PolicyModel): string {
  const requirement = issue.key.slice(issue.clauseId.length + 1);
  if (requirement === 'on_recipient_list') return ON_LIST;
  const stepName = /^step:(.+):channel$/.exec(requirement)?.[1];
  const step = requirement === 'step:channel'
    ? model.rules.find((rule) => rule.kind === 'step' && rule.clauseId === issue.clauseId && rule.channels.length > 0)
    : model.rules.find((rule) => rule.kind === 'step' && rule.clauseId === issue.clauseId && rule.stepName === stepName);
  if (step?.kind !== 'step' || step.channels.length === 0) return SOME_BLOCKED;
  return `This issue blocks those who also can't ${step.channels.map((channel) => BARRIER_WORDS[channel]).join(' or ')}.`;
}

/** Builds the impact writer for a project: only public mode with one income limit and income bins writes anything,
 * and only for blocking (no_route) issues. */
export async function buildImpactWriter(project: Project): Promise<ImpactWriter> {
  const none: ImpactWriter = () => undefined;
  const model = project.versions.filter((version) => version.confirmedAt).at(-1)?.model;
  const population = project.population;
  if (!model || population?.mode !== 'public') return none;
  const limit = findSingleIncomeLimit(model);
  const shares = limit ? await findStateShares(population.states, limit) : [];
  if (shares.length === 0) return none;
  const qualify = shares.map(describeShare).join(' ');
  return (issue) => (issue.kind === 'no_route' ? `${qualify} ${describeBlock(issue, model)} ${NOT_MEASURED}` : undefined);
}
