import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ConditionSchema, MIN_TEST_AGE, buildFactorCatalogue, casesToCitizens, fixtureModel, generateStratifiedCitizens, levelOf,
  measureCoverage, reachableAgeBands, runStatisticalMicrosimulation,
  type DataPack, type FactorKey, type PolicyModel, type StateCode,
} from '@civic/core';

// Regression checks from the Step 3 correctness audit (BUG-01..BUG-08). Each block names the bug it pins down. The
// real OpenDOSM data pack is read from the API's data folder, so the household denominators are the ones a run uses.

const PACK = JSON.parse(readFileSync(new URL('../../../data/datapack-my.json', import.meta.url), 'utf8')) as DataPack;

/** A model whose only eligibility condition is on age, at the given limit. */
function ageModel(limit: number, op: '>=' | '<=' = '>='): PolicyModel {
  const model = fixtureModel(['app', 'counter']);
  model.rules = [
    { id: 'R1', clauseId: '1', quote: 'q', source: 'document', kind: 'eligibility', category: 'All', conditions: [{ field: 'age', op, value: limit }] },
    ...model.rules.filter((rule) => rule.kind !== 'eligibility'),
  ];
  return model;
}

/** The households the data pack holds for the given states, added up. */
function householdsOf(states: StateCode[]): number {
  return states.reduce((sum, code) => sum + (PACK.states.find((state) => state.code === code)?.households?.count ?? 0), 0);
}

/** The distinct state facts of a set of citizens. */
function statesOf(citizens: { facts: { key: string; value: unknown }[] }[]): string[] {
  return [...new Set(citizens.map((citizen) => String(citizen.facts.find((fact) => fact.key === 'state')?.value)))].sort();
}

describe('BUG-08: test citizens never get an implausible age', () => {
  it.each([0, 3, 15, 18, 21, 60])('keeps every band at age %i or over MIN_TEST_AGE, and reads it back honestly', (limit) => {
    const model = ageModel(limit);
    for (const band of ['below', 'at', 'above']) {
      const [citizen] = casesToCitizens([{ ageBand: band } as Record<FactorKey, string>], model, { round: 2, version: 1, idPrefix: 'CZ-R2', states: ['SBH'] });
      const age = citizen?.facts.find((fact) => fact.key === 'age')?.value;
      expect(typeof age).toBe('number');
      expect(age as number).toBeGreaterThanOrEqual(MIN_TEST_AGE);
      // A reachable band is the band the citizen reads back in; an unreachable one never pretends to be reached.
      const readBack = citizen ? levelOf('ageBand', model, citizen) : null;
      if (reachableAgeBands(limit).includes(band)) expect(readBack).toBe(band);
      else expect(readBack).not.toBe(band);
    }
  });

  it('drops age bands no applicant can stand in from the factor catalogue, so coverage never waits on them', () => {
    expect(buildFactorCatalogue(ageModel(0), ['SBH']).find((factor) => factor.key === 'ageBand')?.levels).toEqual(['above']);
    expect(buildFactorCatalogue(ageModel(18), ['SBH']).find((factor) => factor.key === 'ageBand')?.levels).toEqual(['below', 'at', 'above']);
    expect(buildFactorCatalogue(ageModel(15), ['SBH']).find((factor) => factor.key === 'ageBand')?.levels).toEqual(['at', 'above']);
  });

  it('gives OpenDOSM stratified profiles adult ages only', () => {
    const citizens = generateStratifiedCitizens({ dataPack: PACK, states: ['SBH', 'SWK', 'LBN'], seed: 'audit', version: 1, count: 300 });
    const ages = citizens.map((citizen) => citizen.facts.find((fact) => fact.key === 'age')?.value as number);
    expect(Math.min(...ages)).toBeGreaterThanOrEqual(18);
  });
});

describe('BUG-03: generated citizens stay inside the persisted population', () => {
  it('samples only Sabah when Sabah alone is selected', () => {
    const citizens = generateStratifiedCitizens({ dataPack: PACK, states: ['SBH'], seed: 'audit', version: 1, count: 100 });
    expect(statesOf(citizens)).toEqual(['SBH']);
  });

  it('samples Labuan only when the population includes it, as the East preset (Sabah, Sarawak, Labuan) does', () => {
    const east = generateStratifiedCitizens({ dataPack: PACK, states: ['SBH', 'SWK', 'LBN'], seed: 'audit', version: 1, count: 100 });
    expect(statesOf(east)).toEqual(['LBN', 'SBH', 'SWK']);
  });

  it('places AI-proposed edge cases in the one selected state when the case sets no state', () => {
    const model = fixtureModel(['app', 'counter']);
    const citizens = casesToCitizens([{ appAccess: 'not_usable' } as Record<FactorKey, string>], model, { round: 2, version: 1, idPrefix: 'CZ-R2', states: ['SBH'] });
    expect(statesOf(citizens)).toEqual(['SBH']);
  });
});

describe('BUG-07: the household denominator is the selected population', () => {
  it.each<[StateCode[], number]>([[['SBH'], 806_300], [['SBH', 'SWK', 'LBN'], 1_489_300]])(
    'weights %j to the sum of their DOSM household counts',
    (states, expected) => {
      const impact = runStatisticalMicrosimulation({ model: fixtureModel(['app', 'counter']), dataPack: PACK, states, seed: 'audit', count: 2000 });
      expect(householdsOf(states)).toBe(expected);
      expect(impact?.totalHouseholds).toBe(expected);
      expect(impact?.statesIncluded).toEqual(states);
      const { eligible, blocked, notCovered, unclear } = impact!.overall;
      // Outcome households reconcile with the denominator, up to rounding of each of the four.
      expect(Math.abs(eligible.households + blocked.households + notCovered.households + unclear.households - expected)).toBeLessThanOrEqual(2);
    },
  );
});

describe('BUG-06: coverage categories partition the situations', () => {
  it('splits every situation into tested, not tested, or no data, so "no data" is never part of the testable denominator', () => {
    const model = fixtureModel(['app', 'counter']);
    const factors = buildFactorCatalogue(model, ['SBH', 'SWK', 'LBN']);
    const citizens = generateStratifiedCitizens({ dataPack: PACK, states: ['SBH', 'SWK', 'LBN'], seed: 'audit', version: 1, count: 100 });
    const coverage = measureCoverage(factors, model, citizens);
    expect(coverage.noData).toBeGreaterThan(0);
    expect(coverage.covered + coverage.uncovered.length + coverage.noData).toBe(coverage.total);
  });
});

describe('BUG-02 and BUG-04: citizenship and residence are checkable rules', () => {
  // The rule format has citizenship and state conditions, so a policy's citizenship or region clause excludes the
  // people it leaves out (Not covered). Step 3 no longer discloses them as a modelling limitation.
  it('accepts citizenship and state conditions as a listed set, and nothing else', () => {
    expect(ConditionSchema.safeParse({ field: 'citizenship', op: 'in', values: ['citizen'] }).success).toBe(true);
    expect(ConditionSchema.safeParse({ field: 'state', op: 'in', values: ['SWK', 'SBH'] }).success).toBe(true);
    expect(ConditionSchema.safeParse({ field: 'state', op: 'in', values: ['citizen'] }).success).toBe(false);
    expect(ConditionSchema.safeParse({ field: 'citizenship', op: '==', value: 1 }).success).toBe(false);
  });
});
