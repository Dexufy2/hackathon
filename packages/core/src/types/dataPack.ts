import { z } from 'zod';
import { StateCodeSchema } from './citizen.js';

// Shapes for the DOSM data pack: household income percentiles, household counts and internet access per state.

export const PercentileBinSchema = z.object({
  p: z.number(),
  min: z.number(),
  max: z.number(),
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

export const DataPackSchema = z.object({
  builtAt: z.string(),
  national: StateDataSchema,
  states: z.array(StateDataSchema),
});
export type DataPack = z.infer<typeof DataPackSchema>;
