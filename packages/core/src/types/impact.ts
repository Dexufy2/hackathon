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
});
export type ImpactDelta = z.infer<typeof ImpactDeltaSchema>;
