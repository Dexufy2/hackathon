import { z } from 'zod';
import {
  describeCitizen, levelOf, ok,
  type AiCall, type Citizen, type ClauseId, type FactorKey, type Journey, type JourneyStep, type PolicyModel, type Result,
} from '@civic/core';
import { callForJson } from '../bedrockService.js';

// The AI Citizen Reasoner: gives its view on one case the rules couldn't decide because the policy leaves a
// rule unclear. The outcome stays 'unknown'; the view only raises a "Needs your judgement" issue. The citizen
// is described by factor levels, code labels and journey steps: never a name, story, id or raw fact.

export interface JudgeInput { model: PolicyModel; citizen: Citizen; journey: Journey }
export type Judgement = z.infer<typeof JudgementSchema>;
type SpendLog = (call: AiCall) => void;

const JudgementSchema = z.object({
  assessment: z.enum(['likely_route', 'likely_blocked', 'cannot_tell']),
  reasoning: z.string().min(1),
  clauseIds: z.array(z.string()),
});

// The state is left out: no rule depends on it, and in private mode it comes from the officer's file.
const DESCRIBED_FACTORS: FactorKey[] = ['incomeBand', 'ageBand', 'appAccess', 'counterReachable', 'hasHelper', 'onRecipientList', 'actsOnDay'];

const SYSTEM = `You help a programme officer with one case that a rules engine could not decide, because the policy leaves a rule unclear.

Hard rules:
1. You never decide the outcome. Give your view only: likely_route when the policy most likely leaves this person a way to get the aid, likely_blocked when it most likely does not, cannot_tell when the text gives no basis either way.
2. Rely only on the policy clauses given. reasoning is two or three plain-English sentences that say which words you relied on and what stays unclear.
3. clauseIds lists the clause numbers you relied on. Never invent a clause number.
4. Answer only by calling the tool.`;

/** Describes the person by the levels of the factors that apply, such as "incomeBand: below". */
function describeLevels(input: JudgeInput): string[] {
  return DESCRIBED_FACTORS.flatMap((key) => {
    const level = levelOf(key, input.model, input.citizen);
    return level === null ? [] : [`- ${key}: ${level}`];
  });
}

/** Describes one journey step by its label, clause and result. Only an unknown step keeps its sentence:
 * that sentence is a fixed template, while other steps can quote the citizen's own figures. */
function describeStep(step: JourneyStep): string {
  const clause = step.clauseId ? ` (clause ${step.clauseId})` : '';
  const detail = step.result === 'unknown' ? `. ${step.detail}` : '';
  return `- ${step.label}${clause}: ${step.result}${detail}`;
}

/** Builds the prompt: the policy, the unclear rule, the person's levels and labels, and their journey. */
function buildPrompt(input: JudgeInput): string {
  const { model, citizen, journey } = input;
  const rule = model.rules.find((r) => r.id === journey.unknownCause?.ruleId);
  const labels = describeCitizen(citizen);
  return [
    `Policy clauses:\n${model.clauses.map((c) => `Clause ${c.id}:\n${c.text}`).join('\n\n')}`,
    `The unclear rule, as read from clause ${journey.unknownCause?.clauseId ?? 'unknown'}:\n${JSON.stringify(rule ?? null)}`,
    `The person, described by test levels:\n${describeLevels(input).join('\n')}`,
    `Labels: ${labels.length > 0 ? labels.join('; ') : 'none'}`,
    `Their journey through the rules:\n${journey.steps.map(describeStep).join('\n')}`,
    'Outcome decided by the rules engine: unknown. Give your view.',
  ].join('\n\n');
}

/** Asks the fast model for its view on one policy_unclear journey; clause numbers the policy doesn't have are dropped. */
export async function judgeUnknown(input: JudgeInput, onSpend?: SpendLog): Promise<Result<{ data: Judgement; call: AiCall }>> {
  const asked = await callForJson({
    purpose: 'citizen judgement', tier: 'fast', system: SYSTEM, prompt: buildPrompt(input),
    schema: JudgementSchema, toolName: 'record_judgement', maxTokens: 800, onSpend,
  });
  if (!asked.ok) return asked;
  const known = new Set<ClauseId>(input.model.clauses.map((clause) => clause.id));
  const clauseIds = asked.data.data.clauseIds.filter((id) => known.has(id));
  return ok({ data: { ...asked.data.data, clauseIds }, call: asked.data.call });
}
