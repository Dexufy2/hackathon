import type { Condition, PolicyRule } from '@civic/core';
import { citizenshipWords, factValueWords, householdTypeWords, ruleWords, stateNames } from '@constants/copy';

// One plain line per rule the reader found, so the officer can check what the app will test without reading the
// rule's fields: "Who qualifies (Household): household income RM5,000 or less." Pure.

/** Joins words as "a", "a or b", "a, b or c". */
function joinWithOr(items: string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${ruleWords.or} ${items.at(-1)}`;
}

/** Writes one eligibility condition, such as "household income RM5,000 or less", "household is Married or Widowed",
 * "citizenship is Malaysian citizen" or "lives in Sabah or Sarawak". */
function conditionText(condition: Condition): string {
  if (condition.field === 'householdType') {
    return ruleWords.householdIs(joinWithOr(condition.values.map((type) => householdTypeWords[type])));
  }
  if (condition.field === 'citizenship') return ruleWords.citizenshipIs(joinWithOr(condition.values.map((value) => citizenshipWords[value])));
  if (condition.field === 'state') return ruleWords.livesIn(joinWithOr(condition.values.map((code) => stateNames[code])));
  const digits = condition.value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const value = condition.field === 'householdIncome' ? `${factValueWords.ringgit}${digits}` : digits;
  return `${ruleWords.fields[condition.field]} ${ruleWords.limits[condition.op](value)}`;
}

/** Lowers a fact's first letter for use mid-sentence, such as "Vehicle ownership" to "vehicle ownership". */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** Picks the words for a yes, no or unknown answer. */
function yesNo<T extends { yes: string; no: string; unknown: string }>(value: boolean | 'unknown', words: T): string {
  if (value === 'unknown') return words.unknown;
  return value ? words.yes : words.no;
}

/** Writes one rule as a plain sentence or two. */
export function ruleLine(rule: PolicyRule): string {
  switch (rule.kind) {
    case 'eligibility': {
      const conditions = rule.conditions.length > 0
        ? rule.conditions.map(conditionText).join(', ')
        : ruleWords.onlyUnchecked((rule.unchecked ?? []).map(lowerFirst).join(', '));
      return rule.requiredForAll ? ruleWords.requiredOfAll(rule.category, conditions) : ruleWords.whoQualifies(rule.category, conditions);
    }
    case 'list_required':
      return `${ruleWords.onList} ${yesNo(rule.appealAvailable, ruleWords.appeal)}`;
    case 'step': {
      const channels = joinWithOr(rule.channels.map((channel) => ruleWords.channels[channel]));
      return `${ruleWords.step(rule.order, rule.stepName, channels)} ${yesNo(rule.proxyAllowed, ruleWords.proxy)}`;
    }
    case 'deadline':
      return ruleWords.deadline(rule.stepName, ruleWords.late[rule.lateOutcome]);
  }
}
