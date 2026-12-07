import { describe, it, expect, expectTypeOf } from 'vitest';
import { DataPackSchema, NationalDataSchema, PercentileBinSchema, StateDataSchema, StateDomainsSchema } from './dataPack.js';
import type {
  DataPack, DemographicsStats, EconomyStats, EducationStats, HealthcareBedsStats, HealthcareStaffStats,
  IncomeStats, InflationStats, LabourStats, NationalData, PercentileBin, PovertyStats, StateData, StateDomains,
} from './dataPack.js';
import type { StateCode } from './citizen.js';

// The Task 2 contract, extended with optional multi-domain DOSM indicators.
// The inferred types must match it exactly (checked by tsc).
interface BriefPercentileBin { p: number; min: number; max: number | null }
interface BriefProvenance { year: number; source: string }
interface BriefStateDomains {
  income?: BriefProvenance & { meanMonthlyRm: number; medianMonthlyRm: number; expenditureMeanMonthlyRm: number; gini: number };
  poverty?: BriefProvenance & { absolutePct: number; hardcorePct: number; relativePct: number };
  inflation?: BriefProvenance & { date: string; overallYoyPct: number; foodYoyPct: number; housingYoyPct: number; healthYoyPct: number; transportYoyPct: number };
  demographics?: BriefProvenance & { totalPopulation: number; youthSharePct: number; workingAgeSharePct: number; seniorSharePct: number; femaleSharePct: number; citizenSharePct: number };
  labour?: BriefProvenance & { participationRatePct: number; unemploymentRatePct: number; employed: number; unemployed: number; outsideLabourForce: number; femaleParticipationRatePct: number };
  education?: BriefProvenance & { primaryCompletionPct: number; lowerSecondaryCompletionPct: number; upperSecondaryCompletionPct: number };
  hospitalBeds?: BriefProvenance & { totalBeds: number; bedsPer10kPop: number };
  healthcareStaff?: BriefProvenance & { totalStaff: number; doctors: number; nurses: number; staffPer10kPop: number };
  economy?: BriefProvenance & { realGdpRmMillion: number; servicesPct: number; manufacturingPct: number; agriculturePct: number; constructionPct: number; miningPct: number };
}
interface BriefStateData {
  code: StateCode; name: string; region: 'west' | 'east';
  incomeYear: number; incomePercentiles: BriefPercentileBin[];
  households?: { year: number; count: number };
  internetAccessPct?: { year: number; value: number };
  sources: string[];
  domains?: BriefStateDomains;
}
interface BriefNationalData {
  code: 'MY'; name: string;
  incomeYear: number; incomePercentiles: BriefPercentileBin[];
  households?: { year: number; count: number };
  internetAccessPct?: { year: number; value: number };
  sources: string[];
  domains?: BriefStateDomains;
}
interface BriefDataPack { builtAt: string; national: BriefNationalData; states: BriefStateData[] }

const SAMPLE_DOMAINS: StateDomains = {
  income: { year: 2024, source: 'https://open.dosm.gov.my/data-catalogue/hies_state', meanMonthlyRm: 7120, medianMonthlyRm: 5400, expenditureMeanMonthlyRm: 4320, gini: 0.382 },
  poverty: { year: 2024, source: 'https://open.dosm.gov.my/data-catalogue/hh_poverty_state', absolutePct: 9.8, hardcorePct: 0.2, relativePct: 14.5 },
  inflation: { year: 2026, date: '2026-10-01', source: 'https://open.dosm.gov.my/data-catalogue/cpi_state_inflation', overallYoyPct: 1.9, foodYoyPct: 2.5, housingYoyPct: 1.4, healthYoyPct: 1.8, transportYoyPct: 0.9 },
  demographics: { year: 2023, source: 'https://open.dosm.gov.my/data-catalogue/population_state', totalPopulation: 2509500, youthSharePct: 24.1, workingAgeSharePct: 62.8, seniorSharePct: 13.4, femaleSharePct: 48.2, citizenSharePct: 93.1 },
  labour: { year: 2025, source: 'https://open.dosm.gov.my/data-catalogue/lfs_state_sex', participationRatePct: 68.4, unemploymentRatePct: 3.1, employed: 1210400, unemployed: 38700, outsideLabourForce: 576900, femaleParticipationRatePct: 54.6 },
  education: { year: 2025, source: 'https://open.dosm.gov.my/data-catalogue/completion_school_state', primaryCompletionPct: 98.9, lowerSecondaryCompletionPct: 96.4, upperSecondaryCompletionPct: 91.2 },
  hospitalBeds: { year: 2024, source: 'https://open.dosm.gov.my/data-catalogue/hospital_beds', totalBeds: 4320, bedsPer10kPop: 17.2 },
  healthcareStaff: { year: 2022, source: 'https://open.dosm.gov.my/data-catalogue/healthcare_staff', totalStaff: 18900, doctors: 4200, nurses: 11200, staffPer10kPop: 75.3 },
  economy: { year: 2025, source: 'https://open.dosm.gov.my/data-catalogue/gdp_state_real_supply', realGdpRmMillion: 148500.5, servicesPct: 39.2, manufacturingPct: 27.1, agriculturePct: 10.6, constructionPct: 3.8, miningPct: 19.3 },
};

describe('data pack schemas', () => {
  it('accepts a legacy minimal state without domains and rejects an unknown state code', () => {
    const sarawak = { code: 'SWK', name: 'Sarawak', region: 'east', incomeYear: 2022,
                      incomePercentiles: [{ p: 1, min: 0, max: 1520.5 }], sources: ['https://open.dosm.gov.my (2022)'] };
    expect(StateDataSchema.safeParse(sarawak).success).toBe(true);
    expect(StateDataSchema.safeParse({ ...sarawak, code: 'XYZ' }).success).toBe(false);
  });

  it('accepts a full 7-domain state and national object, and rejects malformed domain stats', () => {
    const sarawak = {
      code: 'SWK', name: 'Sarawak', region: 'east', incomeYear: 2024,
      incomePercentiles: [{ p: 1, min: 0, max: 1520.5 }],
      households: { year: 2024, count: 678900 },
      internetAccessPct: { year: 2025, value: 91.7 },
      sources: ['https://open.dosm.gov.my/data-catalogue/hies_state_percentile (2024)'],
      domains: SAMPLE_DOMAINS,
    };
    const malaysia = {
      code: 'MY', name: 'Malaysia', incomeYear: 2024,
      incomePercentiles: [{ p: 1, min: 0, max: 1500 }],
      households: { year: 2024, count: 8200000 },
      internetAccessPct: { year: 2025, value: 96.4 },
      sources: ['https://open.dosm.gov.my/data-catalogue/hies_malaysia_percentile (2024)'],
      domains: SAMPLE_DOMAINS,
    };
    expect(StateDataSchema.safeParse(sarawak).success).toBe(true);
    expect(NationalDataSchema.safeParse(malaysia).success).toBe(true);
    expect(DataPackSchema.safeParse({ builtAt: '2026-12-07T00:00:00.000Z', national: malaysia, states: [sarawak] }).success).toBe(true);
    expect(StateDomainsSchema.safeParse({}).success).toBe(true);
    expect(StateDomainsSchema.safeParse({ inflation: { ...SAMPLE_DOMAINS.inflation, overallYoyPct: 'bad' } }).success).toBe(false);
  });

  it('accepts an open-ended top bin as a null max, but not a missing one', () => {
    expect(PercentileBinSchema.safeParse({ p: 100, min: 30500, max: null }).success).toBe(true);
    expect(PercentileBinSchema.safeParse({ p: 100, min: 30500 }).success).toBe(false);
  });

  it('codes the national figures MY and refuses a state code there', () => {
    const malaysia = { code: 'MY', name: 'Malaysia', incomeYear: 2024,
                       incomePercentiles: [{ p: 1, min: 0, max: 1500 }], sources: ['https://open.dosm.gov.my (2024)'] };
    expect(NationalDataSchema.safeParse(malaysia).success).toBe(true);
    expect(NationalDataSchema.safeParse({ ...malaysia, code: 'SWK' }).success).toBe(false);
  });

  it('infers types that match the data pack contract', () => {
    expectTypeOf<PercentileBin>().branded.toEqualTypeOf<BriefPercentileBin>();
    expectTypeOf<StateDomains>().branded.toEqualTypeOf<BriefStateDomains>();
    expectTypeOf<StateData>().branded.toEqualTypeOf<BriefStateData>();
    expectTypeOf<NationalData>().branded.toEqualTypeOf<BriefNationalData>();
    expectTypeOf<DataPack>().branded.toEqualTypeOf<BriefDataPack>();
    expectTypeOf<IncomeStats>().toMatchTypeOf<NonNullable<BriefStateDomains['income']>>();
    expectTypeOf<PovertyStats>().toMatchTypeOf<NonNullable<BriefStateDomains['poverty']>>();
    expectTypeOf<InflationStats>().toMatchTypeOf<NonNullable<BriefStateDomains['inflation']>>();
    expectTypeOf<DemographicsStats>().toMatchTypeOf<NonNullable<BriefStateDomains['demographics']>>();
    expectTypeOf<LabourStats>().toMatchTypeOf<NonNullable<BriefStateDomains['labour']>>();
    expectTypeOf<EducationStats>().toMatchTypeOf<NonNullable<BriefStateDomains['education']>>();
    expectTypeOf<HealthcareBedsStats>().toMatchTypeOf<NonNullable<BriefStateDomains['hospitalBeds']>>();
    expectTypeOf<HealthcareStaffStats>().toMatchTypeOf<NonNullable<BriefStateDomains['healthcareStaff']>>();
    expectTypeOf<EconomyStats>().toMatchTypeOf<NonNullable<BriefStateDomains['economy']>>();
  });
});
