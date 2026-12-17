import {
  STATE_NAMES, budiMadani, buildFactorCatalogue, casesToCitizens, fixtureCitizens, fixtureModel,
  generatePairwise, measureCoverage, runJourney, splitClauses, strSara,
  type Channel, type Condition, type PolicyModel, type PolicyRule, type PolicyVersion as SavedVersion,
  type ProjectResponse, type StateCode,
} from '@civic/core';
import type { WorldSource } from './buildWorldData';

// Small projects for the data lane's tests and the side-effect fixture, built from @civic/core's Appendix A fixture:
// seven Sarawak households, one income rule (clause 4) and one acknowledge step (clause 10). Moving clause 10 from the
// app to a counter helps H2 (no app, near a counter) and blocks H7 (app, no counter): a true side effect.

/** A confirmed version whose acknowledge step allows the given channels. */
export function version(number: number, channels: Channel[], confirmed = true): SavedVersion {
  return {
    number, model: fixtureModel(channels), editedClauseIds: number > 1 ? ['10'] : [],
    ...(confirmed ? { confirmedAt: `2026-12-0${number}T09:00:00.000Z` } : {}),
  };
}

/** A project tested on version 1 (app only) and amended to version 2 (counter only). */
export function sideEffectProject(): WorldSource {
  return {
    id: 'p-side-effect', name: 'Counter-only acknowledgement (test policy)',
    versions: [version(1, ['app']), version(2, ['counter'])], suite: fixtureCitizens(), runs: [{ version: 1 }],
  };
}

/** The same project before any Refine version: one confirmed, tested version. */
export function unamendedProject(): WorldSource {
  return { ...sideEffectProject(), id: 'p-unamended', versions: [version(1, ['app'])] };
}

const FIXTURE_STATES: StateCode[] = ['JHR', 'KUL', 'SGR', 'SBH', 'SWK', 'LBN'];
const AT = '2026-12-01T09:00:00.000Z';
const PENINSULAR = (Object.keys(STATE_NAMES) as StateCode[]).filter((state) => !['SBH', 'SWK', 'LBN'].includes(state));

type Eligibility = Extract<PolicyRule, { kind: 'eligibility' }>;

function coverage(id: string, clauseId: string, category: string, quote: string, conditions: Condition[], options: {
  requiredForAll?: boolean;
  unchecked?: string[];
} = {}): Eligibility {
  return { id, clauseId, kind: 'eligibility', category, quote, conditions, source: 'document', ...options };
}

/** A transparent local reading and the same deterministic round-one generator used by the saved SKAS example. */
function sampleReplay(id: string, title: string, pages: string[], rules: PolicyRule[]): ProjectResponse {
  const clauses = splitClauses(pages);
  const readings: PolicyModel['readings'] = clauses.map((clause) => {
    const checks = rules.filter((rule) => rule.clauseId === clause.id);
    const notModelled = checks.flatMap((rule) => rule.kind === 'eligibility' ? rule.unchecked ?? [] : []);
    return {
      clauseId: clause.id, status: checks.length ? 'rule' : 'no_rule',
      plainSummary: 'Local sample replay', quotes: checks.map((rule) => rule.quote),
      ruleIds: checks.map((rule) => rule.id), ...(notModelled.length ? { notModelled } : {}),
    };
  });
  const model: PolicyModel = { family: 'household_cash_aid', clauses, readings, rules, questions: [] };
  const factors = buildFactorCatalogue(model, FIXTURE_STATES);
  const suite = casesToCitizens(generatePairwise(factors), model, {
    states: FIXTURE_STATES, round: 1, version: 1, idPrefix: 'CZ',
  });
  // The general generator targets the first category. Add one independently generated witness per
  // reachable category, verifying against the full policy so overlapping categories stay in order.
  for (const rule of rules) {
    if (rule.kind !== 'eligibility' || rule.requiredForAll || rule.conditions.length === 0) continue;
    const target = { ...model, rules: rules.filter((other) => other === rule || other.kind !== 'eligibility' || other.requiredForAll) };
    const cases = generatePairwise(buildFactorCatalogue(target, FIXTURE_STATES));
    const generated = casesToCitizens(cases, target, {
      states: FIXTURE_STATES, round: 1, version: 1, idPrefix: `CZ-${rule.id}`,
    });
    const witness = generated.find((citizen) => {
      const journey = runJourney(model, 1, citizen);
      return rule.unchecked ? journey.outcome === 'unknown' && journey.unknownCause?.ruleId === rule.id
        : journey.outcome === 'route_open' && journey.steps.some((step) => step.ruleId === rule.id && step.result === 'pass');
    });
    if (witness) suite.push(witness);
  }
  return {
    id, name: `${title} (local sample replay)`, isExample: true, createdAt: AT,
    versions: [{ number: 1, model, confirmedAt: AT, editedClauseIds: [] }],
    suite,
    runs: [{
      id: 'local-replay', version: 1, status: 'done', rounds: 1, startedAt: AT,
      stopReason: 'Local sample replay', journeys: suite.map((citizen) => runJourney(model, 1, citizen)),
      coverage: measureCoverage(factors, model, suite),
    }],
    issues: [], retests: [], aiLog: [], approvals: [],
  };
}

/** Replays the BUDI sample. The household engine lacks the evidence needed to confirm any of its three tracks. */
export function budiMadaniProject(): ProjectResponse {
  return sampleReplay('budi-madani-local', 'BUDI MADANI', budiMadani.pages, [
    coverage('scope', '2', 'Peninsular Malaysia', 'Sabah, Sarawak, and the Federal Territory of\nLabuan are excluded',
      [{ field: 'state', op: 'in', values: PENINSULAR }], { requiredForAll: true }),
    coverage('individu', '3', 'BUDI Individu / BUDI Diesel', 'Malaysian citizen; vehicle\nregistered with JPJ with\nactive road tax', [
      { field: 'citizenship', op: 'in', values: ['citizen'] },
    ], { unchecked: ['Private diesel vehicle ownership', 'JPJ registration and active road tax', 'Vehicle class and registration holder'] }),
    coverage('agri', '3', 'BUDI Agri-Komoditi', 'Formally registered with the\nrelevant agricultural or\ncommodity ministry', [],
      { unchecked: ['Small-scale agricultural activity', 'Agricultural or commodity ministry registration'] }),
    coverage('skds', '3', 'SKDS 1.0 & SKDS 2.0', 'Registered commercial\noperator approved under\nKPDN MySubsidi', [],
      { unchecked: ['Eligible commercial vehicle', 'KPDN MySubsidi approval'] }),
  ]);
}

const spouseFree = ['single', 'single_parent', 'widowed', 'divorced'] as const;

/** Replays the cash-aid route. Separate SARA registry, card, and retailer checks lack source citizen facts. */
export function strSaraProject(): ProjectResponse {
  const householdRules = ([['Tier 1 Households', 0, 2500], ['Tier 2 Households', 2501, 5000]] as const)
    .flatMap(([category, minimum, maximum], index) => {
      const quote = index === 0 ? 'Gross monthly household income of RM2,500 and below.'
        : 'Gross monthly household income of RM2,501 to RM5,000.';
      const income: Condition[] = [
        { field: 'householdIncome', op: '>=', value: minimum }, { field: 'householdIncome', op: '<=', value: maximum },
      ];
      return [
        coverage(`tier-${index + 1}-married`, '2', `${category} – married`, quote, [
          { field: 'householdType', op: 'in', values: ['married'] }, ...income,
        ]),
        coverage(`tier-${index + 1}-parent`, '2', `${category} – single parent`, quote, [
          { field: 'householdType', op: 'in', values: ['single_parent'] },
          { field: 'eligibleChildren', op: '>', value: 0 }, ...income,
        ]),
      ];
    });
  const single: Condition[] = [
    { field: 'householdType', op: 'in', values: [...spouseFree] },
    { field: 'eligibleChildren', op: '==', value: 0 },
    { field: 'householdIncome', op: '<=', value: 2500 },
    { field: 'age', op: '<=', value: 59 },
  ];
  return sampleReplay('str-sara-local', 'STR & SARA', strSara.pages, [
    coverage('citizenship', '2', 'Malaysian citizens residing in Malaysia', 'Applicants must be Malaysian citizens residing in Malaysia', [
      { field: 'citizenship', op: 'in', values: ['citizen'] },
      { field: 'state', op: 'in', values: Object.keys(STATE_NAMES) as StateCode[] },
    ], { requiredForAll: true }),
    ...householdRules,
    coverage('senior', '2', 'Senior Citizens', 'Aged 60 years and above, without a spouse', [
      { field: 'householdType', op: 'in', values: [...spouseFree] },
      { field: 'age', op: '>=', value: 60 },
      { field: 'householdIncome', op: '<=', value: 5000 },
    ]),
    coverage('single', '2', 'Single Individuals', 'Aged 21 to 59 years', [
      ...single, { field: 'age', op: '>=', value: 21 },
    ], { unchecked: ['Full-time higher education student status'] }),
    coverage('single-oku', '2', 'Single Individuals – OKU', 'aged 19 to 59 years for registered Persons with Disabilities', [
      ...single, { field: 'age', op: '>=', value: 19 },
    ], { unchecked: ['OKU registration', 'Full-time higher education student status'] }),
    {
      id: 'registration', clauseId: '4', kind: 'step', stepName: 'Register or update STR records',
      quote: 'Applicants must register or update household records online', source: 'document',
      order: 1, channels: ['app'], proxyAllowed: 'unknown',
    },
  ]);
}
