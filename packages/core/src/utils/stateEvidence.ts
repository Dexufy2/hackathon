import type { StateCode } from '../types/citizen.js';
import type { StateData } from '../types/dataPack.js';
import type { PolicyModel } from '../types/policy.js';
import type { PolicyVersion } from '../types/project.js';
import { estimateHouseholds, estimateShareBelow, type HouseholdRange, type ShareRange } from './impactEstimate.js';
import { extractStateIndicators, type PolicyDomain, type StateIndicator } from './policyDomains.js';

// A state's DOSM evidence for the Population step: its households, the share under the confirmed reading's income
// limit, internet access, sources, and what the data can't tell. The API answers PUT /population/public with it and
// the web shows it for any place the officer points at, so both read it from here.

export interface IncomeLimit { op: '<' | '<='; value: number }

export interface StateEvidence {
  code: StateCode; name: string;
  households: { year: number; count: number } | null;
  shareBelow: ShareRange | null;
  householdsBelow: HouseholdRange | null;
  internetAccessPct: { year: number; value: number } | null;
  sources: string[];
  unknowns: string[];
  domains?: PolicyDomain[];
  indicators?: StateIndicator[];
}

/** What the figures can't tell, in the words the officer reads; noIncomeLimit is added when the policy sets no limit. */
export const EVIDENCE_UNKNOWNS = {
  appUse: 'How many of these households can use the app',
  counterDistance: 'How far people live from a counter',
  noIncomeLimit: 'The policy sets no income limit',
} as const;

/** Finds the model of the latest confirmed version, or null when no reading is confirmed yet. */
export function confirmedModel(versions: readonly PolicyVersion[]): PolicyModel | null {
  return versions.filter((version) => version.confirmedAt).at(-1)?.model ?? null;
}

/** Finds the first eligibility condition that caps household income, such as < 4670, or null when none does. */
export function findIncomeLimit(model: PolicyModel): IncomeLimit | null {
  // A model is never missing its rules once the API has checked it, but a screen given a partial one must not fail.
  const rules = (model.rules as PolicyModel['rules'] | undefined) ?? [];
  const conditions = rules.flatMap((rule) => (rule.kind === 'eligibility' ? rule.conditions : []));
  for (const condition of conditions) {
    if (condition.field === 'householdIncome' && (condition.op === '<' || condition.op === '<=')) return { op: condition.op, value: condition.value };
  }
  return null;
}

/** Describes one state: its households, the share under the limit, internet access, sources and what is unknown. */
export function describeState(
  state: StateData,
  limit: IncomeLimit | null,
  domains?: readonly PolicyDomain[],
): StateEvidence {
  const { appUse, counterDistance, noIncomeLimit } = EVIDENCE_UNKNOWNS;
  const shareBelow = limit ? estimateShareBelow(state.incomePercentiles, limit.value, limit.op) : null;
  const evidence: StateEvidence = {
    code: state.code,
    name: state.name,
    households: state.households ?? null,
    shareBelow,
    householdsBelow: shareBelow ? estimateHouseholds(state, shareBelow) : null,
    internetAccessPct: state.internetAccessPct ?? null,
    sources: state.sources,
    unknowns: limit ? [appUse, counterDistance] : [appUse, counterDistance, noIncomeLimit],
  };
  if (domains && state.domains) {
    evidence.domains = [...domains];
    evidence.indicators = extractStateIndicators(state, domains);
  }
  return evidence;
}
