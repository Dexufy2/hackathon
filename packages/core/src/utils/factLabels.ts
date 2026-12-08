import type { Citizenship, FactKey, StateCode } from '../types/citizen.js';

// Plain, sentence-case names for the facts, and for the states and citizenship values, for messages an officer reads.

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
  citizenship: 'Citizenship',
};

export const STATE_NAMES: Record<StateCode, string> = {
  JHR: 'Johor', KDH: 'Kedah', KTN: 'Kelantan', MLK: 'Melaka', NSN: 'Negeri Sembilan', PHG: 'Pahang', PRK: 'Perak',
  PLS: 'Perlis', PNG: 'Pulau Pinang', SGR: 'Selangor', TRG: 'Terengganu', KUL: 'Kuala Lumpur', PJY: 'Putrajaya',
  SBH: 'Sabah', SWK: 'Sarawak', LBN: 'Labuan',
};

export const CITIZENSHIP_NAMES: Record<Citizenship, string> = { citizen: 'Malaysian citizen', non_citizen: 'not a Malaysian citizen' };
