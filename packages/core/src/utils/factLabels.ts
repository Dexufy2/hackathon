import type { FactKey } from '../types/citizen.js';

// Plain, sentence-case names for the ten facts, for messages an officer reads.

export const FACT_LABELS: Record<FactKey, string> = {
  state: 'State',
  householdIncome: 'Household income',
  age: 'Age',
  householdType: 'Household type',
  eligibleChildren: 'Eligible children',
  onRecipientList: 'On the recipient list',
  appAccess: 'Can use the app',
  counterReachable: 'Can reach a counter',
  hasHelper: 'Has someone who can help',
  actsOnDay: 'When they act',
};
