import type { ClauseReading, PolicyRule } from '../types/policy.js';
import type { RuleOfKind } from './rulesEngine.js';

// Requirements no rule field can check, such as a special identity card status or proof of registration in another
// scheme. An eligibility rule with no condition would cover everyone, so it can never decide an outcome: its
// requirement goes to its clause's "not modelled" list, which the officer sees on Prepare, on the test run and in the
// report, and it is never tested.

type Eligibility = RuleOfKind<'eligibility'>;
export interface ModelledRules { rules: PolicyRule[]; unmodelled: Eligibility[] }

/** Tells whether a rule is an eligibility rule that checks nothing. */
function checksNothing(rule: PolicyRule): rule is Eligibility {
  return rule.kind === 'eligibility' && rule.conditions.length === 0;
}

/** Splits rules into those that can decide an outcome and the eligibility rules that check nothing. */
export function splitUnmodelled(rules: PolicyRule[]): ModelledRules {
  return { rules: rules.filter((rule) => !checksNothing(rule)), unmodelled: rules.filter(checksNothing) };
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
