import { z } from 'zod';
import { HouseholdTypeSchema } from './citizen.js';

// Shapes for a policy as read from its PDF: clauses, the rules found in them, and open questions.
// Never .register() or .meta({ id }) these schemas: z.toJSONSchema must inline everything (Bedrock rejects $ref).

export type ClauseId = string;                       // "1", "2.1", "P3"

export const ClauseSchema = z.object({
  id: z.string(),
  text: z.string(),
  page: z.number(),
  heading: z.string().optional(),
});
export type Clause = z.infer<typeof ClauseSchema>;

export const ChannelSchema = z.enum(['app', 'counter', 'phone', 'agent']);
export type Channel = z.infer<typeof ChannelSchema>;

export const NumFieldSchema = z.enum(['householdIncome', 'age', 'eligibleChildren']);
export type NumField = z.infer<typeof NumFieldSchema>;

export const ConditionSchema = z.discriminatedUnion('field', [
  z.object({ field: NumFieldSchema, op: z.enum(['<', '<=', '>', '>=', '==']), value: z.number() }),
  z.object({ field: z.literal('householdType'), op: z.literal('in'), values: z.array(HouseholdTypeSchema) }),
]);
export type Condition = z.infer<typeof ConditionSchema>;

const UnknownSchema = z.literal('unknown');

const RuleBaseSchema = z.object({
  id: z.string(),
  clauseId: z.string(),
  quote: z.string(),
  source: z.enum(['document', 'officer']),
});

export const PolicyRuleSchema = z.discriminatedUnion('kind', [
  RuleBaseSchema.extend({
    kind: z.literal('eligibility'),
    category: z.string(),
    conditions: z.array(ConditionSchema),
  }),
  RuleBaseSchema.extend({
    kind: z.literal('list_required'),
    appealAvailable: z.union([z.boolean(), UnknownSchema]),
  }),
  RuleBaseSchema.extend({
    kind: z.literal('step'),
    stepName: z.string(),
    order: z.number(),
    channels: z.array(ChannelSchema),
    proxyAllowed: z.union([z.boolean(), UnknownSchema]),
  }),
  RuleBaseSchema.extend({
    kind: z.literal('deadline'),
    stepName: z.string(),
    lateOutcome: z.enum(['excluded', 'unknown']),
  }),
]);
export type PolicyRule = z.infer<typeof PolicyRuleSchema>;

export const ClauseStatusSchema = z.enum(['rule', 'no_rule', 'unclear']);
export type ClauseStatus = z.infer<typeof ClauseStatusSchema>;

export const ClauseReadingSchema = z.object({
  clauseId: z.string(),
  status: ClauseStatusSchema,
  plainSummary: z.string(),                          // one sentence, plain English
  quotes: z.array(z.string()),                       // exact words relied on
  ruleIds: z.array(z.string()),
});
export type ClauseReading = z.infer<typeof ClauseReadingSchema>;

export const QuestionSchema = z.object({
  id: z.string(),
  clauseId: z.string(),
  text: z.string(),
  proposedReading: z.string().optional(),            // what Confirm would accept
  answer: z.object({
    kind: z.enum(['confirm', 'clarify', 'not_sure']),
    text: z.string().optional(),
  }).optional(),
});
export type Question = z.infer<typeof QuestionSchema>;

export const PolicyModelSchema = z.object({
  family: z.literal('household_cash_aid'),
  clauses: z.array(ClauseSchema),
  readings: z.array(ClauseReadingSchema),
  rules: z.array(PolicyRuleSchema),
  questions: z.array(QuestionSchema),
});
export type PolicyModel = z.infer<typeof PolicyModelSchema>;

// The AI output shape for one chunk of clauses.
export const ReadingChunkSchema = z.object({
  readings: z.array(ClauseReadingSchema),
  rules: z.array(PolicyRuleSchema),
  questions: z.array(QuestionSchema),
});
export type ReadingChunk = z.infer<typeof ReadingChunkSchema>;
