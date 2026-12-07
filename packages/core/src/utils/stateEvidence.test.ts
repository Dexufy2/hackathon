import { describe, expect, it } from 'vitest';
import type { StateData } from '../types/dataPack.js';
import type { PolicyModel } from '../types/policy.js';
import type { PolicyVersion } from '../types/project.js';
import { fixtureModel } from './testFixtures.js';
import { confirmedModel, describeState, EVIDENCE_UNKNOWNS, findIncomeLimit } from './stateEvidence.js';

/** A state whose 100 income bins rise by RM100 a step, from RM0 to RM10,000 and up. */
function state(extra: Partial<StateData> = {}): StateData {
  const incomePercentiles = Array.from({ length: 100 }, (_, index) => ({ p: index + 1, min: index * 100, max: index === 99 ? null : (index + 1) * 100 }));
  return { code: 'SWK', name: 'Sarawak', region: 'east', incomeYear: 2024, incomePercentiles, sources: ['dosm'], ...extra };
}

/** A policy version holding the given model, confirmed or not. */
function version(number: number, model: PolicyModel, confirmed: boolean): PolicyVersion {
  return { number, model, editedClauseIds: [], ...(confirmed ? { confirmedAt: '2026-12-06T09:00:00.000Z' } : {}) };
}

describe('confirmedModel', () => {
  it('takes the latest confirmed version, skipping a newer one not yet confirmed', () => {
    const first = fixtureModel(['app']);
    const second = fixtureModel(['counter']);
    expect(confirmedModel([version(1, first, true), version(2, second, false)])).toBe(first);
    expect(confirmedModel([version(1, first, true), version(2, second, true)])).toBe(second);
    expect(confirmedModel([version(1, first, false)])).toBeNull();
  });
});

describe('findIncomeLimit', () => {
  it('finds the eligibility condition that caps household income, or null when there is none', () => {
    expect(findIncomeLimit(fixtureModel(['app']))).toEqual({ op: '<', value: 4670 });
    expect(findIncomeLimit({ ...fixtureModel(['app']), rules: [] })).toBeNull();
    expect(findIncomeLimit({} as PolicyModel)).toBeNull();
  });
});

describe('describeState', () => {
  it('gives households, the share under the limit, internet access, sources and the two unknowns', () => {
    const evidence = describeState(state({ households: { year: 2024, count: 1000 }, internetAccessPct: { year: 2025, value: 91.7 } }), { op: '<', value: 4650 });
    expect(evidence).toEqual({
      code: 'SWK', name: 'Sarawak',
      households: { year: 2024, count: 1000 },
      shareBelow: { lowerPct: 46, upperPct: 47 },
      householdsBelow: { lower: 460, upper: 470 },
      internetAccessPct: { year: 2025, value: 91.7 },
      sources: ['dosm'],
      unknowns: [EVIDENCE_UNKNOWNS.appUse, EVIDENCE_UNKNOWNS.counterDistance],
    });
  });

  it('leaves out what the data pack lacks, and says when the policy sets no income limit', () => {
    expect(describeState(state(), null)).toMatchObject({
      households: null, shareBelow: null, householdsBelow: null, internetAccessPct: null,
      unknowns: ['How many of these households can use the app', 'How far people live from a counter', 'The policy sets no income limit'],
    });
  });

  it('populates domains and indicators when domains are requested and state.domains is present', () => {
    const enriched = state({
      households: { year: 2024, count: 1000 },
      internetAccessPct: { year: 2025, value: 91.7 },
      sources: ['https://open.dosm.gov.my/data-catalogue/hh_access_internet (2025)'],
      domains: {
        income: {
          year: 2024,
          source: 'https://open.dosm.gov.my/data-catalogue/hies_state',
          meanMonthlyRm: 7000,
          medianMonthlyRm: 5200,
          expenditureMeanMonthlyRm: 4100,
          gini: 0.38,
        },
      },
    });
    const evidence = describeState(enriched, { op: '<', value: 4650 }, ['income_poverty', 'digital']);
    expect(evidence.domains).toEqual(['income_poverty', 'digital']);
    expect(evidence.indicators?.map((ind) => ind.key)).toEqual([
      'income_median', 'income_mean', 'expenditure_mean', 'gini', 'internet_access',
    ]);
  });

  it('omits domains and indicators when state.domains is absent even if domains are passed', () => {
    const evidence = describeState(state(), null, ['income_poverty', 'demographics']);
    expect(evidence.domains).toBeUndefined();
    expect(evidence.indicators).toBeUndefined();
  });
});
