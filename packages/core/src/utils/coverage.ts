import type { Citizen, StateCode } from '../types/citizen.js';
import { StateCodeSchema } from '../types/citizen.js';
import type { CoverageReport, Factor, FactorKey, Situation } from '../types/coverage.js';
import type { Condition, NumField, PolicyModel } from '../types/policy.js';
import { readChoice, readFlag, readNumber } from './factReader.js';
import type { NumCondition } from './rulesEngine.js';
import { rulesOfKind } from './rulesEngine.js';

// The coverage model. A factor is one thing about a citizen that the confirmed rules care about, with
// a few levels. A situation is one pair of levels from two different factors. Coverage counts the
// situations that at least one citizen exercises; a situation with a level that can't be measured
// (only appAccess=unknown) is counted apart as "No data" and is never covered or uncovered.

const BAND_LEVELS = ['below', 'at', 'above'];
const FLAG_LEVELS = ['true', 'false'];

/** The youngest age a test citizen is given: DOSM's working-age floor. A younger "applicant", such as the age 0 a
 * "no age limit" rule read as age >= 0 used to produce, is not a person who could apply. */
export const MIN_TEST_AGE = 15;

/** Lists the age bands a test citizen can stand in against an age limit: below needs a limit above MIN_TEST_AGE, at
 * needs one of at least MIN_TEST_AGE, and above is always reachable. */
export function reachableAgeBands(limit: number): string[] {
  return BAND_LEVELS.filter((level) => {
    if (level === 'below') return limit > MIN_TEST_AGE;
    return level === 'at' ? limit >= MIN_TEST_AGE : true;
  });
}
const APP_CHOICES = ['usable', 'not_usable'] as const;
const DAY_CHOICES = ['in_window', 'after_deadline'] as const;

type LevelReader = (model: PolicyModel, citizen: Citizen) => string | null;
interface Candidate { key: FactorKey; levels: string[]; applies: boolean }

/** Keeps the conditions on one numeric field, in order. */
export function numConditions(conditions: Condition[], field: NumField): NumCondition[] {
  return conditions.filter((condition): condition is NumCondition => condition.field === field);
}

/** Lists every eligibility condition on one numeric field, in rule order then condition order. */
export function conditionsOn(model: PolicyModel, field: NumField): NumCondition[] {
  return numConditions(rulesOfKind(model.rules, 'eligibility').flatMap(rule => rule.conditions), field);
}

/** Places a number below, at or above a limit by position alone, whatever the condition's operator. */
function bandOf(value: number, limit: number): string {
  if (value < limit) return 'below';
  return value === limit ? 'at' : 'above';
}

/** Reads a numeric fact's band against the first condition on that field, or null if either is missing. */
function bandLevel(model: PolicyModel, citizen: Citizen, field: 'householdIncome' | 'age'): string | null {
  const [condition] = conditionsOn(model, field);
  const value = readNumber(citizen, field);
  return condition && value !== 'unknown' ? bandOf(value, condition.value) : null;
}

/** Reads a yes/no fact as the level 'true' or 'false', or null when it can't be read. */
function flagLevel(citizen: Citizen, key: 'counterReachable' | 'hasHelper' | 'onRecipientList'): string | null {
  const value = readFlag(citizen, key);
  return value === 'unknown' ? null : String(value);
}

/** Reads a fact that must be one of a fixed set of words, or null when it can't be read. */
function choiceLevel(citizen: Citizen, key: 'actsOnDay' | 'state', choices: readonly string[]): string | null {
  const value = readChoice(citizen, key, choices);
  return value === 'unknown' ? null : value;
}

const LEVEL_READERS: Record<FactorKey, LevelReader> = {
  incomeBand: (model, citizen) => bandLevel(model, citizen, 'householdIncome'),
  ageBand: (model, citizen) => bandLevel(model, citizen, 'age'),
  appAccess: (_model, citizen) => readChoice(citizen, 'appAccess', APP_CHOICES),
  counterReachable: (_model, citizen) => flagLevel(citizen, 'counterReachable'),
  hasHelper: (_model, citizen) => flagLevel(citizen, 'hasHelper'),
  onRecipientList: (_model, citizen) => flagLevel(citizen, 'onRecipientList'),
  actsOnDay: (_model, citizen) => choiceLevel(citizen, 'actsOnDay', DAY_CHOICES),
  state: (_model, citizen) => choiceLevel(citizen, 'state', StateCodeSchema.options),
};

/** Reads which level of one factor a citizen is at; null when the fact can't be read (appAccess reads as 'unknown'). */
export function levelOf(factor: FactorKey, model: PolicyModel, citizen: Citizen): string | null {
  return LEVEL_READERS[factor](model, citizen);
}

/** Makes one factor; every level is measurable except appAccess=unknown. */
function makeFactor(key: FactorKey, levels: string[]): Factor {
  const measurable = Object.fromEntries(levels.map(level => [level, !(key === 'appAccess' && level === 'unknown')]));
  return { key, levels: [...levels], measurable };
}

/** Builds the factors that the confirmed rules care about, in a fixed order. */
export function buildFactorCatalogue(model: PolicyModel, states: StateCode[]): Factor[] {
  const steps = rulesOfKind(model.rules, 'step');
  const distinctStates = [...new Set(states)];
  const [ageCondition] = conditionsOn(model, 'age');
  const candidates: Candidate[] = [
    { key: 'incomeBand', levels: BAND_LEVELS, applies: conditionsOn(model, 'householdIncome').length > 0 },
    { key: 'ageBand', levels: ageCondition ? reachableAgeBands(ageCondition.value) : BAND_LEVELS, applies: ageCondition !== undefined },
    { key: 'appAccess', levels: [...APP_CHOICES, 'unknown'], applies: steps.some(step => step.channels.includes('app')) },
    { key: 'counterReachable', levels: FLAG_LEVELS, applies: true },
    { key: 'hasHelper', levels: FLAG_LEVELS, applies: steps.some(step => step.proxyAllowed !== false) },
    { key: 'onRecipientList', levels: FLAG_LEVELS, applies: rulesOfKind(model.rules, 'list_required').length > 0 },
    { key: 'actsOnDay', levels: [...DAY_CHOICES], applies: rulesOfKind(model.rules, 'deadline').length > 0 },
    { key: 'state', levels: distinctStates, applies: distinctStates.length >= 2 },
  ];
  return candidates.filter(candidate => candidate.applies).map(({ key, levels }) => makeFactor(key, levels));
}

/** Pairs every level of one factor with every level of another. */
function pairLevels(first: Factor, second: Factor): Situation[] {
  return first.levels.flatMap(a => second.levels.map(b => ({
    a: { factor: first.key, level: a },
    b: { factor: second.key, level: b },
  })));
}

/** Lists every situation: each pair of levels from two different factors, in factor order then level order. */
export function listSituations(factors: Factor[]): Situation[] {
  return factors.flatMap((first, i) => factors.slice(i + 1).flatMap(second => pairLevels(first, second)));
}

/** Tells whether both levels of a situation can be measured. */
function isMeasurable(factors: Factor[], situation: Situation): boolean {
  return [situation.a, situation.b].every(({ factor, level }) =>
    factors.find(candidate => candidate.key === factor)?.measurable[level] !== false);
}

/** Reads every factor's level for one citizen. */
function levelsOf(factors: Factor[], model: PolicyModel, citizen: Citizen): Partial<Record<FactorKey, string | null>> {
  return Object.fromEntries(factors.map(factor => [factor.key, levelOf(factor.key, model, citizen)]));
}

/** Measures how many measurable situations at least one citizen exercises, and lists the rest. */
export function measureCoverage(factors: Factor[], model: PolicyModel, citizens: Citizen[]): CoverageReport {
  const situations = listSituations(factors);
  const measurable = situations.filter(situation => isMeasurable(factors, situation));
  const seen = citizens.map(citizen => levelsOf(factors, model, citizen));
  const uncovered = measurable.filter(({ a, b }) =>
    !seen.some(levels => levels[a.factor] === a.level && levels[b.factor] === b.level));
  return {
    total: situations.length,
    covered: measurable.length - uncovered.length,
    noData: situations.length - measurable.length,
    uncovered,
  };
}
