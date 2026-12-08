import { describe, expect, it } from 'vitest';
import type { StateData, StateDomains } from '../types/dataPack.js';
import type { PolicyModel } from '../types/policy.js';
import { fixtureModel } from './testFixtures.js';
import {
  DOMAIN_LABELS,
  extractStateIndicators,
  POLICY_DOMAINS,
  selectRelevantDomains,
  type PolicyDomain,
} from './policyDomains.js';

function modelWith(partial: Partial<PolicyModel>): PolicyModel {
  return {
    family: 'household_cash_aid',
    clauses: [],
    readings: [],
    rules: [],
    questions: [],
    ...partial,
  };
}

const FULL_DOMAINS: StateDomains = {
  income: {
    year: 2024,
    source: 'https://open.dosm.gov.my/data-catalogue/hies_state',
    meanMonthlyRm: 7120,
    medianMonthlyRm: 5400,
    expenditureMeanMonthlyRm: 4320,
    gini: 0.382,
  },
  poverty: {
    year: 2024,
    source: 'https://open.dosm.gov.my/data-catalogue/hh_poverty_state',
    absolutePct: 9.8,
    hardcorePct: 0.2,
    relativePct: 14.5,
  },
  inflation: {
    year: 2026,
    date: '2026-10-01',
    source: 'https://open.dosm.gov.my/data-catalogue/cpi_state_inflation',
    overallYoyPct: 1.9,
    foodYoyPct: 2.5,
    housingYoyPct: 1.4,
    healthYoyPct: 1.8,
    transportYoyPct: 0.9,
  },
  demographics: {
    year: 2023,
    source: 'https://open.dosm.gov.my/data-catalogue/population_state',
    totalPopulation: 2509500,
    youthSharePct: 24.1,
    workingAgeSharePct: 62.8,
    seniorSharePct: 13.4,
    femaleSharePct: 48.2,
    citizenSharePct: 93.1,
  },
  labour: {
    year: 2025,
    source: 'https://open.dosm.gov.my/data-catalogue/lfs_state_sex',
    participationRatePct: 68.4,
    unemploymentRatePct: 3.1,
    employed: 1210400,
    unemployed: 38700,
    outsideLabourForce: 576900,
    femaleParticipationRatePct: 54.6,
  },
  education: {
    year: 2025,
    source: 'https://open.dosm.gov.my/data-catalogue/completion_school_state',
    primaryCompletionPct: 98.9,
    lowerSecondaryCompletionPct: 96.4,
    upperSecondaryCompletionPct: 91.2,
  },
  hospitalBeds: {
    year: 2024,
    source: 'https://open.dosm.gov.my/data-catalogue/hospital_beds',
    totalBeds: 4320,
    bedsPer10kPop: 17.2,
  },
  healthcareStaff: {
    year: 2022,
    source: 'https://open.dosm.gov.my/data-catalogue/healthcare_staff',
    totalStaff: 18900,
    doctors: 4200,
    nurses: 11200,
    staffPer10kPop: 75.3,
  },
  economy: {
    year: 2025,
    source: 'https://open.dosm.gov.my/data-catalogue/gdp_state_real_supply',
    realGdpRmMillion: 148500.5,
    servicesPct: 39.2,
    manufacturingPct: 27.1,
    agriculturePct: 10.6,
    constructionPct: 3.8,
    miningPct: 19.3,
  },
};

function makeState(domains?: StateDomains): StateData {
  return {
    code: 'SWK',
    name: 'Sarawak',
    region: 'east',
    incomeYear: 2024,
    incomePercentiles: [{ p: 1, min: 0, max: 1500 }],
    households: { year: 2024, count: 678900 },
    internetAccessPct: { year: 2025, value: 91.7 },
    sources: [
      'https://open.dosm.gov.my/data-catalogue/hies_state_percentile (2024)',
      'https://open.dosm.gov.my/data-catalogue/hh_profile_state (2024)',
      'https://open.dosm.gov.my/data-catalogue/hh_access_internet (2025)',
    ],
    ...(domains ? { domains } : {}),
  };
}

describe('DOMAIN_LABELS', () => {
  it('defines an English label for every PolicyDomain', () => {
    for (const domain of POLICY_DOMAINS) {
      expect(DOMAIN_LABELS[domain]).toBeTruthy();
    }
  });
});

describe('selectRelevantDomains', () => {
  it('always returns income_poverty and demographics for empty or partial mock models', () => {
    expect(selectRelevantDomains(modelWith({}))).toEqual(['income_poverty', 'demographics']);
    expect(selectRelevantDomains({} as PolicyModel)).toEqual(['income_poverty', 'demographics']);
  });

  it('activates digital for app-channel cash aid policies (EN) and omits digital for counter-only cash aid', () => {
    expect(selectRelevantDomains(fixtureModel(['app']))).toEqual(['income_poverty', 'demographics', 'digital']);
    expect(selectRelevantDomains(fixtureModel(['counter']))).toEqual(['income_poverty', 'demographics']);
  });

  it('detects Bahasa Melayu cash aid and cost-of-living terms', () => {
    const bmCashAid = modelWith({
      clauses: [
        { id: '1', page: 1, heading: 'Bantuan Kos Sara Hidup B40', text: 'Bantuan tunai untuk isi rumah B40 bagi meringankan kos sara hidup dan kenaikan harga barang keperluan asas.' },
        { id: '2', page: 1, text: 'Permohonan hendaklah dibuat dalam talian melalui aplikasi e-dompet yang sah.' },
      ],
    });
    expect(selectRelevantDomains(bmCashAid)).toEqual(['income_poverty', 'demographics', 'inflation', 'digital']);
  });

  it('detects healthcare subsidy policies in English and Bahasa Melayu without triggering unrelated domains', () => {
    const enHealth = modelWith({
      clauses: [{ id: '1', page: 1, heading: 'Outpatient Healthcare Subsidy', text: 'Subsidised hospital treatment and clinic visits for low-income patients with chronic illness.' }],
    });
    expect(selectRelevantDomains(enHealth)).toEqual(['income_poverty', 'demographics', 'healthcare']);

    const bmHealth = modelWith({
      readings: [{ clauseId: '1', status: 'rule', plainSummary: 'Saringan kesihatan percuma dan rawatan perubatan di klinik kerajaan untuk pesakit.', quotes: [], ruleIds: [] }],
    });
    expect(selectRelevantDomains(bmHealth)).toEqual(['income_poverty', 'demographics', 'healthcare']);
  });

  it('detects education/school grants from both text keywords and eligibleChildren rule conditions', () => {
    const schoolGrant = modelWith({
      clauses: [{ id: '1', page: 1, heading: 'Bantuan Awal Persekolahan', text: 'Cash grant for primary and secondary school pupils.' }],
    });
    expect(selectRelevantDomains(schoolGrant)).toEqual(['income_poverty', 'demographics', 'education']);

    const ruleOnlyEducation = modelWith({
      rules: [{
        id: 'R1', clauseId: '1', quote: 'at least one child', source: 'document',
        kind: 'eligibility', category: 'Family',
        conditions: [{ field: 'eligibleChildren', op: '>=', value: 1 }],
      }],
    });
    expect(selectRelevantDomains(ruleOnlyEducation)).toEqual(['income_poverty', 'demographics', 'education']);
  });

  it('detects inflation and cost-of-living policies', () => {
    const model = modelWith({
      clauses: [{ id: '1', page: 1, text: 'Targeted petrol and diesel rebate to cushion CPI inflation and rising food prices.' }],
    });
    expect(selectRelevantDomains(model)).toEqual(['income_poverty', 'demographics', 'inflation']);
  });

  it('detects employment and minimum wage policies in English and BM', () => {
    const enLabour = modelWith({
      clauses: [{ id: '1', page: 1, text: 'Allowance for retrenched workers and unemployed youth under the minimum wage transition.' }],
    });
    expect(selectRelevantDomains(enLabour)).toEqual(['income_poverty', 'demographics', 'labour']);

    const bmLabour = modelWith({
      clauses: [{ id: '1', page: 1, text: 'Insentif latihan kemahiran kepada pekerja yang hilang pekerjaan dan pencarum PERKESO.' }],
    });
    expect(selectRelevantDomains(bmLabour)).toEqual(['income_poverty', 'demographics', 'labour']);
  });

  it('detects SME and economy grants in English and BM', () => {
    const enSme = modelWith({
      clauses: [{ id: '1', page: 1, heading: 'MSME Business Grant', text: 'Working capital grant for small businesses, hawkers, and rural farmers.' }],
    });
    expect(selectRelevantDomains(enSme)).toEqual(['income_poverty', 'demographics', 'economy']);

    const bmSme = modelWith({
      clauses: [{ id: '1', page: 1, text: 'Geran perniagaan untuk usahawan perusahaan mikro dan peniaga kecil sektor pertanian.' }],
    });
    expect(selectRelevantDomains(bmSme)).toEqual(['income_poverty', 'demographics', 'economy']);
  });

  it('returns deduplicated domains in canonical POLICY_DOMAINS order when multiple domains match', () => {
    const multi = modelWith({
      clauses: [
        { id: '1', page: 1, text: 'SME grant for entrepreneurs hiring unemployed graduates from universities.' },
        { id: '2', page: 1, text: 'Includes health screening vouchers, fuel cost of living relief, and online portal submission.' },
      ],
    });
    expect(selectRelevantDomains(multi)).toEqual([...POLICY_DOMAINS]);
  });
});

describe('extractStateIndicators', () => {
  it('returns an empty array when state.domains is absent (legacy mock fixture)', () => {
    const legacy = makeState();
    expect(extractStateIndicators(legacy, ['income_poverty', 'demographics', 'digital'])).toEqual([]);
  });

  it('extracts formatted English indicators with exact year and OpenDOSM URL for all domains', () => {
    const state = makeState(FULL_DOMAINS);
    const indicators = extractStateIndicators(state, POLICY_DOMAINS);
    const byKey = new Map(indicators.map((ind) => [ind.key, ind]));

    expect(byKey.get('income_median')).toEqual({
      domain: 'income_poverty',
      key: 'income_median',
      label: 'Median monthly household income',
      formattedValue: 'RM5,400',
      value: 5400,
      year: 2024,
      source: 'https://open.dosm.gov.my/data-catalogue/hies_state',
    });
    expect(byKey.get('poverty_absolute')?.formattedValue).toBe('9.8%');
    expect(byKey.get('total_population')?.formattedValue).toBe('2,509,500');
    expect(byKey.get('cpi_food_yoy')?.formattedValue).toBe('2.5%');
    expect(byKey.get('unemployment_rate')?.formattedValue).toBe('3.1%');
    expect(byKey.get('internet_access')).toEqual({
      domain: 'digital',
      key: 'internet_access',
      label: 'Households with internet access',
      formattedValue: '91.7%',
      value: 91.7,
      year: 2025,
      source: 'https://open.dosm.gov.my/data-catalogue/hh_access_internet',
    });
    expect(byKey.get('upper_secondary_completion')?.formattedValue).toBe('91.2%');
    expect(byKey.get('hospital_beds_per_10k')?.formattedValue).toBe('17.2');
    expect(byKey.get('healthcare_staff_per_10k')?.formattedValue).toBe('75.3');
    expect(byKey.get('real_gdp')?.formattedValue).toBe('RM148,501M');

    for (const indicator of indicators) {
      expect(indicator.source).toMatch(/^https:\/\/open\.dosm\.gov\.my\/data-catalogue\//);
      expect(indicator.year).toBeGreaterThanOrEqual(2022);
    }
  });

  it('deduplicates repeated domain requests and skips missing optional sub-domains cleanly', () => {
    const partial = makeState({ income: FULL_DOMAINS.income });
    const requested: PolicyDomain[] = ['income_poverty', 'income_poverty', 'healthcare'];
    const indicators = extractStateIndicators(partial, requested);
    expect(indicators.map((ind) => ind.key)).toEqual(['income_median', 'income_mean', 'expenditure_mean', 'gini']);
  });
});
