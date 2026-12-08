import type { Condition, PolicyRule } from '@civic/core';
import { citizenshipWords, factValueWords, householdTypeWords, ruleFactWords, ruleWords, stateNames } from '@constants/copy';

// One extracted rule as the rows of a compact key-value table: exactly the fields core's PolicyRule carries for its
// kind, and nothing else, so the officer checks what the test run will really use. Pure.

export interface RuleFact {
  label: string;
  value: string;
  /** True when the value is a number or an amount, so it lines up in tabular figures. */
  numeric?: boolean;
}

/** Writes one condition's value, such as "RM5,000 or less", "21 or more", "Married or Widowed" or "Sabah or Sarawak". */
function conditionValue(condition: Condition): string {
  if (condition.field === 'householdType') return condition.values.map((type) => householdTypeWords[type]).join(` ${ruleWords.or} `);
  if (condition.field === 'citizenship') return condition.values.map((value) => citizenshipWords[value]).join(` ${ruleWords.or} `);
  if (condition.field === 'state') return condition.values.map((code) => stateNames[code]).join(` ${ruleWords.or} `);
  const digits = condition.value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const value = condition.field === 'householdIncome' ? `${factValueWords.ringgit}${digits}` : digits;
  const words = ruleWords.limits[condition.op](value);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Writes a yes, no or unknown field. */
function yesNo(value: boolean | 'unknown'): string {
  if (value === 'unknown') return ruleFactWords.yesNo.unknown;
  return value ? ruleFactWords.yesNo.yes : ruleFactWords.yesNo.no;
}

/** Lists a rule's own fields as label and value rows, in the order the officer reads them. */
export function ruleFacts(rule: PolicyRule): RuleFact[] {
  switch (rule.kind) {
    case 'eligibility':
      return [
        { label: ruleFactWords.category, value: rule.category },
        ...(rule.requiredForAll ? [{ label: ruleFactWords.appliesTo, value: ruleFactWords.everyone }] : []),
        ...rule.conditions.map((condition) => ({
          label: ruleFactWords.fields[condition.field],
          value: conditionValue(condition),
          numeric: condition.op !== 'in',
        })),
      ];
    case 'list_required':
      return [
        { label: ruleFactWords.onList, value: ruleFactWords.required },
        { label: ruleFactWords.appeal, value: yesNo(rule.appealAvailable) },
      ];
    case 'step':
      return [
        { label: ruleFactWords.step, value: ruleFactWords.stepValue(rule.order, rule.stepName) },
        { label: ruleFactWords.channels, value: rule.channels.map((channel) => ruleFactWords.channelNames[channel]).join(', ') },
        { label: ruleFactWords.proxy, value: yesNo(rule.proxyAllowed) },
      ];
    case 'deadline':
      return [
        { label: ruleFactWords.step, value: rule.stepName },
        { label: ruleFactWords.late, value: ruleFactWords.lateOutcome[rule.lateOutcome] },
      ];
  }
}
