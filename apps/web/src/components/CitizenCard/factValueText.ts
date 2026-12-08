import type { Fact, FactKey } from '@civic/core';
import { citizenshipWords, factValueWords, householdTypeWords, stateNames } from '@constants/copy';

// Turns a fact's stored value into the plain words a card shows, so a raw key such as SWK or not_usable never reaches the screen.

// The words for facts stored as a choice key. A key with no entry here (such as a value from the officer's own list) shows as is.
const CHOICE_WORDS: Partial<Record<FactKey, Record<string, string>>> = {
  state: stateNames,
  householdType: householdTypeWords,
  citizenship: citizenshipWords,
  appAccess: { usable: factValueWords.yes, not_usable: factValueWords.no },
  actsOnDay: { in_window: factValueWords.beforeDeadline, after_deadline: factValueWords.afterDeadline },
};

/** Gives a fact's value in plain words, such as "RM3,900", "Yes", "Sarawak" or "Unknown". */
export function factValueText(fact: Fact): string {
  const { key, value } = fact;
  if (value === 'unknown') return factValueWords.unknown;
  if (typeof value === 'boolean') return value ? factValueWords.yes : factValueWords.no;
  if (typeof value === 'number') {
    const digits = value.toLocaleString('en-US', { maximumFractionDigits: 2 });
    return key === 'householdIncome' ? `${factValueWords.ringgit}${digits}` : digits;
  }
  return CHOICE_WORDS[key]?.[value] ?? value;
}
