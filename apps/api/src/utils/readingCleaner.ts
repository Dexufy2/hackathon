import {
  askAboutNamedFacts, checkReading, guardStepChannels, markUnchecked, noteNotModelled, noteUncheckable, settleStatus,
  splitUnmodelled, verifyQuote, withoutRepeats,
  type Clause, type ClauseId, type ClauseReading, type PolicyModel, type PolicyRule,
  type Question, type ReadingCheck, type ReadingChunk,
} from '@civic/core';

// Pure checks and assembly for AI policy readings. AI output is never trusted: code drops anything
// outside the chunk, checks every quote and rule, asks about every doubt and numbers the questions.

type Step = Extract<PolicyRule, { kind: 'step' }>;
/** A cleaned chunk, with the clauses doubted only because a step's words name no way to do it. */
export type CleanedChunk = ReadingChunk & { unrouted: ClauseId[] };

const UNREAD_SUMMARY = "Couldn't read this clause. Check it yourself.";

/** Keeps the items that belong to one of the chunk's clauses. */
function inChunk<T extends { clauseId: ClauseId }>(chunk: Clause[], items: T[]): T[] {
  const ids = new Set(chunk.map((clause) => clause.id));
  return items.filter((item) => ids.has(item.clauseId));
}

/** Keeps the first reading the AI gave for each clause. */
function firstPerClause(readings: ClauseReading[]): ClauseReading[] {
  const byClause = new Map<ClauseId, ClauseReading>();
  for (const reading of readings) if (!byClause.has(reading.clauseId)) byClause.set(reading.clauseId, reading);
  return [...byClause.values()];
}

/** Tells whether a rule can be kept: its quote is word for word in its clause. */
function isSoundRule(rule: PolicyRule, clauseText: string): boolean {
  return rule.quote.trim() !== '' && verifyQuote(rule.quote, clauseText);
}

/** Splits rules into the sound ones and the clauses of those that are not. */
function checkRules(chunk: Clause[], rules: PolicyRule[]): { kept: PolicyRule[]; unsound: ClauseId[] } {
  const texts = new Map(chunk.map((clause) => [clause.id, clause.text]));
  const kept = rules.filter((rule) => isSoundRule(rule, texts.get(rule.clauseId) ?? ''));
  return { kept, unsound: rules.filter((rule) => !kept.includes(rule)).map((rule) => rule.clauseId) };
}

/** Lists in a reading the requirements of its clause that no rule can check, and settles its status from the rules kept. */
function withUnmodelled(reading: ClauseReading, unmodelled: PolicyRule[], kept: PolicyRule[]): ClauseReading {
  const noted = noteNotModelled(reading, unmodelled.filter((rule) => rule.clauseId === reading.clauseId).map((rule) => rule.quote));
  return { ...noted, status: settleStatus(noted, kept.some((rule) => rule.clauseId === reading.clauseId)) };
}

/** Drops a reading's misquotes and marks it unclear when any quote or rule of its clause failed a check. */
function doubtReading(reading: ClauseReading, badQuotes: ReadingCheck['badQuotes'], doubtful: Set<ClauseId>): ClauseReading {
  if (!doubtful.has(reading.clauseId)) return reading;
  const bad = new Set(badQuotes.filter((b) => b.clauseId === reading.clauseId).map((b) => b.quote));
  return { ...reading, status: 'unclear', quotes: reading.quotes.filter((quote) => !bad.has(quote)) };
}

/** The question for a clause the AI skipped, or marked unclear without asking. */
function unreadQuestion(clauseId: ClauseId): string {
  return `We couldn't read clause ${clauseId}. What does it require?`;
}

/** The question for a clause whose rule or quote did not match its words: it shows the reading so the officer can
 * confirm it or say what the clause requires. */
function unmatchedQuestion(reading: ClauseReading): Question {
  if (reading.plainSummary.trim() === '') return { id: '', clauseId: reading.clauseId, text: unreadQuestion(reading.clauseId) };
  const text = `Some words we relied on for clause ${reading.clauseId} aren't in it. We read it as: "${reading.plainSummary.trim()}" Is that what it requires?`;
  return { id: '', clauseId: reading.clauseId, text, proposedReading: reading.plainSummary.trim() };
}

/** The question for an unclear clause with no reading to show. */
function unreadAsked(reading: ClauseReading): Question {
  return { id: '', clauseId: reading.clauseId, text: unreadQuestion(reading.clauseId) };
}

/** Builds a question for each unclear reading whose clause has none, so Confirm stays locked until the officer answers. */
function askAboutUnclear(readings: ClauseReading[], questions: Question[], ask: (reading: ClauseReading) => Question): Question[] {
  const asked = new Set(questions.map((question) => question.clauseId));
  return readings.filter((reading) => reading.status === 'unclear' && !asked.has(reading.clauseId)).map(ask);
}

/** The question for a step whose words name no way to do it, so the guard dropped it. */
function routeQuestion(step: Step): Question {
  const text = `Clause ${step.clauseId} doesn't say how people can ${step.stepName}. Which ways does it allow: the app, a counter, phone, or someone acting for them?`;
  return { id: '', clauseId: step.clauseId, text };
}

/** Tells whether a question names a step: it holds the start of one of the step name's words. */
function namesStep(question: Question, step: Step): boolean {
  const words = step.stepName.toLowerCase().split(/\W+/).filter((word) => word.length >= 3);
  return words.some((word) => new RegExp(`\\b${word.slice(0, 6)}`).test(question.text.toLowerCase()));
}

/** The officer's Clarify answers on a step's clause, as extra evidence for its channels: those whose question names
 * the step, and those whose question names none of the clause's steps (the AI renamed the step it asked about). */
function officerWords(answers: Question[], steps: Step[], step: Step): string {
  const siblings = steps.filter((other) => other.clauseId === step.clauseId);
  return answers
    .filter((question) => question.clauseId === step.clauseId && question.answer?.kind === 'clarify')
    .filter((question) => namesStep(question, step) || !siblings.some((other) => namesStep(question, other)))
    .map((question) => question.answer?.text ?? '')
    .join('\n');
}

// Words that only say where or how a step is done, so "acknowledge eligibility at counter" names the same act as
// "acknowledge eligibility".
const ROUTE_WORDS = new Set(['a', 'an', 'the', 'at', 'in', 'by', 'on', 'via', 'through', 'using', 'with', 'person', 'counter', 'app', 'phone', 'agent', 'online']);

/** Tells whether a step only repeats one way of doing another step of its clause: the same place in the order, no act
 * the other doesn't name, and fewer of the same channels. */
function restates(step: Step, other: Step): boolean {
  if (step === other || step.clauseId !== other.clauseId || step.order !== other.order) return false;
  if (!Array.isArray(step.channels) || !Array.isArray(other.channels)) return false;
  const wider = other.channels;
  if (step.channels.length === 0 || step.channels.length >= wider.length || !step.channels.every((channel) => wider.includes(channel))) return false;
  const words = (name: string): string[] => name.toLowerCase().split(/\W+/).filter((word) => word !== '' && !ROUTE_WORDS.has(word));
  const act = words(step.stepName);
  return act.length > 0 && act.every((word) => words(other.stepName).includes(word));
}

/** Drops a step the AI wrote twice, once with every way to do it and once more for a single way. Kept, the second would
 * count as a further step everyone must do, and block the people the other ways let through. Its deadlines move to the
 * step that stays. */
function withoutRestatedSteps(rules: PolicyRule[]): PolicyRule[] {
  const steps = rules.filter((rule): rule is Step => rule.kind === 'step');
  const same = new Map(steps.flatMap((step) => {
    const other = steps.find((candidate) => restates(step, candidate));
    return other ? [[step, other] as const] : [];
  }));
  if (same.size === 0) return rules;
  const renamed = new Map([...same].map(([step, other]) => [`${step.clauseId}:${step.stepName}`, other.stepName]));
  return rules
    .filter((rule) => rule.kind !== 'step' || !same.has(rule))
    .map((rule) => (rule.kind === 'deadline' ? { ...rule, stepName: renamed.get(`${rule.clauseId}:${rule.stepName}`) ?? rule.stepName } : rule));
}

/** Keeps only what the AI said about these clauses: one reading each, exact quotes, sound rules, steps whose channels
 * their words (the quote's numbered item of the clause as it now stands) name, no answers; asks about doubts. A rule
 * that checks nothing goes to its reading's not-modelled list, never to a question. On Prepare, a Clarify answer that
 * names a step counts as its words. */
export function cleanChunk(chunk: Clause[], raw: ReadingChunk, answers: Question[] = []): CleanedChunk {
  const check = checkReading(chunk, raw.readings);
  const rules = checkRules(chunk, inChunk(chunk, raw.rules));
  const modelled = splitUnmodelled(rules.kept);
  const steps = modelled.rules.filter((rule): rule is Step => rule.kind === 'step');
  const guarded = guardStepChannels(modelled.rules, (step) => officerWords(answers, steps, step), chunk);
  const kept = withoutRestatedSteps(guarded.rules).map(markUnchecked);
  const misread = new Set([...rules.unsound, ...check.badQuotes.map((bad) => bad.clauseId)]);
  const doubtful = new Set([...misread, ...guarded.unrouted.map((step) => step.clauseId)]);
  const readings = noteUncheckable(firstPerClause(inChunk(chunk, raw.readings)), guarded.rules, chunk)
    .map((reading) => withUnmodelled(reading, modelled.unmodelled, kept))
    .map((reading) => doubtReading(reading, check.badQuotes, doubtful));
  const questions = inChunk(chunk, raw.questions).map(({ answer: _answer, ...question }) => question);
  const routes = guarded.unrouted.map(routeQuestion);
  const doubts = askAboutUnclear(readings.filter((reading) => doubtful.has(reading.clauseId)), [...questions, ...routes], unmatchedQuestion);
  const unrouted = [...new Set(guarded.unrouted.map((step) => step.clauseId))].filter((id) => !misread.has(id));
  return { readings, rules: kept, questions: [...questions, ...routes, ...doubts], unrouted };
}

/** Lists the clauses no reading answered. */
export function findMissing(clauses: Clause[], parts: ReadingChunk[]): Clause[] {
  const missing = new Set(checkReading(clauses, parts.flatMap((part) => part.readings)).missing);
  return clauses.filter((clause) => missing.has(clause.id));
}

/** Builds the placeholder reading for a clause the AI skipped twice; assembleModel adds its question. */
function markUnread(clause: Clause): ReadingChunk {
  return {
    readings: [{ clauseId: clause.id, status: 'unclear', plainSummary: UNREAD_SUMMARY, quotes: [], ruleIds: [] }],
    rules: [],
    questions: [],
  };
}

/** Tells whether a reading is the placeholder for a clause the AI never read. */
export function isUnread(reading: ClauseReading): boolean {
  return reading.status === 'unclear' && reading.plainSummary === UNREAD_SUMMARY;
}

/** Removes everything a chunk says about the given clauses. */
export function withoutClauses(part: ReadingChunk, clauseIds: Set<ClauseId>): ReadingChunk {
  const keep = <T extends { clauseId: ClauseId }>(items: T[]): T[] => items.filter((item) => !clauseIds.has(item.clauseId));
  return { readings: keep(part.readings), rules: keep(part.rules), questions: keep(part.questions) };
}

/** Finds a free id for a rule: its own, or its own with -2, -3 and so on. */
function freeId(base: string, taken: Set<string>): string {
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** Renames any rule whose id is already taken, so every rule id in a model is unique. */
export function uniqueRuleIds(rules: PolicyRule[]): PolicyRule[] {
  const taken = new Set<string>();
  return rules.map((rule) => {
    const id = freeId(rule.id, taken);
    taken.add(id);
    return id === rule.id ? rule : { ...rule, id };
  });
}

/** Points each reading at its clause's rules; a "rule" reading left with none becomes unclear, or no rule when every
 * requirement it has is listed as not modelled. */
export function linkRules(readings: ClauseReading[], rules: PolicyRule[]): ClauseReading[] {
  return readings.map((reading) => {
    const ruleIds = rules.filter((rule) => rule.clauseId === reading.clauseId).map((rule) => rule.id);
    return { ...reading, ruleIds, status: settleStatus(reading, ruleIds.length > 0) };
  });
}

/** Sorts items by where their clause sits in the document, keeping the order within a clause. */
export function byClauseOrder<T extends { clauseId: ClauseId }>(clauses: Clause[], items: T[]): T[] {
  const position = new Map(clauses.map((clause, index) => [clause.id, index]));
  return [...items].sort((a, b) => (position.get(a.clauseId) ?? 0) - (position.get(b.clauseId) ?? 0));
}

/** Joins the chunks into one model: unread clauses get only a placeholder, every unclear clause a question, ids are unique. */
export function assembleModel(clauses: Clause[], parts: ReadingChunk[]): PolicyModel {
  const unread = findMissing(clauses, parts);
  const unreadIds = new Set(unread.map((clause) => clause.id));
  const all = [...parts.map((part) => withoutClauses(part, unreadIds)), ...unread.map(markUnread)];
  const rules = uniqueRuleIds(byClauseOrder(clauses, all.flatMap((part) => part.rules)));
  const readings = linkRules(byClauseOrder(clauses, all.flatMap((part) => part.readings)), rules);
  const asked = all.flatMap((part) => part.questions);
  const named = withoutRepeats(askAboutNamedFacts(clauses, rules), asked);
  const questions = byClauseOrder(clauses, [...asked, ...named, ...askAboutUnclear(readings, [...asked, ...named], unreadAsked)]);
  return {
    family: 'household_cash_aid',
    clauses,
    readings,
    rules,
    questions: questions.map((question, index) => ({ ...question, id: `Q${index + 1}` })),
  };
}
