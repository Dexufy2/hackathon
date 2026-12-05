import { z } from 'zod';
import { StateCodeSchema } from './citizen.js';

// Shapes for the DOSM data pack: household income percentiles, household counts and internet access per state.

// One percentile of household income. The top percentile has no upper bound, so its max is null.
export const PercentileBinSchema = z.object({
  p: z.number(),
  min: z.number(),
  max: z.number().nullable(),
});
export type PercentileBin = z.infer<typeof PercentileBinSchema>;

export const StateDataSchema = z.object({
  code: StateCodeSchema,
  name: z.string(),
  region: z.enum(['west', 'east']),
  incomeYear: z.number(),
  incomePercentiles: z.array(PercentileBinSchema),
  households: z.object({ year: z.number(), count: z.number() }).optional(),
  internetAccessPct: z.object({ year: z.number(), value: z.number() }).optional(),
  sources: z.array(z.string()),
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
