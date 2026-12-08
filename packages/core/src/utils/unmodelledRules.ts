import type { ClauseReading, PolicyRule } from '../types/policy.js';
import type { RuleOfKind } from './rulesEngine.js';

// Requirements no rule field can check, such as a special identity card status or proof of registration in another
// scheme. A rule required of everyone with no condition is dropped: what can't be checked doesn't restrict anyone. A
// category with no condition stays among the categories, where the rules engine can only make it unknown, never a
// pass: dropping it would wrongly exclude its people, keeping it as a pass would cover everyone. Both are listed on
// their clause's "not modelled" list, which the officer sees on Prepare, on the test run and in the report.

type Eligibility = RuleOfKind<'eligibility'>;
/** The rules that stay, and the condition-less eligibility rules whose requirements go on the not-modelled list. */
export interface ModelledRules { rules: PolicyRule[]; unmodelled: Eligibility[] }

/** Tells whether a rule is an eligibility rule that checks nothing. */
function checksNothing(rule: PolicyRule): rule is Eligibility {
  return rule.kind === 'eligibility' && rule.conditions.length === 0;
}

/** Splits off the eligibility rules that check nothing: a required one is dropped, a category is kept. */
export function splitUnmodelled(rules: PolicyRule[]): ModelledRules {
  const dropped = (rule: PolicyRule): boolean => checksNothing(rule) && rule.requiredForAll === true;
  return { rules: rules.filter((rule) => !dropped(rule)), unmodelled: rules.filter(checksNothing) };
}

/** Adds requirements to a reading's not-modelled list, each once, keeping the list off a reading that has none. */
export function noteNotModelled(reading: ClauseReading, items: string[]): ClauseReading {
  const list = [...new Set([...(reading.notModelled ?? []), ...items].map((item) => item.trim()).filter((item) => item !== ''))];
  const { notModelled: _old, ...rest } = reading;
  return list.length > 0 ? { ...rest, notModelled: list } : rest;
}

/** Settles a reading's status once its rules are known: a "rule" reading left with none says no rule when its
 * requirements are all listed as not modelled, else it is unclear. */
export function settleStatus(reading: ClauseReading, hasRule: boolean): ClauseReading['status'] {
  if (reading.status !== 'rule' || hasRule) return reading.status;
  return (reading.notModelled?.length ?? 0) > 0 ? 'no_rule' : 'unclear';
}
