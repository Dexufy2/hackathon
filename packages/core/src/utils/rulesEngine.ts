import type { Citizen, FactKey } from '../types/citizen.js';
import { HouseholdTypeSchema, StateCodeSchema } from '../types/citizen.js';
import type { Journey } from '../types/journey.js';
import type { Channel, ChoiceCondition, ClauseId, Condition, NumField, PolicyRule } from '../types/policy.js';
import type { Unknown } from './factReader.js';
import { readChoice, readCitizenship, readFlag, readNumber } from './factReader.js';

// The rules engine: decides each policy rule for one citizen with three values, pass, fail or
// unknown. It reads a fact only when a rule needs it, so a fact the policy never asks about
// can't make an outcome unknown. Only runJourney turns these verdicts into an outcome.

export type Check = 'pass' | 'fail' | 'unknown';
export type RuleOfKind<K extends PolicyRule['kind']> = Extract<PolicyRule, { kind: K }>;
export type UnknownCause = NonNullable<Journey['unknownCause']>;
export interface RuleVerdict { result: Check; via?: Channel; unknownCause?: UnknownCause }
export interface ConditionCheck { condition: Condition; result: Check; actual: number | string }
export interface CategoryCheck { result: Check; checks: ConditionCheck[]; unknownFact?: FactKey }

export type NumCondition = Extract<Condition, { field: NumField }>;
type Usability = { state: 'yes' | 'no' | 'policy_unclear' } | { state: 'fact_unknown'; factKey: FactKey };

const COMPARE: Record<NumCondition['op'], (actual: number, limit: number) => boolean> = {
  '<': (actual, limit) => actual < limit,
  '<=': (actual, limit) => actual <= limit,
  '>': (actual, limit) => actual > limit,
  '>=': (actual, limit) => actual >= limit,
  '==': (actual, limit) => actual === limit,
};

/** Keeps only the rules of one kind, in their original order. */
export function rulesOfKind<K extends PolicyRule['kind']>(rules: PolicyRule[], kind: K): RuleOfKind<K>[] {
  return rules.filter((rule): rule is RuleOfKind<K> => rule.kind === kind);
}

/** Names a citizen fact that a rule needed but the citizen doesn't have. */
export function factGap(rule: PolicyRule, factKey: FactKey): UnknownCause {
  return { kind: 'citizen_fact', factKey, ruleId: rule.id, clauseId: rule.clauseId };
}

/** Names a rule whose own wording leaves the outcome open. */
export function policyGap(rule: PolicyRule): UnknownCause {
  return { kind: 'policy_unclear', ruleId: rule.id, clauseId: rule.clauseId };
}

/** Names what the app can't check behind uncheckable categories: a limit of the app, never a fault in the policy. */
export function checkGap(rules: RuleOfKind<'eligibility'>[]): UnknownCause | undefined {
  const [first] = rules;
  if (!first) return undefined;
  const unchecked = [...new Set(rules.flatMap(uncheckedFacts))];
  return { kind: 'not_checkable', ruleId: first.id, clauseId: first.clauseId, unchecked };
}

/** Lists what the app can't check for one category: its marked facts, or its name when it has no condition. */
export function uncheckedFacts(rule: RuleOfKind<'eligibility'>): string[] {
  return rule.unchecked?.length ? rule.unchecked : [rule.category];
}

/** Turns a known yes/no answer into a check, or passes 'unknown' through. */
function toCheck(answer: boolean | Unknown): Check {
  if (answer === 'unknown') return 'unknown';
  return answer ? 'pass' : 'fail';
}

/** Combines checks that must all pass (AND): one fail decides, then any unknown. */
function allOf(results: Check[]): Check {
  if (results.includes('fail')) return 'fail';
  return results.includes('unknown') ? 'unknown' : 'pass';
}

/** Combines checks where one pass is enough (OR): one pass decides, then any unknown. */
function anyOf(results: Check[]): Check {
  if (results.includes('pass')) return 'pass';
  return results.includes('unknown') ? 'unknown' : 'fail';
}

/** Reads the word a choice condition compares: household type, citizenship or state. */
function readChoiceField(condition: ChoiceCondition, citizen: Citizen): string {
  if (condition.field === 'citizenship') return readCitizenship(citizen);
  if (condition.field === 'state') return readChoice(citizen, 'state', StateCodeSchema.options);
  return readChoice(citizen, 'householdType', HouseholdTypeSchema.options);
}

/** Checks one eligibility condition against the citizen's facts. */
function checkCondition(condition: Condition, citizen: Citizen): ConditionCheck {
  if (condition.op === 'in') {
    const actual = readChoiceField(condition, citizen);
    const listed: readonly string[] = condition.values;
    return { condition, result: toCheck(actual === 'unknown' ? actual : listed.includes(actual)), actual };
  }
  const actual = readNumber(citizen, condition.field);
  const result = toCheck(actual === 'unknown' ? actual : COMPARE[condition.op](actual, condition.value));
  return { condition, result, actual };
}

/** Tells whether a category needs something no field can check: it has no condition, or code marked facts it needs
 * that the model cannot check. A rule required of everyone is never uncheckable: what can't be checked doesn't restrict. */
export function isUncheckable(rule: RuleOfKind<'eligibility'>): boolean {
  return rule.requiredForAll !== true && (rule.conditions.length === 0 || (rule.unchecked?.length ?? 0) > 0);
}

/** Checks one eligibility condition set: every condition inside it must pass. An uncheckable category can fail on its
 * conditions but never pass: at best it is unknown, so a fact the model can't check never widens who is covered. */
export function checkCategory(rule: RuleOfKind<'eligibility'>, citizen: Citizen): CategoryCheck {
  const checks = rule.conditions.map(condition => checkCondition(condition, citizen));
  const results: Check[] = [...checks.map(check => check.result), ...(isUncheckable(rule) ? ['unknown' as const] : [])];
  const result = allOf(results);
  const unknownFact = checks.find(check => check.result === 'unknown')?.condition.field;
  return result === 'unknown' && unknownFact ? { result, checks, unknownFact } : { result, checks };
}

/** Splits eligibility rules into those everyone must meet and the categories, of which one is enough. */
export function splitEligibility(rules: PolicyRule[]): { required: RuleOfKind<'eligibility'>[]; categories: RuleOfKind<'eligibility'>[] } {
  const all = rulesOfKind(rules, 'eligibility');
  return { required: all.filter(rule => rule.requiredForAll === true), categories: all.filter(rule => rule.requiredForAll !== true) };
}

/** Decides who is covered: every rule required of all must hold (AND), and then one category (OR); conditions are AND. */
export function evaluateEligibility(rules: PolicyRule[], citizen: Citizen):
  { result: Check; failed?: { ruleId: string; clauseId: ClauseId }; unknownFact?: FactKey } {
  const { required, categories } = splitEligibility(rules);
  const requiredChecks = required.map(rule => ({ rule, check: checkCategory(rule, citizen) }));
  const categoryChecks = categories.map(rule => ({ rule, check: checkCategory(rule, citizen) }));
  const anyCategory = categories.length === 0 ? 'pass' : anyOf(categoryChecks.map(({ check }) => check.result));
  const result = allOf([...requiredChecks.map(({ check }) => check.result), anyCategory]);
  if (result === 'fail') {
    const failed = requiredChecks.find(({ check }) => check.result === 'fail')?.rule ?? categories[0];
    return failed ? { result, failed: { ruleId: failed.id, clauseId: failed.clauseId } } : { result };
  }
  const unknownFact = [...requiredChecks, ...categoryChecks].find(({ check }) => check.unknownFact)?.check.unknownFact;
  return result === 'unknown' && unknownFact ? { result, unknownFact } : { result };
}

/** Turns a known yes/no fact into channel usability, or names the missing fact. */
function usableIf(answer: boolean | Unknown, factKey: FactKey): Usability {
  if (answer === 'unknown') return { state: 'fact_unknown', factKey };
  return { state: answer ? 'yes' : 'no' };
}

/** Tells whether a helper may act for the citizen; hasHelper is read only if proxy isn't ruled out. */
function helperUsability(step: RuleOfKind<'step'>, citizen: Citizen): Usability {
  if (step.proxyAllowed === false) return { state: 'no' };
  const helper = readFlag(citizen, 'hasHelper');
  if (step.proxyAllowed === 'unknown' && helper === true) return { state: 'policy_unclear' };
  return usableIf(helper, 'hasHelper');
}

/** Tells whether the citizen can use one channel for this step. */
function channelUsability(channel: Channel, step: RuleOfKind<'step'>, citizen: Citizen): Usability {
  if (channel === 'app') {
    const access = readChoice(citizen, 'appAccess', ['usable', 'not_usable']);
    return usableIf(access === 'unknown' ? access : access === 'usable', 'appAccess');
  }
  if (channel === 'counter') return usableIf(readFlag(citizen, 'counterReachable'), 'counterReachable');
  if (channel === 'agent') return helperUsability(step, citizen);
  return { state: 'yes' };
}

/** Lists the routes to try: the clause's channels in order, then a helper if the clause doesn't list one. */
function routesToTry(step: RuleOfKind<'step'>): Channel[] {
  return step.channels.includes('agent') ? step.channels : [...step.channels, 'agent'];
}

/** Finds a way for the citizen to complete one step, or says why there is none. */
export function findRoute(step: RuleOfKind<'step'>, citizen: Citizen):
  { result: Check; via?: Channel; unknownCause?: Journey['unknownCause'] } {
  const routes = routesToTry(step).map(channel => ({ channel, usability: channelUsability(channel, step, citizen) }));
  const open = routes.find(route => route.usability.state === 'yes');
  if (open) return { result: 'pass', via: open.channel };
  const missing = routes.map(route => route.usability).find(usability => usability.state === 'fact_unknown');
  if (missing?.state === 'fact_unknown') return { result: 'unknown', unknownCause: factGap(step, missing.factKey) };
  if (routes.some(route => route.usability.state === 'policy_unclear')) return { result: 'unknown', unknownCause: policyGap(step) };
  return { result: 'fail' };
}

/** Checks a recipient-list rule: on the list, or off it with an appeal, lets the citizen carry on. */
export function checkRecipientList(rule: RuleOfKind<'list_required'>, citizen: Citizen): RuleVerdict {
  if (rule.appealAvailable === true) return { result: 'pass' };
  const onList = readFlag(citizen, 'onRecipientList');
  if (onList === true) return { result: 'pass' };
  if (onList === 'unknown') return { result: 'unknown', unknownCause: factGap(rule, 'onRecipientList') };
  if (rule.appealAvailable === 'unknown') return { result: 'unknown', unknownCause: policyGap(rule) };
  return { result: 'fail' };
}

/** Checks a deadline rule: acting in time passes; acting late follows the rule's late outcome. */
export function checkDeadline(rule: RuleOfKind<'deadline'>, citizen: Citizen): RuleVerdict {
  const day = readChoice(citizen, 'actsOnDay', ['in_window', 'after_deadline']);
  if (day === 'in_window') return { result: 'pass' };
  if (day === 'unknown') return { result: 'unknown', unknownCause: factGap(rule, 'actsOnDay') };
  if (rule.lateOutcome === 'unknown') return { result: 'unknown', unknownCause: policyGap(rule) };
  return { result: 'fail' };
}
