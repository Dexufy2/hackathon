import { describe, expect, it } from 'vitest';
import type { DataPack, PolicyVersion, StateData } from '@civic/core';
import { evidenceByPlace, figureSource, incomeLimitOf } from './placeEvidence';

const SOURCES = [
  'https://open.dosm.gov.my/data-catalogue/hies_state_percentile (2024)',
  'https://open.dosm.gov.my/data-catalogue/hh_profile_state (2024)',
  'https://open.dosm.gov.my/data-catalogue/hh_access_internet (2025)',
];

/** A place whose 100 income bins rise by RM100 a step, from RM0 to RM10,000 and up. */
function place(code: StateData['code'], extra: Partial<StateData> = {}): StateData {
  const incomePercentiles = Array.from({ length: 100 }, (_, index) => ({ p: index + 1, min: index * 100, max: index === 99 ? null : (index + 1) * 100 }));
  return { code, name: code, region: 'east', incomeYear: 2024, incomePercentiles, sources: SOURCES, ...extra };
}

/** A policy version whose eligibility rule caps household income, confirmed or not. */
function version(number: number, value: number, confirmed: boolean): PolicyVersion {
  const rule = { id: 'r1', clauseId: 'c3', quote: '', source: 'document' as const, kind: 'eligibility' as const, category: 'a', conditions: [{ field: 'householdIncome' as const, op: '<' as const, value }] };
  return { number, editedClauseIds: [], confirmedAt: confirmed ? '2026-12-06T09:00:00.000Z' : undefined, model: { rules: [rule] } as unknown as PolicyVersion['model'] };
}

describe('placeEvidence', () => {
  it('takes the income line from the latest confirmed reading only', () => {
    expect(incomeLimitOf([version(1, 4670, true), version(2, 5000, false)])).toEqual({ op: '<', value: 4670 });
    expect(incomeLimitOf([version(1, 4670, true), version(2, 5000, true)])).toEqual({ op: '<', value: 5000 });
    expect(incomeLimitOf([])).toBeNull();
  });

  it('works out each place\'s figures as the API does: households, the share under the line, internet, and the unknowns', () => {
    const pack = {
      builtAt: '', national: {} as DataPack['national'],
      states: [place('SWK', { households: { year: 2024, count: 1000 }, internetAccessPct: { year: 2025, value: 91.7 } }), place('LBN')],
    } as DataPack;
    const byPlace = evidenceByPlace(pack, { op: '<', value: 4650 });
    expect(byPlace.SWK).toMatchObject({
      code: 'SWK', incomeYear: 2024,
      households: { year: 2024, count: 1000 },
      shareBelow: { lowerPct: 46, upperPct: 47 },
      householdsBelow: { lower: 460, upper: 470 },
      internetAccessPct: { year: 2025, value: 91.7 },
      unknowns: ['How many of these households can use the app', 'How far people live from a counter'],
    });
    expect(byPlace.LBN).toMatchObject({ households: null, householdsBelow: null, internetAccessPct: null });
    expect(evidenceByPlace(pack, null).SWK).toMatchObject({ shareBelow: null, unknowns: expect.arrayContaining(['The policy sets no income limit']) });
  });

  it('pairs each figure with its own DOSM source and year', () => {
    expect(figureSource(SOURCES, 'households')).toEqual({ name: 'DOSM household profile', url: 'https://open.dosm.gov.my/data-catalogue/hh_profile_state', year: 2024 });
    expect(figureSource(SOURCES, 'internet')).toMatchObject({ name: 'DOSM household internet access', year: 2025 });
    expect(figureSource(SOURCES, 'income')).toMatchObject({ name: 'DOSM household income survey' });
    expect(figureSource(['A survey we ran'], 'income')).toBeNull();
  });

  it('populates dynamic domain indicators for matching policy models and stays clean on legacy states', () => {
    const swkDomains: StateData['domains'] = {
      poverty: {
        absolutePct: 9.8,
        hardcorePct: 1.1,
        relativePct: 15.2,
        year: 2022,
        source: 'https://open.dosm.gov.my/data-catalogue/hh_poverty_state',
      },
      hospitalBeds: {
        totalBeds: 4300,
        bedsPer10kPop: 17.2,
        year: 2023,
        source: 'https://open.dosm.gov.my/data-catalogue/healthcare_beds',
      },
    };
    const pack = {
      builtAt: '',
      national: {} as DataPack['national'],
      states: [
        place('SWK', { domains: swkDomains }),
        place('LBN'),
      ],
    } as DataPack;

    const healthModel = {
      title: 'Medical Assistance Grant',
      rules: [
        {
          id: 'r1',
          clauseId: 'c1',
          quote: 'Covers hospital and clinic treatment costs for eligible households.',
          source: 'document' as const,
          kind: 'eligibility' as const,
          category: 'medical',
          conditions: [{ field: 'householdIncome' as const, op: '<' as const, value: 4650 }],
        },
      ],
    } as unknown as PolicyVersion['model'];

    const withModel = evidenceByPlace(pack, { op: '<', value: 4650 }, healthModel);
    expect(withModel.SWK?.domains).toContain('healthcare');
    expect(withModel.SWK?.indicators).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          domain: 'income_poverty',
          key: 'poverty_absolute',
          label: 'Absolute poverty rate',
          formattedValue: '9.8%',
          year: 2022,
          source: 'https://open.dosm.gov.my/data-catalogue/hh_poverty_state',
        }),
        expect.objectContaining({
          domain: 'healthcare',
          key: 'hospital_beds_per_10k',
          label: 'Hospital beds per 10,000 population',
          formattedValue: '17.2',
          year: 2023,
          source: 'https://open.dosm.gov.my/data-catalogue/healthcare_beds',
        }),
      ]),
    );
    expect(withModel.LBN?.indicators).toBeUndefined();
    expect(evidenceByPlace(pack, { op: '<', value: 4650 }).SWK?.indicators).toBeUndefined();
  });
});
