import { z } from 'zod';
import {
  ok,
  type AiCall, type Citizen, type Clause, type ClauseId, type Issue, type Journey, type JourneyStep, type Outcome, type PolicyModel,
  type Result,
} from '@civic/core';
import { callForJson, type Prompt } from '../bedrockService.js';
import { screenWithGuardrail } from '../guardrailService.js';
import { describeForJudge } from './judgeDescription.js';
import { ISSUE_EXPLAINER_SYSTEM } from './prompts.js';

// "Ask about this issue": the fast model answers the officer's question from the issue's clause and at most 5 of its
// test citizens' journeys, and says it doesn't know otherwise. A citizen is described by factor levels, code labels
// and journey steps: never a name, story, id or raw value, so a person from a private list reaches Bedrock only as
// levels and labels.

export interface Witness { citizen: Citizen; journey: Journey }
export interface AskInput { model: PolicyModel; issue: Issue; clause: Clause; witnesses: Witness[]; question: string }
export type IssueAnswer = z.infer<typeof AnswerSchema>;
type SpendLog = (call: AiCall) => void;

const MAX_WITNESSES = 5;

const AnswerSchema = z.object({
  answer: z.string().min(1),
  clauseIds: z.array(z.string()),
});

const OUTCOME_WORDS: Record<Outcome, string> = {
  route_open: 'Can claim', blocked: 'Blocked', excluded: 'Not covered by this policy', unknown: 'Unknown',
};

/** Describes one journey step by its label, clause and result. Its sentence is kept only when it is a fixed template:
 * a decided coverage step quotes the person's own figures, and a step whose rule can't be found is not trusted. */
function describeStep(model: PolicyModel, step: JourneyStep): string {
  const rule = model.rules.find((r) => r.id === step.ruleId);
  const templated = step.result === 'unknown' || (rule !== undefined && rule.kind !== 'eligibility');
  const clause = step.clauseId ? ` (clause ${step.clauseId})` : '';
  return `- ${step.label}${clause}: ${step.result}${templated ? `. ${step.detail}` : ''}`;
}

/** Describes one test citizen as "Person n": factor levels, code labels, the decided outcome and the journey steps. */
function describeWitness(model: PolicyModel, witness: Witness, n: number): string {
  const { levels, labels } = describeForJudge(model, witness.citizen);
  return [
    `Person ${n}, described by test levels: ${levels.length > 0 ? levels.join(', ') : 'none'}`,
    `Labels: ${labels.length > 0 ? labels.join('; ') : 'none'}`,
    `Outcome decided by the rules engine: ${OUTCOME_WORDS[witness.journey.outcome]}`,
    `Journey:\n${witness.journey.steps.map((step) => describeStep(model, step)).join('\n')}`,
  ].join('\n');
}

/** Lists which people each test level and outcome is true of, worked out here because the model miscounts people. */
function groupFacts(model: PolicyModel, witnesses: Witness[]): string {
  const groups = new Map<string, number[]>();
  witnesses.forEach((witness, i) => {
    const facts = [...describeForJudge(model, witness.citizen).levels, `outcome ${OUTCOME_WORDS[witness.journey.outcome]}`];
    for (const fact of new Set(facts)) groups.set(fact, [...(groups.get(fact) ?? []), i + 1]);
  });
  return [...groups]
    .map(([fact, people]) => `- ${fact}: ${people.length === witnesses.length ? `all ${people.length} shown` : `Person ${people.join(', Person ')}`}`)
    .join('\n');
}

/** Builds the prompt: the issue title, its clause, at most 5 test citizens and the officer's question. The question is
 * marked as the officer's words, so the guardrail checks it and not the clause. */
function buildPrompt(input: AskInput): Prompt {
  const shown = input.witnesses.slice(0, MAX_WITNESSES);
  const witnesses = shown.map((witness, i) => describeWitness(input.model, witness, i + 1));
  const context = [
    `Issue: ${input.issue.title}`,
    `Clause ${input.clause.id}:\n${input.clause.text}`,
    `Test citizens this issue affects:\n${witnesses.length > 0 ? witnesses.join('\n\n') : 'None.'}`,
    ...(shown.length > 1 ? [`Who each fact is true of:\n${groupFacts(input.model, shown)}`] : []),
  ].join('\n\n');
  return [`${context}\n\nThe officer's question:\n`, { officer: input.question }];
}

/** Asks the fast model about one issue; clause numbers the policy doesn't have are dropped from the answer. The answer
 * comes back in a tool call, which the request's guardrail never checks, so the guardrail screens it before it is shown;
 * a blocked answer is still reported through onSpend. */
export async function answerAboutIssue(input: AskInput, onSpend?: SpendLog): Promise<Result<{ data: IssueAnswer; call: AiCall }>> {
  const asked = await callForJson({
    purpose: 'ask about an issue', tier: 'fast', system: ISSUE_EXPLAINER_SYSTEM, prompt: buildPrompt(input),
    schema: AnswerSchema, toolName: 'answer_question', maxTokens: 700, onSpend,
  });
  if (!asked.ok) return asked;
  const screened = await screenWithGuardrail(asked.data.data.answer, 'OUTPUT', 'ask about an issue');
  if (!screened.ok) {
    onSpend?.({ ...asked.data.call, output: { failed: screened.kind ?? 'blocked', raw: null } });
    return screened;
  }
  const known = new Set<ClauseId>(input.model.clauses.map((clause) => clause.id));
  const clauseIds = asked.data.data.clauseIds.filter((id) => known.has(id));
  return ok({ data: { answer: asked.data.data.answer, clauseIds }, call: asked.data.call });
}
