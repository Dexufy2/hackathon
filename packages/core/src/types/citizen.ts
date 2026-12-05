import { z } from 'zod';

// Shapes for synthetic citizens and the facts the rules engine reads about them.

export const StateCodeSchema = z.enum(['JHR', 'KDH', 'KTN', 'MLK', 'NSN', 'PHG', 'PRK', 'PLS', 'PNG', 'SGR', 'TRG', 'KUL', 'PJY', 'SBH', 'SWK', 'LBN']);
export type StateCode = z.infer<typeof StateCodeSchema>;

export const HouseholdTypeSchema = z.enum(['married', 'single_parent', 'widowed', 'divorced', 'single']);
export type HouseholdType = z.infer<typeof HouseholdTypeSchema>;

export const FactKeySchema = z.enum([
  'state', 'householdIncome', 'age', 'householdType', 'eligibleChildren',
  'onRecipientList', 'appAccess', 'counterReachable', 'hasHelper', 'actsOnDay',
]);
export type FactKey = z.infer<typeof FactKeySchema>;

export const FactValueSchema = z.union([z.string(), z.number(), z.boolean()]);
export type FactValue = z.infer<typeof FactValueSchema>;

// value may also be the string 'unknown'; FactValueSchema already accepts it.
// appAccess: 'usable' | 'not_usable'; counterReachable, hasHelper, onRecipientList: boolean; actsOnDay: 'in_window' | 'after_deadline'
export const FactSchema = z.object({
  key: FactKeySchema,
  value: FactValueSchema,
  source: z.enum(['data', 'assumed', 'unknown']),
  note: z.string().optional(),
  evidenceRef: z.string().optional(),
});
export type Fact = z.infer<typeof FactSchema>;

export const CitizenSchema = z.object({
  id: z.string(),                                    // "CZ-SWK-0042"
  name: z.string(),                                  // human face, never used by the engine
  story: z.string(),
  facts: z.array(FactSchema),
  origin: z.enum(['pairwise', 'architect', 'private_row']),
  round: z.number(),
  createdInVersion: z.number(),
});
export type Citizen = z.infer<typeof CitizenSchema>;

// AI output: one proposed citizen. Code assigns every fact's source, so the AI never sends it.
export const CitizenProposalSchema = z.object({
  name: z.string(),
  story: z.string(),
  facts: z.array(FactSchema.omit({ source: true })),
});
export type CitizenProposal = z.infer<typeof CitizenProposalSchema>;
