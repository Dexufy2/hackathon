import type { Citizen, Citizenship, FactKey, FactValue } from '../types/citizen.js';
import { CitizenshipSchema } from '../types/citizen.js';

// Defensive readers for citizen facts. A fact's value is not typed by its key, so each reader
// accepts only the shape it expects: a missing fact, the string 'unknown', or a value of the
// wrong type all read as 'unknown'. Readers never throw.

export type Unknown = 'unknown';

/** Finds the raw value of one fact, or 'unknown' when the citizen has no such fact. */
function readRaw(citizen: Citizen, key: FactKey): FactValue {
  return citizen.facts.find(fact => fact.key === key)?.value ?? 'unknown';
}

/** Reads a numeric fact such as householdIncome. */
export function readNumber(citizen: Citizen, key: FactKey): number | Unknown {
  const value = readRaw(citizen, key);
  return typeof value === 'number' && Number.isFinite(value) ? value : 'unknown';
}

/** Reads a yes/no fact such as counterReachable, hasHelper or onRecipientList. */
export function readFlag(citizen: Citizen, key: FactKey): boolean | Unknown {
  const value = readRaw(citizen, key);
  return typeof value === 'boolean' ? value : 'unknown';
}

/** Reads a fact that must be one of a fixed set of words, such as appAccess or actsOnDay. */
export function readChoice<T extends string>(citizen: Citizen, key: FactKey, choices: readonly T[]): T | Unknown {
  const value = readRaw(citizen, key);
  return choices.find(choice => choice === value) ?? 'unknown';
}

/** Reads citizenship: the citizenship fact, else the citizen's data profile, as saved suites from before the fact have it. */
export function readCitizenship(citizen: Citizen): Citizenship | Unknown {
  const fact = readChoice(citizen, 'citizenship', CitizenshipSchema.options);
  return fact === 'unknown' ? citizen.profile?.citizenship ?? 'unknown' : fact;
}
