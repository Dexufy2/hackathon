import type { Citizen, Citizenship, Fact, FactKey, FactValue, HouseholdType, StateCode } from '../types/citizen.js';
import { HouseholdTypeSchema } from '../types/citizen.js';
import type { FactorKey } from '../types/coverage.js';
import type { Condition, PolicyModel } from '../types/policy.js';
import { MIN_TEST_AGE, conditionsOn, numConditions } from './coverage.js';
import { readChoice, readFlag, readNumber } from './factReader.js';
import { pickName } from './malaysianNames.js';
import type { NumCondition } from './rulesEngine.js';
import { splitEligibility } from './rulesEngine.js';

// Turns pairwise rows ("cases") into citizens. A case sets the facts its factors test. Every other
// fact gets a neutral value that keeps the citizen on the passing path for the rules the case doesn't
// test, so a citizen is only stopped by what its case is about. With several categories, neutral values
// aim at one: the category holding the first income condition, else the first. Ages, incomes and
// household details are plausible and deterministic, seeded by the case's position. Sources: every fact is 'assumed',
// except a value of 'unknown' (source 'unknown') and the state ('data' only if the officer picked it).

export interface CaseOptions { round: number; version: number; idPrefix: string; states?: StateCode[] }

type Levels = Partial<Record<FactorKey, string>>;
type TypeCondition = Extract<Condition, { field: 'householdType' }>;
type CitizenshipCondition = Extract<Condition, { field: 'citizenship' }>;
interface CaseContext { levels: Levels; model: PolicyModel; target: Condition[]; seed: number; states?: StateCode[] }

// A band level becomes an amount: under the limit by `gap` (rounded to `unit`), on it, or just over it, never under
// `floor`. A level the floor makes impossible (below or at an age limit under MIN_TEST_AGE) gives no amount, so the
// citizen takes a plausible passing value instead and reads back in the band it really stands in.
const BANDS = {
  householdIncome: { factor: 'incomeBand', gap: 770, unit: 10, floor: 0 },
  age: { factor: 'ageBand', gap: 5, unit: 1, floor: MIN_TEST_AGE },
} as const;

// Moves a value just far enough to pass one condition.
const PASS: Record<NumCondition['op'], (value: number, limit: number) => number> = {
  '<': (value, limit) => Math.min(value, limit - 1),
  '<=': (value, limit) => Math.min(value, limit),
  '>': (value, limit) => Math.max(value, limit + 1),
  '>=': (value, limit) => Math.max(value, limit),
  '==': (_value, limit) => limit,
};

const APP_CHOICES = ['usable', 'not_usable'] as const;
const DAY_CHOICES = ['in_window', 'after_deadline'] as const;

const LABELS: { label: string; applies: (citizen: Citizen) => boolean }[] = [
  { label: "Can't use the app", applies: citizen => readChoice(citizen, 'appAccess', APP_CHOICES) === 'not_usable' },
  { label: 'App access unknown', applies: citizen => readChoice(citizen, 'appAccess', APP_CHOICES) === 'unknown' },
  { label: "Can't reach a counter", applies: citizen => readFlag(citizen, 'counterReachable') === false },
  { label: 'Has someone who can help', applies: citizen => readFlag(citizen, 'hasHelper') === true },
  { label: 'Not on the recipient list', applies: citizen => readFlag(citizen, 'onRecipientList') === false },
  { label: 'Acts after the deadline', applies: citizen => readChoice(citizen, 'actsOnDay', DAY_CHOICES) === 'after_deadline' },
];

/** Gives the code-generated labels for a citizen's known, notable facts, in plain sentence case. */
export function describeCitizen(citizen: Citizen): string[] {
  return LABELS.filter(entry => entry.applies(citizen)).map(entry => entry.label);
}

/** Turns a band level into an amount at or above the band's floor, or undefined for a level that isn't a band or
 * that the floor makes impossible. */
function bandAmount(level: string | undefined, limit: number, band: { gap: number; unit: number; floor: number }): number | undefined {
  if (level === 'below') {
    const amount = Math.max(band.floor, Math.round((limit - band.gap) / band.unit) * band.unit);
    return amount < limit ? amount : undefined;
  }
  if (level === 'at') return limit >= band.floor ? limit : undefined;
  return level === 'above' ? Math.max(band.floor, limit + 1) : undefined;
}

/** Moves a plausible value until it passes each condition on its field, in rule order. */
function passAll(conditions: NumCondition[], plausible: number): number {
  return conditions.reduce((value, condition) => PASS[condition.op](value, condition.value), plausible);
}

/** Picks the conditions neutral values aim to pass: those required of everyone, and the category with the first income
 * condition, else the first category. */
function targetConditions(model: PolicyModel): Condition[] {
  const { required, categories } = splitEligibility(model.rules);
  const target = categories.find(rule => numConditions(rule.conditions, 'householdIncome').length > 0) ?? categories[0];
  return [...required.flatMap(rule => rule.conditions), ...(target?.conditions ?? [])];
}

/** Picks the citizenship the target's citizenship condition accepts first, else a citizen. */
function citizenshipFor(target: Condition[]): Citizenship {
  const condition = target.find((candidate): candidate is CitizenshipCondition => candidate.field === 'citizenship');
  return condition?.values[0] ?? 'citizen';
}

/** Picks a banded number: the case's amount if the case tests it, else a plausible value that passes the target. */
function bandedNumber(context: CaseContext, field: keyof typeof BANDS, plausible: number): number {
  const band = BANDS[field];
  const [first] = conditionsOn(context.model, field);
  const amount = first ? bandAmount(context.levels[band.factor], first.value, band) : undefined;
  return amount ?? passAll(numConditions(context.target, field), plausible);
}

/** Picks a household type the target's household-type condition accepts, else a plausible one. */
function householdTypeFor(target: Condition[], seed: number): HouseholdType {
  const condition = target.find((candidate): candidate is TypeCondition => candidate.field === 'householdType');
  const choices = condition && condition.values.length > 0 ? condition.values : HouseholdTypeSchema.options;
  return choices[seed % choices.length] ?? 'married';
}

/** Turns a 'true'/'false' level into a yes/no value, keeps the neutral value when unset, else unknown. */
function flagValue(level: string | undefined, neutral: boolean): FactValue {
  if (level === undefined) return neutral;
  if (level === 'true' || level === 'false') return level === 'true';
  return 'unknown';
}

/** Makes one test fact: assumed, unless its value is unknown. */
function testFact(key: FactKey, value: FactValue): Fact {
  return { key, value, source: value === 'unknown' ? 'unknown' : 'assumed' };
}

/** Picks the state: the case's level, else the one selected state, else unknown; from data only if picked. */
function stateFact(levels: Levels, states: StateCode[] | undefined): Fact {
  const onlyState = states?.length === 1 ? states[0] : undefined;
  const value = levels.state ?? onlyState ?? 'unknown';
  const picked = states?.some(state => state === value) ?? false;
  return { key: 'state', value, source: picked ? 'data' : 'unknown' };
}

/** Builds all eleven facts for one case, in the fixed fact order. */
function buildFacts(context: CaseContext): Fact[] {
  const { levels, target, seed } = context;
  return [
    stateFact(levels, context.states),
    testFact('householdIncome', bandedNumber(context, 'householdIncome', 1800 + ((seed * 530) % 5000))),
    testFact('age', bandedNumber(context, 'age', 22 + ((seed * 7) % 45))),
    testFact('householdType', householdTypeFor(target, seed)),
    testFact('eligibleChildren', passAll(numConditions(target, 'eligibleChildren'), seed % 4)),
    testFact('onRecipientList', flagValue(levels.onRecipientList, true)),
    testFact('appAccess', levels.appAccess ?? 'usable'),
    testFact('counterReachable', flagValue(levels.counterReachable, true)),
    testFact('hasHelper', flagValue(levels.hasHelper, false)),
    testFact('actsOnDay', levels.actsOnDay ?? 'in_window'),
    testFact('citizenship', citizenshipFor(target)),
  ];
}

/** Writes an amount the Malaysian way, as in RM4,670. */
function formatRinggit(amount: number | 'unknown'): string {
  return amount === 'unknown' ? 'an unknown amount' : `RM${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

/** Writes one plain sentence about a citizen from their name, age, income and labels. */
function tellStory(citizen: Citizen): string {
  const income = formatRinggit(readNumber(citizen, 'householdIncome'));
  const head = `${citizen.name}, ${readNumber(citizen, 'age')}, earns ${income} a month`;
  const labels = describeCitizen(citizen).map(label => label.charAt(0).toLowerCase() + label.slice(1));
  return labels.length > 0 ? `${head}: ${labels.join(', ')}.` : `${head}.`;
}

/** Turns one case into one citizen, numbered by its position. */
function caseToCitizen(context: CaseContext, opts: CaseOptions): Citizen {
  const citizen: Citizen = {
    id: `${opts.idPrefix}-${String(context.seed + 1).padStart(4, '0')}`,
    name: pickName(context.seed).name,
    story: '',
    facts: buildFacts(context),
    origin: 'pairwise',
    round: opts.round,
    createdInVersion: opts.version,
  };
  return { ...citizen, story: tellStory(citizen) };
}

/** Turns pairwise rows into labelled citizens; facts a row doesn't set keep the citizen on the passing path. */
export function casesToCitizens(cases: Record<FactorKey, string>[], model: PolicyModel, opts: CaseOptions): Citizen[] {
  const target = targetConditions(model);
  return cases.map((levels, seed) => caseToCitizen({ levels, model, target, seed, states: opts.states }, opts));
}
