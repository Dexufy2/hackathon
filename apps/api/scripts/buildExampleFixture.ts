import {
  buildFactorCatalogue, casesToCitizens, compareVersions, fixtureCitizens, fixtureModel, generatePairwise, groupIssues,
  measureCoverage, runJourney,
  type Channel, type Citizen, type Issue, type PolicyModel, type PolicyVersion, type Project, type RetestResult, type Run,
  type StateCode,
} from '@civic/core';
import { saveExampleTemplate } from '../src/services/exampleStore.js';

// Builds the SKAS 2026 example from core's Appendix A fixture, with no AI call, and writes it to
// apps/api/fixtures/skas-2026/project.json. V1 (app only) is confirmed and run; V2 is the officer's typed,
// counter-only quick fix; V3 is app or counter. Every outcome, retest and issue comes from core, in the order a
// live project makes them. The timestamps are fixed, so running it twice writes the same file.
// Run from the repo root: npx tsx apps/api/scripts/buildExampleFixture.ts

interface Wording { channels: Channel[]; quote?: string }

const STATES: StateCode[] = ['SWK', 'SGR'];
const NO_PROXY = "No one may acknowledge on the recipient's behalf.";
// The officer's typed edits of clause 10: V2 swaps the app for a counter, V3 keeps the app and adds the counter.
const V2_WORDING: Wording = { channels: ['counter'], quote: 'acknowledge at an authorised counter of the Welfare Department of Sarawak or a Talikhidmat Centre' };
const V3_WORDING: Wording = {
  channels: ['app', 'counter'],
  quote: 'acknowledge through the S Pay Global app or at an authorised counter of the Welfare Department of Sarawak or a Talikhidmat Centre',
};
// The brief's words for add_route, which is what both edits mean to do.
const INTENT_NOTE = 'Add another way to complete a step';
const AT = {
  created: '2026-12-05T01:00:00.000Z', v1: '2026-12-05T01:05:00.000Z', run: '2026-12-05T01:06:00.000Z',
  v2: '2026-12-05T01:20:00.000Z', v3: '2026-12-05T01:35:00.000Z',
} as const;

/** Builds the fixture model for the given channels, with clause 10 reworded to the officer's text when there is one. */
function buildModel(wording: Wording): PolicyModel {
  const model = fixtureModel(wording.channels);
  const { quote } = wording;
  if (!quote) return model;
  // Text, reading quote and rule quote change together, so every quote is still found in its clause.
  const clauses = model.clauses.map((c) => (c.id === '10' ? { ...c, text: `Recipients must ${quote}. ${NO_PROXY}` } : c));
  const readings = model.readings.map((r) => (r.clauseId === '10' ? { ...r, quotes: [quote] } : r));
  const rules = model.rules.map((rule) => (rule.clauseId === '10' ? { ...rule, quote } : rule));
  return { ...model, clauses, readings, rules };
}

/** Builds the three confirmed versions: V1 as read, then the two typed edits of clause 10, neither suggested by AI. */
function buildVersions(): PolicyVersion[] {
  const edit = { intent: ['add_route' as const], intentNote: INTENT_NOTE, editedClauseIds: ['10'] };
  return [
    { number: 1, model: buildModel({ channels: ['app'] }), confirmedAt: AT.v1, editedClauseIds: [] },
    { number: 2, model: buildModel(V2_WORDING), confirmedAt: AT.v2, ...edit },
    { number: 3, model: buildModel(V3_WORDING), confirmedAt: AT.v3, ...edit },
  ];
}

/** Builds the suite: round 1's pairwise citizens for Sarawak and Selangor, as a live run makes them, then H1 to H7. */
function buildSuite(v1: PolicyVersion): Citizen[] {
  const cases = generatePairwise(buildFactorCatalogue(v1.model, STATES));
  const pairwise = casesToCitizens(cases, v1.model, { round: 1, version: v1.number, idPrefix: 'CZ', states: STATES });
  return [...pairwise, ...fixtureCitizens()];
}

/** Runs the whole suite on V1 with runJourney and measures its coverage; the run is done with no AI cost. */
function buildRun(v1: PolicyVersion, suite: Citizen[]): Run {
  const journeys = suite.map((citizen) => runJourney(v1.model, v1.number, citizen));
  const coverage = measureCoverage(buildFactorCatalogue(v1.model, STATES), v1.model, suite);
  // Round 1's pairwise citizens reach every situation; the example's test checks it, so this stop reason stays true.
  return {
    id: 'run-1', version: v1.number, status: 'done', rounds: 1, journeys, coverage, stopReason: 'All situations tested',
    startedAt: AT.run, costUsd: 0,
  };
}

/** Retests each version against the one before, as a live retest does, regrouping the issues after each. */
function buildRetests(versions: PolicyVersion[], suite: Citizen[], firstIssues: Issue[]): { retests: RetestResult[]; issues: Issue[] } {
  let issues = firstIssues;
  const retests = versions.slice(1).map((to, i) => {
    const from = versions[i] as PolicyVersion;
    const after = suite.map((citizen) => runJourney(to.model, to.number, citizen));
    const before = suite.map((citizen) => runJourney(from.model, from.number, citizen));
    issues = groupIssues({ journeys: after, model: to.model, version: to.number, previous: issues });
    return compareVersions({ before, after, intents: to.intent ?? [] });
  });
  return { retests, issues };
}

/** Builds the whole example project from core alone. */
function buildExample(): Project {
  const versions = buildVersions();
  const v1 = versions[0] as PolicyVersion;
  const suite = buildSuite(v1);
  const run = buildRun(v1, suite);
  const firstIssues = groupIssues({ journeys: run.journeys, model: v1.model, version: v1.number, previous: [] });
  const { retests, issues } = buildRetests(versions, suite, firstIssues);
  const approvals = versions.map((v) => ({ at: v.confirmedAt ?? AT.created, what: `Confirmed the reading of version ${v.number}` }));
  return {
    id: 'skas-2026-example', name: 'SKAS 2026 example', createdAt: AT.created, isExample: true, pdfName: 'policy.pdf',
    versions, population: { mode: 'public', states: STATES }, suite, runs: [run], issues, retests, aiLog: [], approvals,
  };
}

const example = buildExample();
const saved = await saveExampleTemplate(example);
if (saved.ok) {
  const counts = example.retests.map((r) => `V${r.fromVersion} to V${r.toVersion}: ${JSON.stringify(r.counts)}`);
  console.log(`Wrote the example: ${example.suite.length} citizens, ${example.issues.length} issues.\n${counts.join('\n')}`);
} else {
  console.log(`Could not write the example: ${saved.error}`);
  process.exitCode = 1;
}
