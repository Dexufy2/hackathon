import { z } from 'zod';

// Shapes for synthetic citizens and the facts the rules engine reads about them.

export const StateCodeSchema = z.enum(['JHR', 'KDH', 'KTN', 'MLK', 'NSN', 'PHG', 'PRK', 'PLS', 'PNG', 'SGR', 'TRG', 'KUL', 'PJY', 'SBH', 'SWK', 'LBN']);
export type StateCode = z.infer<typeof StateCodeSchema>;

export const HouseholdTypeSchema = z.enum(['married', 'single_parent', 'widowed', 'divorced', 'single']);
export type HouseholdType = z.infer<typeof HouseholdTypeSchema>;

export const CitizenshipSchema = z.enum(['citizen', 'non_citizen']);
export type Citizenship = z.infer<typeof CitizenshipSchema>;

export const FactKeySchema = z.enum([
  'state', 'householdIncome', 'age', 'householdType', 'eligibleChildren',
  'onRecipientList', 'appAccess', 'counterReachable', 'hasHelper', 'actsOnDay', 'citizenship',
]);
export type FactKey = z.infer<typeof FactKeySchema>;

export const FactValueSchema = z.union([z.string(), z.number(), z.boolean()]);
export type FactValue = z.infer<typeof FactValueSchema>;

// value may also be the string 'unknown'; FactValueSchema already accepts it.
// appAccess: 'usable' | 'not_usable'; counterReachable, hasHelper, onRecipientList: boolean; actsOnDay: 'in_window' | 'after_deadline';
// citizenship: 'citizen' | 'non_citizen'
export const FactSchema = z.object({
  key: FactKeySchema,
  value: FactValueSchema,
  source: z.enum(['data', 'assumed', 'unknown']),
  note: z.string().optional(),
  evidenceRef: z.string().optional(),
});
export type Fact = z.infer<typeof FactSchema>;

export const AgeBandSchema = z.enum(['youth', 'working_age', 'senior']);
export type AgeBand = z.infer<typeof AgeBandSchema>;

export const EmploymentStatusSchema = z.enum(['employed', 'unemployed', 'outside_labour_force']);
export type EmploymentStatus = z.infer<typeof EmploymentStatusSchema>;

export const PovertyStatusSchema = z.enum(['hardcore', 'absolute', 'none']);
export type PovertyStatus = z.infer<typeof PovertyStatusSchema>;

export const CitizenStateContextSchema = z.object({
  inflationYoyPct: z.number().optional(),
  foodInflationYoyPct: z.number().optional(),
  upperSecondaryCompletionPct: z.number().optional(),
  hospitalBedsPer10k: z.number().optional(),
  healthcareStaffPer10k: z.number().optional(),
  dominantSector: z.string().optional(),
});
export type CitizenStateContext = z.infer<typeof CitizenStateContextSchema>;

export const CitizenProfileSchema = z.object({
  sex: z.enum(['female', 'male']),
  citizenship: CitizenshipSchema,
  ageBand: AgeBandSchema,
  employmentStatus: EmploymentStatusSchema,
  povertyStatus: PovertyStatusSchema,
  belowMeanExpenditure: z.boolean(),
  hasInternet: z.boolean(),
  incomePercentile: z.number().int().min(1).max(100),
  stateContext: CitizenStateContextSchema.optional(),
  provenance: z.record(z.string(), z.enum(['data', 'assumed'])).optional(),
});
export type CitizenProfile = z.infer<typeof CitizenProfileSchema>;

export const CitizenSchema = z.object({
  id: z.string(),                                    // "CZ-SWK-0042"
  name: z.string(),                                  // human face, never used by the engine
  story: z.string(),
  facts: z.array(FactSchema),
  origin: z.enum(['pairwise', 'stratified', 'architect', 'private_row']),
  round: z.number(),
  createdInVersion: z.number(),
  profile: CitizenProfileSchema.optional(),
});
export type Citizen = z.infer<typeof CitizenSchema>;

// AI output: one proposed citizen. Code assigns every fact's source, so the AI never sends it.
export const CitizenProposalSchema = z.object({
  name: z.string(),
  story: z.string(),
  facts: z.array(FactSchema.omit({ source: true })),
});
export type CitizenProposal = z.infer<typeof CitizenProposalSchema>;
