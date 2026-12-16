import type { Citizen, Citizenship, FactKey, StateCode } from '../types/citizen.js';
import type { Journey, JourneyStep } from '../types/journey.js';
import type { Channel, ChoiceCondition, ClauseId, PolicyRule } from '../types/policy.js';
import { CITIZENSHIP_NAMES, STATE_NAMES } from './factLabels.js';
import type { Unknown } from './factReader.js';
import { readFlag } from './factReader.js';
import type { CategoryCheck, ConditionCheck, RuleOfKind, RuleVerdict } from './rulesEngine.js';
import { isUncheckable, uncheckedFacts } from './rulesEngine.js';

// Plain-English journey steps, one per rule check. Sentences name the clause and use only the
// app's UI words. The verdicts come from the rules engine; nothing here decides an outcome.

type NumOp = '<' | '<=' | '>' | '>=' | '==';

const FACT_WORDS: Record<FactKey, string> = {
  state: 'Their state',
  householdIncome: 'Household income',
  age: 'Age',
  householdType: 'Household type',
  eligibleChildren: 'Number of eligible children',
  onRecipientList: 'Whether they are on the recipient list',
  appAccess: 'Whether they can use the app',
  counterReachable: 'Whether they can reach a counter',
  hasHelper: 'Whether they have a helper',
  actsOnDay: 'Whether they act before the deadline',
  citizenship: 'Citizenship',
};

const LIMIT_WORDS: Record<NumOp, { pass: string; fail: string }> = {
  '<': { pass: 'is under the {limit} limit', fail: 'is not under the {limit} limit' },
  '<=': { pass: 'is within the {limit} limit', fail: 'is over the {limit} limit' },
  '>': { pass: 'is over the {limit} minimum', fail: 'is not over the {limit} minimum' },
  '>=': { pass: 'meets the {limit} minimum', fail: 'is under the {limit} minimum' },
  '==': { pass: 'matches the required {limit}', fail: 'does not match the required {limit}' },
};

const VIA_WORDS: Record<Channel, string> = { app: 'in the app', counter: 'at a counter', phone: 'by phone', agent: 'through a helper' };

const BARRIER_WORDS: Record<Channel, string> = {
  app: 'use the app', counter: 'reach a counter', phone: 'use the phone line', agent: 'get a helper to act for them',
};

// Built once: toLocaleString with options builds a new formatter on every call, which made the household estimate's
// 10,000 journeys about 30 times slower. Same output.
const NUMBER_WORDS = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** Builds one journey step for a checked rule. */
function stepFor(rule: PolicyRule, step: Pick<JourneyStep, 'label' | 'result' | 'detail'>): JourneyStep {
  return { label: step.label, clauseId: rule.clauseId, ruleId: rule.id, result: step.result, detail: step.detail };
}

/** Writes a number the way the UI shows it: RM with thousands separators for income. */
function formatValue(field: FactKey, value: number): string {
  const digits = NUMBER_WORDS.format(value);
  return field === 'householdIncome' ? `RM${digits}` : digits;
}

/** Says that a fact a clause needs is missing. */
function missingFactDetail(factKey: FactKey | undefined, clauseId: ClauseId): string {
  if (!factKey) return `Some facts are not known, so clause ${clauseId} can't be checked`;
  return `${FACT_WORDS[factKey]} is not known, so clause ${clauseId} can't be checked`;
}

/** Says what the app can't check, as a limit of the app and not a fault in the policy. */
export function uncheckedDetail(facts: string[]): string {
  return `The app can't check: ${facts.join(', ')}`;
}

/** Picks the sentence for an unknown category: a missing citizen fact first, else what the app can't check. */
function unknownCategoryDetail(rule: RuleOfKind<'eligibility'>, check: CategoryCheck): string {
  if (check.unknownFact || !isUncheckable(rule)) return missingFactDetail(check.unknownFact, rule.clauseId);
  return uncheckedDetail(uncheckedFacts(rule));
}

/** Picks the sentence for an unknown verdict: a missing fact, or the clause's own unclear wording. */
function unknownDetail(verdict: RuleVerdict, clauseId: ClauseId, unclearWords: string): string {
  const cause = verdict.unknownCause;
  return cause?.kind === 'citizen_fact' ? missingFactDetail(cause.factKey, clauseId) : unclearWords;
}

/** Writes the value a choice condition read, such as "single parent", "Sabah" or "not a Malaysian citizen". */
function choiceWords(field: ChoiceCondition['field'], actual: string): string {
  if (field === 'state') return STATE_NAMES[actual as StateCode] ?? actual;
  if (field === 'citizenship') return CITIZENSHIP_NAMES[actual as Citizenship] ?? actual;
  return actual.replaceAll('_', ' ');
}

/** Describes one decided condition, e.g. "Household income RM3,900 is under the RM4,670 limit". */
function describeCondition(check: ConditionCheck): string {
  const { condition, actual } = check;
  const passed = check.result === 'pass';
  if (condition.op === 'in') {
    const name = condition.field === 'householdType' ? 'Household type' : FACT_WORDS[condition.field];
    return `${name} "${choiceWords(condition.field, String(actual))}" is ${passed ? '' : 'not '}one of those listed`;
  }
  const words = LIMIT_WORDS[condition.op][passed ? 'pass' : 'fail'];
  const value = typeof actual === 'number' ? formatValue(condition.field, actual) : String(actual);
  return `${FACT_WORDS[condition.field]} ${value} ${words.replace('{limit}', formatValue(condition.field, condition.value))}`;
}

/** Joins condition sentences into one, lowercasing all but the first. */
function joinConditions(parts: string[]): string {
  return parts.map((part, i) => (i === 0 ? part : part.charAt(0).toLowerCase() + part.slice(1))).join(' and ');
}

/** Builds the step for one eligibility category. */
export function coverageStep(rule: RuleOfKind<'eligibility'>, check: CategoryCheck): JourneyStep {
  const label = `Who is covered: ${rule.category}`;
  if (check.result === 'unknown') return stepFor(rule, { label, result: 'unknown', detail: unknownCategoryDetail(rule, check) });
  const deciding = check.result === 'pass' ? check.checks : check.checks.filter(c => c.result === 'fail').slice(0, 1);
  const detail = deciding.length === 0
    ? `Clause ${rule.clauseId} sets no limits for this group`
    : `${joinConditions(deciding.map(describeCondition))} in clause ${rule.clauseId}`;
  return stepFor(rule, { label, result: check.result, detail });
}

/** Builds the info step saying the app assumed the citizen qualifies under a clause whose facts it can't check. */
export function assumedStep(assumed: NonNullable<Journey['assumed']>): JourneyStep {
  const { ruleId, clauseId, unchecked } = assumed;
  const detail = `The app assumed they qualify under clause ${clauseId} to test the later steps, because it can't check: ${unchecked.join(', ')}`;
  return { label: 'Assumed to qualify', clauseId, ruleId, result: 'info', detail };
}

/** Says why a citizen got past the recipient list, without claiming a fact that isn't known. */
function listPassDetail(onList: boolean | Unknown, clauseId: ClauseId): string {
  if (onList === true) return `On the recipient list that clause ${clauseId} relies on`;
  if (onList === false) return `Not on the recipient list, but clause ${clauseId} allows an appeal`;
  return `Clause ${clauseId} allows an appeal, so it doesn't matter whether they are on the recipient list`;
}

/** Builds the step for a recipient-list rule. */
export function listStep(rule: RuleOfKind<'list_required'>, verdict: RuleVerdict, citizen: Citizen): JourneyStep {
  const id = rule.clauseId;
  const detail = {
    pass: listPassDetail(readFlag(citizen, 'onRecipientList'), id),
    fail: `Not on the recipient list, and clause ${id} allows no appeal`,
    unknown: unknownDetail(verdict, id, `Not on the recipient list, and clause ${id} doesn't say if an appeal is possible`),
  }[verdict.result];
  return stepFor(rule, { label: 'Recipient list', result: verdict.result, detail });
}

// The reader is asked for a step's name as a verb ("acknowledge"), but sometimes gives a noun ("verification").
// A noun is done with "complete", so sentences read "Can complete verification" and never "How to verification".
const NOUN_ENDINGS = /(?:tion|sion|ment|ance|ence|ancy|ency|ity|ness|ship|wal|val|ing)$/i;

/** Says whether a step's name reads as a noun, such as "verification" or "payment", rather than a verb. */
export function isNounStep(stepName: string): boolean {
  const first = stepName.trim().split(/\s+/)[0] ?? '';
  return NOUN_ENDINGS.test(first);
}

/** The words a journey sentence uses for a step: what doing it is, its label and its deadline's label. */
export function stepWords(stepName: string): { doIt: string; label: string; deadline: string } {
  const name = stepName.trim();
  if (!isNounStep(name)) return { doIt: name, label: `How to ${name}`, deadline: `Deadline to ${name}` };
  return { doIt: `complete ${name}`, label: name.charAt(0).toUpperCase() + name.slice(1), deadline: `Deadline for ${name}` };
}

/** Says what a citizen with no usable channel can't do. */
function noRouteDetail(rule: RuleOfKind<'step'>): string {
  const { doIt } = stepWords(rule.stepName);
  if (rule.channels.length === 0) return `Clause ${rule.clauseId} gives no way to ${doIt}`;
  const barriers = rule.channels.map(channel => BARRIER_WORDS[channel]).join(' or ');
  return `Can't ${barriers} and clause ${rule.clauseId} allows no other way to ${doIt}`;
}

/** Builds the step for one step rule, such as acknowledging the claim. */
export function routeStep(rule: RuleOfKind<'step'>, verdict: RuleVerdict): JourneyStep {
  const id = rule.clauseId;
  const { doIt, label } = stepWords(rule.stepName);
  const how = verdict.via ? ` ${VIA_WORDS[verdict.via]}` : '';
  const detail = {
    pass: `Can ${doIt}${how}, as clause ${id} allows`,
    fail: noRouteDetail(rule),
    unknown: unknownDetail(verdict, id, `They have a helper, but clause ${id} doesn't say if a helper may ${doIt} for them`),
  }[verdict.result];
  return stepFor(rule, { label, result: verdict.result, detail });
}

/** Builds the step for a deadline rule. */
export function deadlineStep(rule: RuleOfKind<'deadline'>, verdict: RuleVerdict): JourneyStep {
  const id = rule.clauseId;
  const { doIt, deadline } = stepWords(rule.stepName);
  const detail = {
    pass: `Acts in time to ${doIt} before the deadline in clause ${id}`,
    fail: `Acts after the deadline to ${doIt}, and clause ${id} does not cover late claims`,
    unknown: unknownDetail(verdict, id, `Acts after the deadline to ${doIt}, and clause ${id} doesn't say what happens to late claims`),
  }[verdict.result];
  return stepFor(rule, { label: deadline, result: verdict.result, detail });
}
