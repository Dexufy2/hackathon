import { z } from 'zod';
import { StateCodeSchema } from './citizen.js';

// Shapes for OpenDOSM-weighted population impact projections and Before/After version deltas.

export const OutcomeCountSchema = z.object({
  pct: z.number(),
  households: z.number(),
  sampleCount: z.number(),
});
export type OutcomeCount = z.infer<typeof OutcomeCountSchema>;

export const OutcomeBreakdownSchema = z.object({
  eligible: OutcomeCountSchema,
  blocked: OutcomeCountSchema,
  notCovered: OutcomeCountSchema,
  unclear: OutcomeCountSchema,
});
export type OutcomeBreakdown = z.infer<typeof OutcomeBreakdownSchema>;

export const StateImpactSchema = z.object({
  state: StateCodeSchema,
  stateName: z.string(),
  totalHouseholds: z.number(),
  sampleSize: z.number(),
  outcomes: OutcomeBreakdownSchema,
});
export type StateImpact = z.infer<typeof StateImpactSchema>;

export const VulnerableGroupKeySchema = z.enum([
  'hardcore_poverty',
  'senior',
  'no_internet',
  'unemployed',
  'non_citizen',
]);
export type VulnerableGroupKey = z.infer<typeof VulnerableGroupKeySchema>;

export const VulnerableGroupImpactSchema = z.object({
  key: VulnerableGroupKeySchema,
  label: z.string(),
  labelBm: z.string(),
  sampleSize: z.number(),
  projectedHouseholds: z.number(),
  outcomes: OutcomeBreakdownSchema,
});
export type VulnerableGroupImpact = z.infer<typeof VulnerableGroupImpactSchema>;

export const ImpactMethodSchema = z.enum(['statistical_microsimulation', 'citizen_sample']);
export type ImpactMethod = z.infer<typeof ImpactMethodSchema>;

// When who is covered depends on facts the app can't check, households are assumed to qualify so their later steps
// can be tested (the same rule as runJourney's `assumed`). None of them counts as Can claim, and their Blocked share is
// an upper bound: the households that really qualify are a subset, so the true number can only be lower.
export const AssumedCoverageSchema = z.object({
  /** The facts assumed, in the words the reading used, such as "Vehicle ownership". */
  unchecked: z.array(z.string()),
  /** Weighted households whose outcome rests on the assumption, and their share of all households. */
  households: z.number(),
  pct: z.number(),
  /** Of the Blocked households, how many rest on the assumption. */
  blockedHouseholds: z.number(),
});
export type AssumedCoverage = z.infer<typeof AssumedCoverageSchema>;

export const PopulationImpactSchema = z.object({
  sampleSize: z.number(),
  totalHouseholds: z.number(),
  statesIncluded: z.array(StateCodeSchema),
  overall: OutcomeBreakdownSchema,
  byState: z.array(StateImpactSchema),
  vulnerableGroups: z.array(VulnerableGroupImpactSchema),
  dataYear: z.number(),
  method: ImpactMethodSchema.optional(),
  caveat: z.string().optional(),
  assumedCoverage: AssumedCoverageSchema.optional(),
});
export type PopulationImpact = z.infer<typeof PopulationImpactSchema>;

export const StateImpactDeltaSchema = z.object({
  state: StateCodeSchema,
  stateName: z.string(),
  eligibleHouseholdsDelta: z.number(),
  blockedHouseholdsDelta: z.number(),
});
export type StateImpactDelta = z.infer<typeof StateImpactDeltaSchema>;

export const ImpactDeltaSchema = z.object({
  fromVersion: z.number(),
  toVersion: z.number(),
  eligibleHouseholdsDelta: z.number(),
  eligiblePctDelta: z.number(),
  blockedHouseholdsDelta: z.number(),
  blockedPctDelta: z.number(),
  notCoveredHouseholdsDelta: z.number(),
  notCoveredPctDelta: z.number(),
  unclearHouseholdsDelta: z.number(),
  unclearPctDelta: z.number(),
  byStateDelta: z.array(StateImpactDeltaSchema),
  /** True when either side's estimate assumed who is covered, so its Blocked figures are upper bounds. */
  assumedCoverage: z.boolean().optional(),
});
export type ImpactDelta = z.infer<typeof ImpactDeltaSchema>;
