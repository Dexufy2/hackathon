import type { Citizen, Fact, FactKey, FactValue } from '../types/citizen.js';
import type { Channel, PolicyModel } from '../types/policy.js';

// The master plan's Appendix A fixture: one income rule (clause 4) and one acknowledge step (clause 10),
// plus seven fictional Sarawak households. H7 can use the app but can't reach a counter, so a
// counter-only change is caught as a side effect. Tasks 5, 6, 13 and the web tests reuse it.

const INCOME_QUOTE = 'monthly gross household income below RM4,670';

const CHANNEL_WORDS: Record<Channel, string> = {
  app: 'in the S Pay Global app',
  counter: 'at an authorised counter',
  phone: 'by phone',
  agent: 'through an authorised agent',
};

const HOUSEHOLDS = [
  { id: 'H1', name: 'Faridah', income: 4669, app: 'usable', counter: true,
    story: 'Faridah sells kuih from a stall in Kuching and does most of her paperwork on her phone.' },
  { id: 'H2', name: 'Bob', income: 3900, app: 'not_usable', counter: true,
    story: 'Bob is a retired fisherman in Sibu whose old phone cannot run the app, though the district office is a short bus ride away.' },
  { id: 'H3', name: 'Kong Ah Seng', income: 3100, app: 'not_usable', counter: false,
    story: 'Kong Ah Seng grows pepper near Serian, has no smartphone and lives far from any office.' },
  { id: 'H4', name: 'Mary anak Jalong', income: 4200, app: 'unknown', counter: false,
    story: 'Mary anak Jalong lives in a longhouse up the Rajang, and nobody has checked whether she can use the app.' },
  { id: 'H5', name: 'Ravi', income: 4670, app: 'usable', counter: true,
    story: 'Ravi is a clerk in Miri whose household earns exactly RM4,670 a month.' },
  { id: 'H6', name: 'Nurul', income: 4671, app: 'not_usable', counter: true,
    story: 'Nurul works shifts at a clinic in Bintulu and her household earns RM4,671 a month.' },
  { id: 'H7', name: 'Siti', income: 4000, app: 'usable', counter: false,
    story: 'Siti is a young mother in Lawas who uses the app easily but cannot get to a counter.' },
] as const;

/** Joins the channel phrases the way clause 10 would list them. */
function describeChannels(channels: Channel[]): string {
  return channels.map(channel => CHANNEL_WORDS[channel]).join(' or ');
}

/** Builds the Appendix A policy model whose acknowledge step allows the given channels. */
export function fixtureModel(channels: Channel[]): PolicyModel {
  const ackQuote = `acknowledge the SKAS claim request once ${describeChannels(channels)}`;
  return {
    family: 'household_cash_aid',
    clauses: [
      { id: '4', page: 1, text: `Category 1 Household: a household with a ${INCOME_QUOTE} receives RM1,100.` },
      { id: '10', page: 2, text: `The recipient must ${ackQuote}. No one may acknowledge on the recipient's behalf.` },
    ],
    readings: [
      { clauseId: '4', status: 'rule', plainSummary: 'Households earning under RM4,670 a month are covered.', quotes: [INCOME_QUOTE], ruleIds: ['R4'] },
      { clauseId: '10', status: 'rule', plainSummary: 'Recipients must acknowledge the claim once themselves, using only the ways listed.', quotes: [ackQuote], ruleIds: ['R10'] },
    ],
    rules: [
      { id: 'R4', clauseId: '4', quote: INCOME_QUOTE, source: 'document', kind: 'eligibility', category: 'Household',
        conditions: [{ field: 'householdIncome', op: '<', value: 4670 }] },
      { id: 'R10', clauseId: '10', quote: ackQuote, source: 'document', kind: 'step', stepName: 'acknowledge', order: 1,
        channels: [...channels], proxyAllowed: false },
    ],
    questions: [],
  };
}

/** Makes one fact with source 'assumed', as every fixture fact is. */
function assumed(key: FactKey, value: FactValue): Fact {
  return { key, value, source: 'assumed' };
}

/** Builds the seven Appendix A citizens, H1 to H7, as fresh objects. */
export function fixtureCitizens(): Citizen[] {
  return HOUSEHOLDS.map(household => ({
    id: household.id,
    name: household.name,
    story: household.story,
    facts: [
      assumed('state', 'SWK'),
      assumed('householdIncome', household.income),
      assumed('appAccess', household.app),
      assumed('counterReachable', household.counter),
      assumed('hasHelper', false),
      assumed('onRecipientList', true),
      assumed('actsOnDay', 'in_window'),
    ],
    origin: 'pairwise',
    round: 1,
    createdInVersion: 1,
  }));
}
