import type { Lang, WorldCitizen } from '../types';
import { HUD_KEYS, formatCount, type HudKey } from './hudText';
import type { HudTranslate } from './storyAdapter';

// The short facts that tell one citizen from another on the select card and the ending: age, monthly household
// income, household type and children. They come from the citizen's traits; anything missing is left out or said so.

/** Lists a citizen's facts in reading order, such as ["Age 34", "RM1,500 a month", "Married couple", "2 children"]. */
export function citizenFacts(citizen: WorldCitizen, t: HudTranslate, lang: Lang): string[] {
  const facts: string[] = [];
  facts.push(citizen.age === null ? t('select.unknownAge') : t('dialogue.age', { age: citizen.age }));

  const income = citizen.traits.householdIncome;
  facts.push(typeof income === 'number' && Number.isFinite(income) && income >= 0
    ? t('select.income', { amount: formatCount(income, lang) })
    : t('select.noIncome'));

  const type = citizen.traits.householdType;
  if (typeof type === 'string' && type.trim()) facts.push(householdWord(type, t));

  const children = citizen.traits.eligibleChildren;
  if (typeof children === 'number' && children > 0) {
    facts.push(children === 1 ? t('household.oneChild') : t('household.children', { count: children }));
  }
  return facts;
}

/** Names a household type in words, falling back to the raw value made readable ("single_parent" to "Single parent"). */
function householdWord(type: string, t: HudTranslate): string {
  const key = `household.${type}`;
  if ((HUD_KEYS as readonly string[]).includes(key)) return t(key as HudKey);
  const words = type.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Formats a ringgit amount the way the HUD shows it, such as "RM300". */
export function formatRinggit(amount: number, lang: Lang): string {
  return `RM${formatCount(amount, lang)}`;
}
