import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildFactorCatalogue, compareVersions, groupIssues, measureCoverage, runJourney, verifyQuote,
  type Citizen, type Issue, type Journey, type PolicyModel, type PolicyVersion, type Project, type RetestResult, type Transition,
} from '@civic/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// config reads CIVIC_DATA_DIR when first imported, so the app, store and services are imported after the env is stubbed.
let app: typeof import('../../app.js')['app'];
let template: Project;
let dataDir: string;
const bedrockSpy = vi.fn();
const WEB_ORIGIN = 'http://localhost:5173';
// The brief's words for clause 10, typed here rather than imported, so the fixture is checked against the brief itself.
const V2_SENTENCE = 'Recipients must acknowledge at an authorised counter of the Welfare Department of Sarawak or a Talikhidmat Centre.';
const V3_PHRASE = 'through the S Pay Global app or at an authorised counter';

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-example-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  app = (await import('../../app.js')).app;
  (await import('../../services/bedrockService.js')).setSendForTests(bedrockSpy);
  const loaded = await (await import('../../services/exampleStore.js')).loadExampleTemplate();
  if (!loaded.ok) throw new Error(loaded.error);
  template = loaded.data;
});
afterAll(async () => {
  (await import('../../services/bedrockService.js')).setSendForTests();
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

/** Presses "Open the example" as the web app does; csrf refuses a bodyless POST from any other origin. */
async function openExample(): Promise<Response> {
  return app.request('/api/projects/example', { method: 'POST', headers: { origin: WEB_ORIGIN } });
}

/** Walks the fixture's own suite through one of its versions with runJourney. */
function replay(version: PolicyVersion): Journey[] {
  return template.suite.map((citizen) => runJourney(version.model, version.number, citizen));
}

/** Gives the fixture's version with this number, failing the test when it is missing. */
function versionAt(number: number): PolicyVersion {
  const version = template.versions.find((candidate) => candidate.number === number);
  if (!version) throw new Error(`The example has no version ${number}.`);
  return version;
}

/** Gives clause 10's wording in a model. */
function clause10(model: PolicyModel): string {
  return model.clauses.find((clause) => clause.id === '10')?.text ?? '';
}

/** Finds the one citizen of the suite with this name. */
function citizenNamed(name: string): Citizen {
  const found = template.suite.filter((citizen) => citizen.name === name);
  expect(found).toHaveLength(1);
  return found[0] as Citizen;
}

/** Gives one citizen's transition in a saved retest. */
function transitionOf(retest: RetestResult | undefined, citizenId: string): Transition | undefined {
  return retest?.transitions.find((transition) => transition.citizenId === citizenId);
}

/** Replays V1 to V2 and V2 to V3 as a live retest does, regrouping issues after each; gives the retests and final issues. */
function replayRetests(firstIssues: Issue[]): { retests: RetestResult[]; issues: Issue[] } {
  let issues = firstIssues;
  const retests = [2, 3].map((number) => {
    const from = versionAt(number - 1);
    const to = versionAt(number);
    const after = replay(to);
    issues = groupIssues({ journeys: after, model: to.model, version: to.number, previous: issues });
    return compareVersions({ before: replay(from), after, intents: to.intent ?? [] });
  });
  return { retests, issues };
}

describe('POST /api/projects/example', () => {
  it('opens the example without any Bedrock call', async () => {
    const res = await openExample();
    expect(res.status).toBe(201);
    expect(bedrockSpy).not.toHaveBeenCalled();
    const p = (await res.json()) as Project;
    expect(p.versions).toHaveLength(3);
    expect(p.retests[0]?.counts.side_effect).toBeGreaterThan(0);   // V1 to V2, the counter-only quick fix
    expect(p.retests[1]?.counts.side_effect).toBe(0);              // V2 to V3, app or counter
  });

  it('makes a new saved example project with a fresh id on every press', async () => {
    const first = (await (await openExample()).json()) as Project;
    const second = (await (await openExample()).json()) as Project;
    expect(first.id).not.toBe(second.id);
    for (const p of [first, second]) {
      expect(p).toMatchObject({ name: 'SKAS 2026 example', isExample: true, aiLog: [] });
      expect(p.id).not.toBe(template.id);
      expect(p.createdAt).not.toBe(template.createdAt);
      expect(await (await app.request(`/api/projects/${p.id}`)).json()).toEqual(p);
      expect({ ...p, id: template.id, name: template.name, createdAt: template.createdAt }).toEqual({ ...template, isExample: true });
    }
    expect(bedrockSpy).not.toHaveBeenCalled();
  });
});

describe('the SKAS 2026 example fixture', () => {
  it('replays to its saved run, retests and issues, so no number in it is hand-typed', () => {
    const v1 = versionAt(1);
    const run = template.runs[0];
    const states = template.population?.mode === 'public' ? template.population.states : [];
    expect(template.runs).toHaveLength(1);
    expect(run).toMatchObject({ version: 1, status: 'done', costUsd: 0, stopReason: 'All situations tested' });
    expect(run?.journeys).toEqual(replay(v1));
    expect(run?.coverage).toEqual(measureCoverage(buildFactorCatalogue(v1.model, states), v1.model, template.suite));
    expect(run?.coverage.uncovered).toEqual([]);
    const firstIssues = groupIssues({ journeys: replay(v1), model: v1.model, version: 1, previous: [] });
    const { retests, issues } = replayRetests(firstIssues);
    expect(template.retests).toEqual(retests);
    expect(template.issues).toEqual(issues);
  });

  it('is the officer\'s own work: Sarawak and Selangor, three confirmed versions, typed edits and no AI calls', () => {
    expect(template.population).toEqual({ mode: 'public', states: ['SWK', 'SGR'] });
    expect(template.versions.map((version) => version.number)).toEqual([1, 2, 3]);
    expect(template.versions.every((version) => version.confirmedAt !== undefined)).toBe(true);
    expect(template.versions.map((version) => version.aiSuggested)).toEqual([undefined, undefined, undefined]);
    expect(versionAt(2)).toMatchObject({ intent: ['add_route'], editedClauseIds: ['10'] });
    expect(versionAt(3)).toMatchObject({ intent: ['add_route'], editedClauseIds: ['10'] });
    expect(template.aiLog).toEqual([]);
    expect(template.fixSuggestions).toBeUndefined();
    const confirmed = template.versions.map((version) => ({ at: version.confirmedAt, what: `Confirmed the reading of version ${version.number}` }));
    expect(template.approvals).toEqual(confirmed);
  });

  it('words clause 10 as the brief does, and every quote is found in its clause', () => {
    expect(clause10(versionAt(1).model)).toContain('the S Pay Global app');
    expect(clause10(versionAt(2).model)).toContain(V2_SENTENCE);
    expect(clause10(versionAt(2).model)).not.toContain('app');
    expect(clause10(versionAt(3).model)).toContain(V3_PHRASE);
    for (const { model } of template.versions) {
      const textOf = (clauseId: string): string => model.clauses.find((clause) => clause.id === clauseId)?.text ?? '';
      const quotes = [...model.readings.flatMap((r) => r.quotes.map((quote) => ({ quote, clauseId: r.clauseId }))), ...model.rules];
      expect(quotes.filter(({ quote, clauseId }) => !verifyQuote(quote, textOf(clauseId)))).toEqual([]);
    }
  });

  it('fixes Bob, who has no app but lives near a counter, in V2 and keeps him fixed in V3', () => {
    const bob = citizenNamed('Bob');
    expect(bob.facts).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'appAccess', value: 'not_usable' }), expect.objectContaining({ key: 'counterReachable', value: true }),
    ]));
    expect(transitionOf(template.retests[0], bob.id)).toMatchObject({ before: 'blocked', after: 'route_open', kind: 'fixed' });
    expect(transitionOf(template.retests[1], bob.id)).toMatchObject({ before: 'route_open', after: 'route_open', kind: 'still_works' });
  });

  it('shows Siti, who uses the app far from a counter, as the side effect of V2, and lets her claim again in V3', () => {
    const siti = citizenNamed('Siti');
    expect(siti.facts).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'appAccess', value: 'usable' }), expect.objectContaining({ key: 'counterReachable', value: false }),
    ]));
    expect(transitionOf(template.retests[0], siti.id)).toMatchObject({ before: 'route_open', after: 'blocked', kind: 'side_effect' });
    expect(transitionOf(template.retests[1], siti.id)).toMatchObject({ before: 'blocked', after: 'route_open' });
  });
});
