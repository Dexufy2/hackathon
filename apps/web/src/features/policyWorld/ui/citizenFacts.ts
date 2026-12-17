import type { Lang, WorldCitizen } from '../types';
import { journeyDifferences, shownOutcome, sureAidRm } from './journey';
import { plainStepReason, presentStep } from './stepText';
import { HUD_KEYS, formatCount, placeholderStrings, type HudKey } from './hudText';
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
  const note = youngMarriedHousehold(citizen, lang);
  if (note) facts.push(note);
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

/** First given name for follow-up copy after the full display name has already been shown. */
export function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] || displayName;
}

/** Explains an unusual trait combination as a simulation case without guessing its origin. */
export function youngMarriedHousehold(citizen: WorldCitizen, lang: Lang): string | null {
  if (citizen.age === null || !Number.isFinite(citizen.age) || citizen.age < 0 || citizen.age >= 18 || citizen.traits.householdType !== 'married') return null;
  return placeholderStrings[lang]['dialogue.youngMarried'];
}

/**
 * Short outcome arc, as "Blocked → Can claim RM1,100". A claim that rests on an appeal reads "Can claim after appeal"
 * with no amount, and an amount shows only where the claim is sure.
 */
export function pickerComparison(citizen: WorldCitizen, t: HudTranslate, lang: Lang): string {
  const outcome = (version: 'original' | 'amended') => {
    const label = t(`outcome.${shownOutcome(citizen, version)}`);
    const amount = sureAidRm(citizen, version);
    return amount !== null ? t('select.outcomeAmount', { outcome: label, amount: formatRinggit(amount, lang) }) : label;
  };
  const original = outcome('original');
  const amended = outcome('amended');
  return original === amended ? original : `${original} → ${amended}`;
}

/** The check that changes the route, or the current barrier if the person still cannot claim. */
export function pickerStake(citizen: WorldCitizen, _t: HudTranslate, lang: Lang): string {
  const rows = journeyDifferences(citizen);
  const decisive = rows.find(({ original, amended }) => original && amended && original.result !== amended.result)
    ?? rows.find(({ original, amended }) => original && amended);
  const selected = decisive?.[citizen.change === 'newly_blocked' ? 'amended' : 'original']
    ?? citizen.journey.amended.steps.find((step) => step.result === 'blocked' || step.result === 'unclear');
  if (selected) return presentStep(selected, lang).text;
  const reason = citizen.reason[citizen.change === 'newly_helped' ? 'original' : 'amended'];
  return reason ? plainStepReason(reason.text, lang) : '';
}
