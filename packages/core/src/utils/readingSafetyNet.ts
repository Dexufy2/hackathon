import type { ChoiceCondition, Clause, ClauseReading, PolicyRule, Question } from '../types/policy.js';
import { STATE_NAMES } from './factLabels.js';
import { noteNotModelled } from './unmodelledRules.js';
import type { RuleOfKind } from './rulesEngine.js';

// A deterministic safety net under the AI reading, whatever the model does. Two checks, both on words alone:
// 1. Facts no field can check (disability, student status, vehicle, registration with an agency or registry,
//    occupation) go on their clause's not-modelled list. A category whose own words need such a fact is marked
//    "unchecked": it stays one of the categories but can only make a person Unclear, never covered. Decision: keeping
//    it as a plain category would treat everyone as having the fact and widen who can claim; dropping it would quietly
//    exclude the people who do have it. Words in brackets are a variant of the category, so only noted.
// 2. Words that name a household type, citizenship or a state, when no rule checks that field, become a Prepare
//    question the officer can answer. So does a citizenship or state limit that only some categories carry.

type Eligibility = RuleOfKind<'eligibility'>;
type ChoiceField = ChoiceCondition['field'];

/** Facts the citizen model cannot check, each with a plain label for the not-modelled list. */
export const UNCHECKABLE_FACTS: { label: string; words: RegExp }[] = [
  { label: 'Disability (OKU) status', words: /\b(?:disabilit(?:y|ies)|disabled|OKU|kurang upaya)\b/i },
  { label: 'Student status', words: /\b(?:students?|pelajar|penuntut)\b/i },
  { label: 'Vehicle ownership', words: /\b(?:vehicles?|motorists?|kenderaan)\b/i },
  { label: 'Registration with an agency or registry', words: /\b(?:registered (?:with|in|on|under)|berdaftar (?:dengan|di))\b/i },
  { label: 'Occupation', words: /\b(?:farmers?|fishermen|fishers?|smallholders?|breeders?|operators?|traders?|petani|nelayan|pekebun)\b/i },
];

const STATE_WORDS = new RegExp(`\\b(?:${[...Object.values(STATE_NAMES), 'Penang', 'Peninsular', 'Semenanjung', 'East Malaysia'].join('|')})\\b`, 'i');

/** Words that name a fact a choice condition checks, with how a question names it and its allowed values. */
export const NAMED_FACTS: Record<ChoiceField, { words: RegExp; asked: string; values: string }> = {
  householdType: {
    words: /\b(?:spouses?|married|marriage|husbands?|wife|wives|single|unmarried|widows?|widowers?|widowed|divorced|divorcees?|pasangan|suami|isteri|berkahwin|bujang|janda|duda|balu|ibu tunggal|bapa tunggal)\b/i,
    asked: 'household type',
    values: 'married, single parent, widowed, divorced or single',
  },
  citizenship: {
    words: /(?<!senior\s)\b(?:citizens?|citizenship|non-citizens?|foreigners?|warganegara)\b/i,
    asked: 'citizenship',
    values: 'Malaysian citizens only, or also non-citizens',
  },
  state: { words: STATE_WORDS, asked: 'where people live (state)', values: 'which states' },
};

/** Removes words in brackets, which describe a variant of a category rather than the category itself. */
function mainWords(text: string): string {
  return text.replace(/\([^)]*\)/g, ' ');
}

/** Lists the labels of the uncheckable facts a text names. */
export function uncheckableFacts(text: string): string[] {
  return UNCHECKABLE_FACTS.filter((fact) => fact.words.test(text)).map((fact) => fact.label);
}

/** Marks a category whose own words need a fact no field can check, so it can never make someone covered. Whatever
 * the AI wrote in "unchecked" is replaced: only code decides it (noteUncheckable keeps the AI's words as notes). */
export function markUnchecked(rule: PolicyRule): PolicyRule {
  if (rule.kind !== 'eligibility') return rule;
  const { unchecked: _fromAi, ...own } = rule;
  if (own.requiredForAll === true) return own;
  const facts = uncheckableFacts(`${own.category}\n${mainWords(own.quote)}`);
  return facts.length > 0 ? { ...own, unchecked: facts } : own;
}

/** Adds the uncheckable facts to a not-modelled list, skipping any the list already names in its own words. */
function addFacts(reading: ClauseReading, labels: string[]): ClauseReading {
  const listed = reading.notModelled ?? [];
  const fresh = labels.filter((label) => {
    const words = UNCHECKABLE_FACTS.find((fact) => fact.label === label)?.words;
    return !listed.some((item) => item === label || (words?.test(item) ?? false));
  });
  return noteNotModelled(reading, fresh);
}

/** Notes on each reading the uncheckable facts its rules' quotes name and, for a clause that sets who is covered, its
 * own text names, such as an exclusion of students the rules leave out. */
export function noteUncheckable(readings: ClauseReading[], rules: PolicyRule[], clauses: Clause[]): ClauseReading[] {
  return readings.map((reading) => {
    const own = rules.filter((rule) => rule.clauseId === reading.clauseId);
    const decidesCover = own.some((rule) => rule.kind === 'eligibility');
    const text = clauses.find((clause) => clause.id === reading.clauseId)?.text ?? '';
    const named = [...own.map((rule) => rule.quote), decidesCover ? text : ''].flatMap(uncheckableFacts);
    const fromAi = own.flatMap((rule) => (rule.kind === 'eligibility' ? rule.unchecked ?? [] : []));
    return noteNotModelled(addFacts(reading, [...new Set(named)]), fromAi);
  });
}

/** Tells whether a rule checks a field. */
function checks(rule: Eligibility, field: ChoiceField): boolean {
  return rule.conditions.some((condition) => condition.field === field);
}

/** The first words of a text that name a field, or nothing. */
function namedWord(text: string, field: ChoiceField): string | undefined {
  return mainWords(text).match(NAMED_FACTS[field].words)?.[0];
}

/** Asks about a category whose words name a household type, citizenship or state that its conditions leave out. */
function categoryQuestions(rule: Eligibility, coveredForAll: Set<ChoiceField>): Question[] {
  const fields: ChoiceField[] = ['householdType', 'citizenship', 'state'];
  return fields.flatMap((field) => {
    const word = namedWord(rule.quote, field);
    if (!word || checks(rule, field) || coveredForAll.has(field)) return [];
    const fact = NAMED_FACTS[field];
    return [{
      id: '',
      clauseId: rule.clauseId,
      text: `Clause ${rule.clauseId}'s "${rule.category}" category says "${word}", but our rule doesn't check ${fact.asked}. Which does it cover: ${fact.values}?`,
      proposedReading: `Our "${rule.category}" rule lets in people whatever their ${fact.asked}.`,
    }];
  });
}

/** Asks whether a citizenship or state limit applies to everyone when only some categories of a clause carry it. */
function partialQuestions(categories: Eligibility[], coveredForAll: Set<ChoiceField>): Question[] {
  const fields: ChoiceField[] = ['citizenship', 'state'];
  const clauseIds = [...new Set(categories.map((rule) => rule.clauseId))];
  return clauseIds.flatMap((clauseId) => fields.flatMap((field) => {
    const own = categories.filter((rule) => rule.clauseId === clauseId);
    const carrying = own.filter((rule) => checks(rule, field));
    if (coveredForAll.has(field) || carrying.length === 0 || carrying.length === own.length) return [];
    const names = carrying.map((rule) => `"${rule.category}"`).join(', ');
    return [{
      id: '',
      clauseId,
      text: `In clause ${clauseId}, only ${names} checks ${NAMED_FACTS[field].asked}. Does that limit apply to everyone covered?`,
      // Not "let in anyone": the other categories may still need facts the app can't check, such as an occupation.
      proposedReading: `Only ${names} checks ${NAMED_FACTS[field].asked}; the other categories don't check it.`,
    }];
  }));
}

/** Asks about a citizenship or state that a clause setting who is covered names in its own words when no rule anywhere
 * checks that field, such as an opening line every applicant must meet. */
function clauseQuestions(clauses: Clause[], eligibility: Eligibility[]): Question[] {
  const fields: ChoiceField[] = ['citizenship', 'state'];
  const deciding = clauses.filter((clause) => eligibility.some((rule) => rule.clauseId === clause.id));
  return fields.flatMap((field) => {
    if (eligibility.some((rule) => checks(rule, field))) return [];
    const clause = deciding.find((c) => namedWord(c.text, field));
    const word = clause && namedWord(clause.text, field);
    if (!clause || !word) return [];
    return [{
      id: '',
      clauseId: clause.id,
      text: `Clause ${clause.id} says "${word}", but no rule checks ${NAMED_FACTS[field].asked}. Must everyone covered meet it, and how?`,
      proposedReading: `Our rules let in people whatever their ${NAMED_FACTS[field].asked}.`,
    }];
  });
}

/** Builds the Prepare questions for household types, citizenship and states named in words that no rule checks. */
export function askAboutNamedFacts(clauses: Clause[], rules: PolicyRule[]): Question[] {
  const eligibility = rules.filter((rule): rule is Eligibility => rule.kind === 'eligibility');
  const required = eligibility.filter((rule) => rule.requiredForAll === true);
  const categories = eligibility.filter((rule) => rule.requiredForAll !== true);
  const coveredForAll = new Set((['citizenship', 'state'] as const).filter((field) => required.some((rule) => checks(rule, field))));
  return [
    ...eligibility.flatMap((rule) => categoryQuestions(rule, rule.requiredForAll === true ? new Set() : coveredForAll)),
    ...partialQuestions(categories, coveredForAll),
    ...clauseQuestions(clauses, eligibility),
  ];
}

/** Drops questions about a clause that already has one with the same words. */
export function withoutRepeats(questions: Question[], asked: Question[]): Question[] {
  const seen = new Set(asked.map((question) => `${question.clauseId}\n${question.text}`));
  return questions.filter((question) => !seen.has(`${question.clauseId}\n${question.text}`));
}

