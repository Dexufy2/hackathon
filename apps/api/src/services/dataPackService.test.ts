import { stat } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { DataPackSchema, StateCodeSchema, type StateDomains } from '@civic/core';
import { config } from '../config/env.js';
import { loadDataPack } from './dataPackService.js';

const MAX_DATAPACK_BYTES = 350 * 1024;
const DOSM_CATALOGUE_PREFIX = 'https://open.dosm.gov.my/data-catalogue/';
const EXPECTED_STATE_CODES = [...StateCodeSchema.options].sort();

function assertValidDomains(domains: StateDomains | undefined, label: string): void {
  expect(domains, `${label} missing domains`).toBeDefined();
  if (!domains) return;

  const provenanceBlocks = [
    ['income', domains.income, 'hies_state'],
    ['poverty', domains.poverty, 'hh_poverty_state'],
    ['inflation', domains.inflation, 'cpi_state_inflation'],
    ['demographics', domains.demographics, 'population_state'],
    ['labour', domains.labour, 'lfs_state_sex'],
    ['education', domains.education, 'completion_school_state'],
    ['hospitalBeds', domains.hospitalBeds, 'hospital_beds'],
    ['healthcareStaff', domains.healthcareStaff, 'healthcare_staff'],
    ['economy', domains.economy, 'gdp_state_real_supply'],
  ] as const;

  for (const [name, block, datasetId] of provenanceBlocks) {
    expect(block, `${label} missing ${name}`).toBeDefined();
    if (!block) continue;
    expect(block.year, `${label}.${name}.year`).toBeGreaterThanOrEqual(2022);
    expect(block.source, `${label}.${name}.source`).toBe(`${DOSM_CATALOGUE_PREFIX}${datasetId}`);
  }

  // Income
  expect(domains.income!.meanMonthlyRm).toBeGreaterThan(1000);
  expect(domains.income!.medianMonthlyRm).toBeGreaterThan(1000);
  expect(domains.income!.expenditureMeanMonthlyRm).toBeGreaterThan(1000);
  expect(domains.income!.gini).toBeGreaterThan(0);
  expect(domains.income!.gini).toBeLessThan(1);

  // Poverty
  expect(domains.poverty!.absolutePct).toBeGreaterThanOrEqual(0);
  expect(domains.poverty!.absolutePct).toBeLessThanOrEqual(50);
  expect(domains.poverty!.hardcorePct).toBeGreaterThanOrEqual(0);
  expect(domains.poverty!.hardcorePct).toBeLessThanOrEqual(20);
  expect(domains.poverty!.relativePct).toBeGreaterThanOrEqual(0);
  expect(domains.poverty!.relativePct).toBeLessThanOrEqual(50);

  // Inflation (YoY %)
  expect(domains.inflation!.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  for (const rate of [
    domains.inflation!.overallYoyPct,
    domains.inflation!.foodYoyPct,
    domains.inflation!.housingYoyPct,
    domains.inflation!.healthYoyPct,
    domains.inflation!.transportYoyPct,
  ]) {
    expect(Number.isFinite(rate)).toBe(true);
    expect(rate).toBeGreaterThan(-20);
    expect(rate).toBeLessThan(30);
  }

  // Demographics (population in real people counts, not '000)
  expect(domains.demographics!.totalPopulation).toBeGreaterThan(50_000);
  expect(domains.demographics!.youthSharePct).toBeGreaterThan(5);
  expect(domains.demographics!.youthSharePct).toBeLessThan(50);
  expect(domains.demographics!.workingAgeSharePct).toBeGreaterThan(40);
  expect(domains.demographics!.workingAgeSharePct).toBeLessThan(85);
  expect(domains.demographics!.seniorSharePct).toBeGreaterThan(1);
  expect(domains.demographics!.seniorSharePct).toBeLessThan(40);
  expect(domains.demographics!.femaleSharePct).toBeGreaterThan(40);
  expect(domains.demographics!.femaleSharePct).toBeLessThan(60);
  expect(domains.demographics!.citizenSharePct).toBeGreaterThan(50);
  expect(domains.demographics!.citizenSharePct).toBeLessThanOrEqual(100);

  // Labour (counts in real people, not '000)
  expect(domains.labour!.participationRatePct).toBeGreaterThan(40);
  expect(domains.labour!.participationRatePct).toBeLessThanOrEqual(100);
  expect(domains.labour!.unemploymentRatePct).toBeGreaterThanOrEqual(0);
  expect(domains.labour!.unemploymentRatePct).toBeLessThan(25);
  expect(domains.labour!.employed).toBeGreaterThan(20_000);
  expect(domains.labour!.unemployed).toBeGreaterThanOrEqual(0);
  expect(domains.labour!.outsideLabourForce).toBeGreaterThan(5_000);
  expect(domains.labour!.femaleParticipationRatePct).toBeGreaterThan(20);
  expect(domains.labour!.femaleParticipationRatePct).toBeLessThanOrEqual(100);

  // Education (administrative completion ratios can exceed 100% in Federal Territories like Putrajaya due to cross-border enrolment)
  for (const pct of [
    domains.education!.primaryCompletionPct,
    domains.education!.lowerSecondaryCompletionPct,
    domains.education!.upperSecondaryCompletionPct,
  ]) {
    expect(pct).toBeGreaterThan(50);
    expect(pct).toBeLessThanOrEqual(120);
  }

  // Healthcare capacity
  expect(domains.hospitalBeds!.totalBeds).toBeGreaterThan(50);
  expect(domains.hospitalBeds!.bedsPer10kPop).toBeGreaterThan(1);
  expect(domains.hospitalBeds!.bedsPer10kPop).toBeLessThan(200);
  expect(domains.healthcareStaff!.totalStaff).toBeGreaterThan(100);
  expect(domains.healthcareStaff!.doctors).toBeGreaterThan(10);
  expect(domains.healthcareStaff!.nurses).toBeGreaterThan(50);
  expect(domains.healthcareStaff!.staffPer10kPop).toBeGreaterThan(5);
  expect(domains.healthcareStaff!.staffPer10kPop).toBeLessThan(500);

  // Economy (real GDP & sector shares)
  expect(domains.economy!.realGdpRmMillion).toBeGreaterThan(1_000);
  const sectorSum =
    domains.economy!.servicesPct +
    domains.economy!.manufacturingPct +
    domains.economy!.agriculturePct +
    domains.economy!.constructionPct +
    domains.economy!.miningPct;
  expect(sectorSum).toBeGreaterThan(80);
  expect(sectorSum).toBeLessThan(110);
}

describe('loadDataPack (live committed datapack-my.json)', () => {
  it('loads and validates the committed datapack against DataPackSchema with all 16 states + MY', async () => {
    const result = await loadDataPack();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const pack = DataPackSchema.parse(result.data);
    expect(pack.national.code).toBe('MY');
    expect(pack.states).toHaveLength(16);
    expect(pack.states.map((s) => s.code).sort()).toEqual(EXPECTED_STATE_CODES);
  });

  it('populates core figures and all 7 multi-domain OpenDOSM indicator areas on 16/16 states and MY', async () => {
    const result = await loadDataPack();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { national, states } = result.data;
    expect(national.incomePercentiles).toHaveLength(100);
    expect(national.households?.count).toBeGreaterThan(5_000_000);
    expect(national.internetAccessPct?.value).toBeGreaterThan(50);
    assertValidDomains(national.domains, 'MY');

    for (const state of states) {
      expect(state.incomePercentiles, `${state.code} percentiles`).toHaveLength(100);
      expect(state.households?.count, `${state.code} households`).toBeGreaterThan(10_000);
      expect(state.internetAccessPct?.value, `${state.code} internet`).toBeGreaterThan(50);
      expect(state.internetAccessPct?.value, `${state.code} internet <= 100`).toBeLessThanOrEqual(100);
      expect(state.sources.length, `${state.code} sources`).toBeGreaterThanOrEqual(3);
      assertValidDomains(state.domains, state.code);
    }
  });

  it('keeps apps/api/data/datapack-my.json compact (strictly under 350 KB)', async () => {
    const info = await stat(config.dataPackPath);
    expect(info.size).toBeGreaterThan(0);
    expect(info.size).toBeLessThan(MAX_DATAPACK_BYTES);
  });
});
