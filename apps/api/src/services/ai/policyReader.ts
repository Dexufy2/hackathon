import { z } from 'zod';
import {
  ClauseReadingSchema, PolicyRuleSchema, ReadingChunkSchema, ok,
  type AiCall, type Clause, type ClauseId, type PolicyModel, type PolicyRule, type Question, type ReadingChunk, type Result,
} from '@civic/core';
import { callForJson } from '../bedrockService.js';

// The AI policy reader: reads clauses into rules in the fixed format, rereads clauses the officer rewrote, and
// rewrites clauses the officer clarified.

export interface ReadingContext { title: string; definitions: Clause[] }
export type AnswerUpdate = z.infer<typeof AnswerUpdateSchema>;
type SpendLog = (call: AiCall) => void;

// Not registered or given a meta id: z.toJSONSchema must inline everything for Bedrock.
const AnswerUpdateSchema = z.object({ rules: z.array(PolicyRuleSchema), readings: z.array(ClauseReadingSchema) });

const RULE_FORMAT = `Rule format. Every rule has an id (R plus the clause ID, such as R4, or R4b for a second rule in clause 4), its clauseId, a quote and a source. Kinds:
- eligibility: one category of people the aid covers. category names it, such as "Household". Every condition must hold: householdIncome (RM per month), age (years) or eligibleChildren (a count), compared with <, <=, >, >= or ==; or householdType "in" a list of married, single_parent, widowed, divorced, single. A person is covered when any one category holds, so a category needs at least one condition: when a requirement cannot be written with these fields, leave the rule out, mark the clause "unclear" and ask a question.
- list_required: the person must already be on a recipient list. appealAvailable is true or false only when the clause says so, otherwise "unknown".
- step: something the person must do to get the aid. stepName is a short verb such as "acknowledge"; order counts from 1; channels lists the ways the clause allows: app, counter, phone, agent; proxyAllowed says whether someone else may do it for them: true or false only when the clause says so, otherwise "unknown".
- deadline: a step must be done in time. stepName matches the step's stepName; lateOutcome is "excluded" when acting late loses the aid, otherwise "unknown".
A reading gives one clause's status: "rule" when it sets one or more rules above, "no_rule" when it sets none (purpose, background, amounts, payment dates, contacts), "unclear" when you cannot tell what it requires. plainSummary is one short plain-English sentence. quotes are the exact words you relied on.`;

const READ_SYSTEM = `You read a government household cash-aid policy for a programme officer and turn each clause into rules a computer can check.

${RULE_FORMAT}

Hard rules:
1. Give exactly one reading for every clause ID you are given, and nothing about any other clause. Never invent a clause number.
2. Copy every quote word for word from the clause text. Never paraphrase inside a quote.
3. Never guess. When a clause leaves a field open, write "unknown" in that field, or leave the rule out and mark the clause "unclear", and ask a question instead.
4. A question names its clauseId, asks one plain question the officer can answer, and gives proposedReading: one sentence saying how your rules read the clause now. Confirming the question keeps your rules exactly as written. Leave answer out.
5. Every rule's source is "document". Answer only by calling the tool.`;

const APPLY_SYSTEM = `You update the reading of a government household cash-aid policy after a programme officer answered questions about it.

${RULE_FORMAT}

How to use the answers:
- "clarify": the officer's own words settle the question. Change that clause's rules and reading to match them.
- "confirm": the proposed reading stands. Keep those rules as they are.
- "not_sure": nobody knows yet. Keep that clause's rules, but write "unknown" in every field the question is about that accepts it: lateOutcome, appealAvailable and proxyAllowed. When the question is about something that cannot be "unknown", such as an income limit or a channel, keep that rule exactly as it is and mark the clause "unclear". Never guess a new value.
Return the complete rules and reading for each clause the answers are about, and nothing about any other clause. Keep a rule's id when you change it. Quotes still copy the clause text word for word. Answer only by calling the tool.`;

/** Formats clauses as labelled blocks of text for a prompt. */
function formatClauses(clauses: Clause[]): string {
  return clauses.map((clause) => `Clause ${clause.id} (page ${clause.page}):\n${clause.text}`).join('\n\n');
}

/** Builds the reading prompt: the title, any definitions as context, then the clauses to answer. */
function buildReadPrompt(chunk: Clause[], context: ReadingContext): string {
  const definitions = context.definitions.length > 0
    ? `Definitions that apply to every clause (context only, do not answer for them unless listed below):\n${formatClauses(context.definitions)}\n\n`
    : '';
  const ids = chunk.map((clause) => clause.id).join(', ');
  return `Policy: ${context.title}\n\n${definitions}Read these clauses. Answer for exactly these clause IDs: ${ids}.\n\n${formatClauses(chunk)}`;
}

/** Asks the AI to read one chunk of clauses into readings, rules and questions. */
export async function readClauses(chunk: Clause[], context: ReadingContext, onSpend?: SpendLog):
  Promise<Result<{ data: ReadingChunk; call: AiCall }>> {
  return callForJson({
    purpose: 'policy reading', tier: 'reasoning', system: READ_SYSTEM, prompt: buildReadPrompt(chunk, context),
    schema: ReadingChunkSchema, toolName: 'record_reading', maxTokens: 6000, onSpend,
  });
}

/** Builds the rereading prompt: the rest of the policy and its rules as context, then the rewritten clauses to answer. */
function buildRereadPrompt(model: PolicyModel, edited: Clause[]): string {
  const ids = new Set(edited.map((clause) => clause.id));
  const others = model.clauses.filter((clause) => !ids.has(clause.id));
  const otherRules = model.rules.filter((rule) => !ids.has(rule.clauseId));
  return [
    `The rest of the policy, as context only (do not answer for these clauses):\n${formatClauses(others)}`,
    `Rules already read from those clauses (give new rules ids these don't use):\n${JSON.stringify(otherRules)}`,
    `The officer rewrote these clauses. Read them. Answer for exactly these clause IDs: ${[...ids].join(', ')}.\n\n${formatClauses(edited)}`,
  ].join('\n\n');
}

/** Asks the AI to read the rewritten clauses afresh, with the rest of the model as context. */
export async function rereadClauses(model: PolicyModel, edited: Clause[], onSpend?: SpendLog):
  Promise<Result<{ data: ReadingChunk; call: AiCall }>> {
  return callForJson({
    purpose: 'policy rereading', tier: 'reasoning', system: READ_SYSTEM, prompt: buildRereadPrompt(model, edited),
    schema: ReadingChunkSchema, toolName: 'record_reading', maxTokens: 6000, onSpend,
  });
}

/** Describes one answered question for the update prompt. */
function describeAnswer(question: Question): string {
  const proposed = question.proposedReading ? ` Proposed reading: ${question.proposedReading}` : '';
  const words = question.answer?.text ? `: "${question.answer.text}"` : '';
  return `- ${question.text}${proposed} Officer's answer: ${question.answer?.kind ?? 'none'}${words}`;
}

/** Builds the update prompt: each answered clause with its text, current reading, current rules and answers. */
function buildApplyPrompt(model: PolicyModel, answered: Question[]): string {
  const clauseIds = [...new Set(answered.map((question) => question.clauseId))];
  const blocks = clauseIds.map((id) => {
    const clause = model.clauses.filter((c) => c.id === id);
    const reading = model.readings.find((r) => r.clauseId === id);
    const rules = model.rules.filter((rule) => rule.clauseId === id);
    const answers = answered.filter((question) => question.clauseId === id).map(describeAnswer).join('\n');
    return `${formatClauses(clause)}\nCurrent reading: ${JSON.stringify(reading ?? null)}\nCurrent rules: ${JSON.stringify(rules)}\nQuestions and answers:\n${answers}`;
  });
  return `Update the reading of these clauses, ${clauseIds.join(', ')}, from the officer's answers.\n\n${blocks.join('\n\n')}`;
}

/** Serialises a rule without its id and source, so two rules that say the same thing compare equal. */
function contentOf(rule: PolicyRule): string {
  const { id: _id, source: _source, ...content } = rule;
  return JSON.stringify(content);
}

/** Decides a rewritten rule's source: a real change in a clarified clause is the officer's, anything else keeps its earlier source. */
function markSource(rule: PolicyRule, before: PolicyRule[], clarified: Set<ClauseId>): PolicyRule {
  const same = before.find((old) => old.clauseId === rule.clauseId && contentOf(old) === contentOf(rule));
  if (!same && clarified.has(rule.clauseId)) return { ...rule, source: 'officer' };
  const earlier = same ?? before.find((old) => old.clauseId === rule.clauseId && old.id === rule.id);
  return { ...rule, source: earlier?.source ?? 'document' };
}

/** Keeps only the answered clauses' rules and readings, with each rule's source decided by code. Quotes and conditions are checked by the caller. */
function settleUpdate(model: PolicyModel, answered: Question[], update: AnswerUpdate): AnswerUpdate {
  const touched = new Set(answered.map((question) => question.clauseId));
  const clarified = new Set(answered.filter((question) => question.answer?.kind === 'clarify').map((question) => question.clauseId));
  return {
    rules: update.rules.filter((rule) => touched.has(rule.clauseId)).map((rule) => markSource(rule, model.rules, clarified)),
    readings: update.readings.filter((reading) => touched.has(reading.clauseId)),
  };
}

/** Asks the AI to rewrite the clauses the answers touch; only rules a clarify answer changed come back as the officer's. */
export async function applyAnswers(model: PolicyModel, answered: Question[], onSpend?: SpendLog):
  Promise<Result<{ data: AnswerUpdate; call: AiCall }>> {
  const asked = await callForJson({
    purpose: 'policy answers', tier: 'reasoning', system: APPLY_SYSTEM, prompt: buildApplyPrompt(model, answered),
    schema: AnswerUpdateSchema, toolName: 'record_updated_reading', maxTokens: 4000, onSpend,
  });
  if (!asked.ok) return asked;
  return ok({ data: settleUpdate(model, answered, asked.data.data), call: asked.data.call });
}
