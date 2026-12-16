import { z } from 'zod';
import {
  ClauseReadingSchema, PolicyRuleSchema, ReadingChunkSchema, ok,
  type AiCall, type Clause, type ClauseId, type PolicyModel, type PolicyRule, type Question, type ReadingChunk, type Result,
} from '@civic/core';
import { callForJson, type OfficerText, type Prompt } from '../bedrockService.js';

// The AI policy reader: reads clauses into rules in the fixed format, rereads clauses the officer rewrote, and
// rewrites clauses the officer clarified. Uses Bedrock prompt caching on system prompts, tool schemas, and static context.

export interface ReadingContext { title: string; definitions: Clause[] }
export type AnswerUpdate = z.infer<typeof AnswerUpdateSchema>;
type SpendLog = (call: AiCall) => void;

// Not registered or given a meta id: z.toJSONSchema must inline everything for Bedrock.
const AnswerUpdateSchema = z.object({ rules: z.array(PolicyRuleSchema), readings: z.array(ClauseReadingSchema) });

const RULE_FORMAT = `Rule format. Every rule has an id (R plus the clause ID, such as R4, or R4b for a second rule in clause 4), its clauseId, a quote and a source. Kinds:
- eligibility: one category of people the aid covers. category names it in plain English, such as "Household". Every condition must hold: householdIncome (RM per month), age (years) or eligibleChildren (a count), compared with <, <=, >, >= or ==; householdType "in" a list of married, single_parent, widowed, divorced, single; citizenship "in" a list of citizen, non_citizen; or state "in" a list of state codes: JHR Johor, KDH Kedah, KTN Kelantan, MLK Melaka, NSN Negeri Sembilan, PHG Pahang, PRK Perak, PLS Perlis, PNG Pulau Pinang, SGR Selangor, TRG Terengganu, KUL Kuala Lumpur, PJY Putrajaya, SBH Sabah, SWK Sarawak, LBN Labuan. A person is covered when any one category holds, so a category needs at least one condition. Set requiredForAll to true on a rule that everyone covered must also meet whatever their category, such as being a citizen or living in a state; leave it out on a category.
- list_required: the person must already be on a recipient list. appealAvailable is true or false only when the clause says so, otherwise "unknown".
- step: something the person must do to get the aid. stepName is a short plain-English verb such as "acknowledge"; order counts from 1; channels lists the ways the clause allows: app, counter, phone, agent; proxyAllowed says whether someone else may do it for them: true or false only when the clause says so, otherwise "unknown".
- deadline: a step must be done in time. stepName matches the step's stepName; lateOutcome is "excluded" when acting late loses the aid, otherwise "unknown".
A reading gives one clause's status: "rule" when it sets one or more rules above, "no_rule" when it sets none (purpose, background, amounts, payment dates, contacts), "unclear" when you cannot tell what it requires. plainSummary is one short plain-English sentence. quotes are the exact verbatim words you relied on. notModelled lists, each in a few plain-English words, every requirement of the clause that the fields above cannot check, such as holding a particular identity card or showing proof of registration: leave such a requirement out of the rules and ask no question about it. A clause whose requirements are all in notModelled has status "no_rule".`;

// How to read who is covered, shared by the first reading and the update after answers. General wording only; the
// examples are made up and must not echo any real policy.
const COVERAGE_RULES = `How to read who is covered:
- Requirements for everyone. A sentence that applies to every applicant (such as "Applicants must be citizens living in the State of X") or a clause that limits where the policy applies (a geographical scope that names states or regions included or excluded) gives ONE eligibility rule with requiredForAll true, quoting those words, with the citizenship and state conditions it sets. For a scope that excludes states, list every state left in. Peninsular Malaysia (Semenanjung) is JHR KDH KTN MLK NSN PHG PRK PLS PNG SGR TRG KUL PJY; East Malaysia is SBH SWK LBN. Never copy such a requirement into only some categories.
- Household type. When a category's words name a marital or household status (spouse, married, single, unmarried, widow or widower, divorced, single parent; in Bahasa Melayu pasangan, berkahwin, bujang, janda, duda, balu, ibu tunggal), that category must have a householdType condition. "Without a spouse" means single, widowed or divorced. "Single individuals" means single unless the words also name widowed or divorced people.
- Variants that need a fact you cannot check. Words such as "(or aged 18 to 65 for people with a disability)" describe a variant of the same category that depends on disability, student status, vehicle ownership, an occupation or registration with an agency or registry. Never make such a variant its own category and never widen the main category's conditions to fit it: keep the main category as written and put the variant in notModelled.
- Exclusions and rejections you cannot check (such as "full-time students are excluded" or "records that do not match are rejected") always go in notModelled, so nothing is silently left out.
- A benefit or credit that expires or is forfeited by a date gives a deadline rule with lateOutcome "excluded" and a stepName for using it.
- Never ask a question the clause's own words already answer. Ask only about what the words leave open.`;

const LANGUAGE_CONTRACT = `Language and formatting contract:
- Source clauses may be written in English or Bahasa Melayu, and may include Markdown pipe tables (| ... |) and visual notes ([Diagram: ...]).
- Write ALL extracted outputs — plainSummary, rule category, stepName, officer questions, and proposedReading — in plain English.
- Copy every quote word for word (verbatim) from the clause text in its original language (Bahasa Melayu or English). Never translate or paraphrase inside a quote.
- In a table, quote one cell at a time: never join words from different cells or add punctuation between them. A rule may quote the cell that names its category.`;

const READ_SYSTEM = `You read a government household cash-aid policy for a programme officer and turn each clause into rules a computer can check.

${RULE_FORMAT}

${COVERAGE_RULES}

${LANGUAGE_CONTRACT}

Hard rules:
1. Give exactly one reading for every clause ID you are given, and nothing about any other clause. Never invent a clause number.
2. Copy every quote word for word from the clause text in its original language. Never translate or paraphrase inside a quote.
3. Never guess. When a clause leaves a field open, write "unknown" in that field, or leave the rule out and mark the clause "unclear", and ask a question instead.
4. A question names its clauseId, asks one plain-English question the officer can answer, and gives proposedReading: one plain-English sentence saying how your rules read the clause now. Confirming the question keeps your rules exactly as written. Leave answer out.
5. Every rule's source is "document". Answer only by calling the tool.`;

const APPLY_SYSTEM = `You update the reading of a government household cash-aid policy after a programme officer answered questions about it.

${RULE_FORMAT}

${COVERAGE_RULES}

${LANGUAGE_CONTRACT}

How to use the answers:
- "clarify": the officer's own words settle the question. Change that clause's rules and reading to match them.
- "confirm": the proposed reading stands. Keep those rules as they are.
- "not_sure": nobody knows yet. Keep that clause's rules, but write "unknown" in every field the question is about that accepts it: lateOutcome, appealAvailable and proxyAllowed. When the question is about something that cannot be "unknown", such as an income limit or a channel, keep that rule exactly as it is and mark the clause "unclear". Never guess a new value.
Return the complete rules and reading for each clause the answers are about, and nothing about any other clause. Keep a rule's id when you change it. Write plainSummary, category and stepName in plain English; quotes still copy the clause text word for word in its original language. Answer only by calling the tool.`;

/** Formats clauses as labelled blocks of text for a prompt. */
function formatClauses(clauses: Clause[]): string {
  return clauses.map((clause) => `Clause ${clause.id} (page ${clause.page}):\n${clause.text}`).join('\n\n');
}

/** Builds the static cached prefix shared across all chunks of a policy: title and definitions clauses. */
function buildReadCachedContext(context: ReadingContext): string {
  const definitions = context.definitions.length > 0
    ? `\n\nDefinitions that apply to every clause (context only, do not answer for them unless listed below):\n${formatClauses(context.definitions)}`
    : '';
  return `Policy: ${context.title}${definitions}`;
}

/** Builds the dynamic per-chunk prompt containing only the target clauses to read. */
function buildReadPrompt(chunk: Clause[]): string {
  const ids = chunk.map((clause) => clause.id).join(', ');
  return `Read these clauses. Answer for exactly these clause IDs: ${ids}.\n\n${formatClauses(chunk)}`;
}

/** Asks the AI to read one chunk of clauses into readings, rules and questions, with prompt caching enabled. */
export async function readClauses(chunk: Clause[], context: ReadingContext, onSpend?: SpendLog):
  Promise<Result<{ data: ReadingChunk; call: AiCall }>> {
  return callForJson({
    purpose: 'policy reading',
    tier: 'reading',
    system: READ_SYSTEM,
    cacheSystem: true,
    cachedContext: buildReadCachedContext(context),
    prompt: buildReadPrompt(chunk),
    schema: ReadingChunkSchema,
    toolName: 'record_reading',
    maxTokens: 8192,
    onSpend,
  });
}

/** Builds the static cached context for rereading: the unchanged policy clauses and their existing rules. */
function buildRereadCachedContext(model: PolicyModel, edited: Clause[]): string {
  const ids = new Set(edited.map((clause) => clause.id));
  const others = model.clauses.filter((clause) => !ids.has(clause.id));
  const otherRules = model.rules.filter((rule) => !ids.has(rule.clauseId));
  return [
    `The rest of the policy, as context only (do not answer for these clauses):\n${formatClauses(others)}`,
    `Rules already read from those clauses (give new rules ids these don't use):\n${JSON.stringify(otherRules)}`,
  ].join('\n\n');
}

/** Builds the dynamic prompt for rereading rewritten clauses. */
function buildRereadPrompt(edited: Clause[]): string {
  const ids = [...new Set(edited.map((clause) => clause.id))];
  return `The officer rewrote these clauses. Read them. Answer for exactly these clause IDs: ${ids.join(', ')}.\n\n${formatClauses(edited)}`;
}

/** Asks the AI to read the rewritten clauses afresh, with the rest of the model as cached context. */
export async function rereadClauses(model: PolicyModel, edited: Clause[], onSpend?: SpendLog):
  Promise<Result<{ data: ReadingChunk; call: AiCall }>> {
  return callForJson({
    purpose: 'policy rereading',
    tier: 'reading',
    system: READ_SYSTEM,
    cacheSystem: true,
    cachedContext: buildRereadCachedContext(model, edited),
    prompt: buildRereadPrompt(edited),
    schema: ReadingChunkSchema,
    toolName: 'record_reading',
    maxTokens: 8192,
    onSpend,
  });
}

type PromptPart = string | OfficerText;

/** Joins prompt pieces with a separator, as Array.join does for plain strings. */
function joinParts(pieces: PromptPart[][], separator: string): PromptPart[] {
  return pieces.flatMap((piece, i) => (i === 0 ? piece : [separator, ...piece]));
}

/** Describes one answered question for the update prompt; a Clarify answer's words are marked as the officer's, so the
 * guardrail checks them and not the clause. */
function describeAnswer(question: Question): PromptPart[] {
  const proposed = question.proposedReading ? ` Proposed reading: ${question.proposedReading}` : '';
  const line = `- ${question.text}${proposed} Officer's answer: ${question.answer?.kind ?? 'none'}`;
  return question.answer?.text ? [`${line}: "`, { officer: question.answer.text }, '"'] : [line];
}

/** Builds the update prompt: each answered clause with its text, current reading, current rules and answers. */
function buildApplyPrompt(model: PolicyModel, answered: Question[]): Prompt {
  const clauseIds = [...new Set(answered.map((question) => question.clauseId))];
  const blocks = clauseIds.map((id) => {
    const clause = model.clauses.filter((c) => c.id === id);
    const reading = model.readings.find((r) => r.clauseId === id);
    const rules = model.rules.filter((rule) => rule.clauseId === id);
    const answers = joinParts(answered.filter((question) => question.clauseId === id).map(describeAnswer), '\n');
    return [`${formatClauses(clause)}\nCurrent reading: ${JSON.stringify(reading ?? null)}\nCurrent rules: ${JSON.stringify(rules)}\nQuestions and answers:\n`, ...answers];
  });
  return [`Update the reading of these clauses, ${clauseIds.join(', ')}, from the officer's answers.\n\n`, ...joinParts(blocks, '\n\n')];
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
    purpose: 'policy answers',
    tier: 'reading',
    system: APPLY_SYSTEM,
    cacheSystem: true,
    prompt: buildApplyPrompt(model, answered),
    schema: AnswerUpdateSchema,
    toolName: 'record_updated_reading',
    maxTokens: 3500,
    onSpend,
  });
  if (!asked.ok) return asked;
  return ok({ data: settleUpdate(model, answered, asked.data.data), call: asked.data.call });
}
