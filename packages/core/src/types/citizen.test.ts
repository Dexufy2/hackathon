import { describe, it, expect, expectTypeOf } from 'vitest';
import { CitizenProfileSchema, CitizenProposalSchema, CitizenSchema } from './citizen.js';
import type {
  AgeBand, Citizen, CitizenProfile, CitizenStateContext, EmploymentStatus, Fact, FactKey, PovertyStatus,
} from './citizen.js';

// The Task 2 contract extended for Wave 1 stratified citizens. The inferred types must match it exactly (checked by tsc).
interface BriefFact { key: FactKey; value: string | number | boolean | 'unknown'; source: 'data' | 'assumed' | 'unknown'; note?: string; evidenceRef?: string }
interface BriefStateContext {
  inflationYoyPct?: number;
  foodInflationYoyPct?: number;
  upperSecondaryCompletionPct?: number;
  hospitalBedsPer10k?: number;
  healthcareStaffPer10k?: number;
  dominantSector?: string;
}
interface BriefProfile {
  sex: 'female' | 'male';
  citizenship: 'citizen' | 'non_citizen';
  ageBand: AgeBand;
  employmentStatus: EmploymentStatus;
  povertyStatus: PovertyStatus;
  belowMeanExpenditure: boolean;
  hasInternet: boolean;
  incomePercentile: number;
  stateContext?: BriefStateContext;
  provenance?: Record<string, 'data' | 'assumed'>;
}
interface BriefCitizen {
  id: string;
  name: string; story: string;
  facts: BriefFact[]; origin: 'pairwise' | 'stratified' | 'architect' | 'private_row';
  round: number; createdInVersion: number;
  profile?: BriefProfile;
}

describe('citizen schemas', () => {
  it('accepts an AI proposal whose facts carry no source', () => {
    const proposal = { name: 'Aminah', story: 'A widow in a longhouse far from a counter.',
                       facts: [{ key: 'state', value: 'SWK' }, { key: 'counterReachable', value: false }] };
    expect(CitizenProposalSchema.safeParse(proposal).success).toBe(true);
    expect(CitizenProposalSchema.safeParse({ ...proposal, facts: [{ key: 'shoeSize', value: 9 }] }).success).toBe(false);
  });

  it('accepts stratified citizens with a full OpenDOSM profile and validates incomePercentile bounds', () => {
    const profile: CitizenProfile = {
      sex: 'female',
      citizenship: 'citizen',
      ageBand: 'senior',
      employmentStatus: 'outside_labour_force',
      povertyStatus: 'hardcore',
      belowMeanExpenditure: true,
      hasInternet: false,
      incomePercentile: 1,
      stateContext: {
        inflationYoyPct: 1.9,
        foodInflationYoyPct: 2.5,
        upperSecondaryCompletionPct: 91.2,
        hospitalBedsPer10k: 17.2,
        healthcareStaffPer10k: 75.3,
        dominantSector: 'Services',
      },
      provenance: {
        householdIncome: 'data',
        householdType: 'assumed',
      },
    };
    const citizen = {
      id: 'CZ-SBH-0001',
      name: 'Juliana Gansau',
      story: 'Senior in Sabah.',
      facts: [{ key: 'state', value: 'SBH', source: 'data' }],
      origin: 'stratified',
      round: 1,
      createdInVersion: 1,
      profile,
    };

    expect(CitizenSchema.safeParse(citizen).success).toBe(true);
    expect(CitizenProfileSchema.safeParse({ ...profile, incomePercentile: 0 }).success).toBe(false);
    expect(CitizenProfileSchema.safeParse({ ...profile, incomePercentile: 101 }).success).toBe(false);
    expect(CitizenProfileSchema.safeParse({ ...profile, incomePercentile: 12.5 }).success).toBe(false);
  });

  it('infers types that match the citizen contract', () => {
    expectTypeOf<Fact>().branded.toEqualTypeOf<BriefFact>();
    expectTypeOf<CitizenStateContext>().branded.toEqualTypeOf<BriefStateContext>();
    expectTypeOf<CitizenProfile>().branded.toEqualTypeOf<BriefProfile>();
    expectTypeOf<Citizen>().branded.toEqualTypeOf<BriefCitizen>();
  });
});
