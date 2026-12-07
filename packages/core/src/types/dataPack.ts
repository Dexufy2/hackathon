import { z } from 'zod';
import { StateCodeSchema } from './citizen.js';

// Shapes for the DOSM data pack: household income percentiles, household counts, internet access,
// and optional multi-domain indicators per state and for Malaysia.

// One percentile of household income. The top percentile has no upper bound, so its max is null.
export const PercentileBinSchema = z.object({
  p: z.number(),
  min: z.number(),
  max: z.number().nullable(),
});
export type PercentileBin = z.infer<typeof PercentileBinSchema>;

// Publication year and OpenDOSM catalogue URL shared by every domain block.
export const ProvenanceSchema = z.object({
  year: z.number(),
  source: z.string(),
});
export type Provenance = z.infer<typeof ProvenanceSchema>;

export const IncomeStatsSchema = ProvenanceSchema.extend({
  meanMonthlyRm: z.number(),
  medianMonthlyRm: z.number(),
  expenditureMeanMonthlyRm: z.number(),
  gini: z.number(),
});
export type IncomeStats = z.infer<typeof IncomeStatsSchema>;

export const PovertyStatsSchema = ProvenanceSchema.extend({
  absolutePct: z.number(),
  hardcorePct: z.number(),
  relativePct: z.number(),
});
export type PovertyStats = z.infer<typeof PovertyStatsSchema>;

export const InflationStatsSchema = ProvenanceSchema.extend({
  date: z.string(),
  overallYoyPct: z.number(),
  foodYoyPct: z.number(),
  housingYoyPct: z.number(),
  healthYoyPct: z.number(),
  transportYoyPct: z.number(),
});
export type InflationStats = z.infer<typeof InflationStatsSchema>;

export const DemographicsStatsSchema = ProvenanceSchema.extend({
  totalPopulation: z.number(),
  youthSharePct: z.number(),
  workingAgeSharePct: z.number(),
  seniorSharePct: z.number(),
  femaleSharePct: z.number(),
  citizenSharePct: z.number(),
});
export type DemographicsStats = z.infer<typeof DemographicsStatsSchema>;

export const LabourStatsSchema = ProvenanceSchema.extend({
  participationRatePct: z.number(),
  unemploymentRatePct: z.number(),
  employed: z.number(),
  unemployed: z.number(),
  outsideLabourForce: z.number(),
  femaleParticipationRatePct: z.number(),
});
export type LabourStats = z.infer<typeof LabourStatsSchema>;

export const EducationStatsSchema = ProvenanceSchema.extend({
  primaryCompletionPct: z.number(),
  lowerSecondaryCompletionPct: z.number(),
  upperSecondaryCompletionPct: z.number(),
});
export type EducationStats = z.infer<typeof EducationStatsSchema>;

export const HealthcareBedsStatsSchema = ProvenanceSchema.extend({
  totalBeds: z.number(),
  bedsPer10kPop: z.number(),
});
export type HealthcareBedsStats = z.infer<typeof HealthcareBedsStatsSchema>;

export const HealthcareStaffStatsSchema = ProvenanceSchema.extend({
  totalStaff: z.number(),
  doctors: z.number(),
  nurses: z.number(),
  staffPer10kPop: z.number(),
});
export type HealthcareStaffStats = z.infer<typeof HealthcareStaffStatsSchema>;

export const EconomyStatsSchema = ProvenanceSchema.extend({
  realGdpRmMillion: z.number(),
  servicesPct: z.number(),
  manufacturingPct: z.number(),
  agriculturePct: z.number(),
  constructionPct: z.number(),
  miningPct: z.number(),
});
export type EconomyStats = z.infer<typeof EconomyStatsSchema>;

export const StateDomainsSchema = z.object({
  income: IncomeStatsSchema.optional(),
  poverty: PovertyStatsSchema.optional(),
  inflation: InflationStatsSchema.optional(),
  demographics: DemographicsStatsSchema.optional(),
  labour: LabourStatsSchema.optional(),
  education: EducationStatsSchema.optional(),
  hospitalBeds: HealthcareBedsStatsSchema.optional(),
  healthcareStaff: HealthcareStaffStatsSchema.optional(),
  economy: EconomyStatsSchema.optional(),
});
export type StateDomains = z.infer<typeof StateDomainsSchema>;

export const StateDataSchema = z.object({
  code: StateCodeSchema,
  name: z.string(),
  region: z.enum(['west', 'east']),
  incomeYear: z.number(),
  incomePercentiles: z.array(PercentileBinSchema),
  households: z.object({ year: z.number(), count: z.number() }).optional(),
  internetAccessPct: z.object({ year: z.number(), value: z.number() }).optional(),
  sources: z.array(z.string()),
  domains: StateDomainsSchema.optional(),
});
export type StateData = z.infer<typeof StateDataSchema>;

// The whole country: the same figures as a state, coded 'MY', with no region.
export const NationalDataSchema = StateDataSchema.omit({ region: true }).extend({ code: z.literal('MY') });
export type NationalData = z.infer<typeof NationalDataSchema>;

export const DataPackSchema = z.object({
  builtAt: z.string(),
  national: NationalDataSchema,
  states: z.array(StateDataSchema),
});
export type DataPack = z.infer<typeof DataPackSchema>;
