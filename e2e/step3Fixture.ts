import { readFileSync } from 'node:fs';
import {
  buildFactorCatalogue, casesToCitizens, generateStratifiedCitizens, groupIssues, measureCoverage, runJourney,
  runStatisticalMicrosimulation,
  type AiCall, type Citizen, type DataPack, type FactorKey, type Journey, type Project, type Run, type StateCode,
} from '@civic/core';

// A Step 3 project for the e2e flows, built the way the API's run loop builds one but with no AI call: 100 OpenDOSM
// stratified citizens across Sabah, Sarawak and Labuan in round 1, 12 code-built "edge cases" in each of rounds 2
// and 3, every journey decided by runJourney on the SKAS fixture's confirmed version, the 10,000-household estimate
// from runStatisticalMicrosimulation, issues from groupIssues and coverage from measureCoverage. The AI log entries
// are stand-ins so Run details has a log to show; they record no real spend.

export const STEP3_ID = 'p-e2e-step3';
export const STEP3_JOB = 'job-e2e-step3';
const STATES: StateCode[] = ['SBH', 'SWK', 'LBN'];
const FIXTURE = new URL('../apps/api/fixtures/skas-2026/project.json', import.meta.url);
const PACK = new URL('../apps/api/data/datapack-my.json', import.meta.url);

/** Builds the finished Step 3 project; `running` leaves its run running after round 1, as a live job would. */
export function step3Project(running = false): Project {
  const template = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Project;
  const pack = JSON.parse(readFileSync(PACK, 'utf8')) as DataPack;
  const version = template.versions[0]!;
  const model = version.model;
  const round1 = generateStratifiedCitizens({ dataPack: pack, states: STATES, seed: STEP3_ID, version: 1, count: 100, round: 1 });
  const factors = buildFactorCatalogue(model, STATES);
  const edge = (round: number): Citizen[] => {
    const cases = Array.from({ length: 12 }, (_, i) => Object.fromEntries(factors.map((factor) => [factor.key, factor.levels[(i + round) % factor.levels.length]!])) as Record<FactorKey, string>);
    return casesToCitizens(cases, model, { round, version: 1, idPrefix: `CZ-R${round}`, states: STATES })
      .map((citizen) => ({ ...citizen, origin: 'architect' as const }));
  };
  const suite = running ? round1 : [...round1, ...edge(2), ...edge(3)];
  const journeys: Journey[] = suite.map((citizen, index) => {
    const journey = runJourney(model, 1, citizen);
    if (citizen.origin !== 'stratified' || index % 9 !== 0) return journey;
    return { ...journey, simulation: { practicalBarriers: ['Travel to the nearest counter takes most of a day.'], clauseIds: ['9'], flag: 'none' } };
  });
  const startedAt = '2026-12-08T02:00:00.000Z';
  const calls: AiCall[] = Array.from({ length: running ? 4 : 13 }, (_, i) => ({
    id: `call-${i + 1}`,
    purpose: i < 10 ? 'citizen simulation' : 'test architect',
    modelId: i < 10 ? 'global.amazon.nova-2-lite-v1:0' : 'global.anthropic.claude-sonnet-4-6',
    inputTokens: 1000, outputTokens: 500, latencyMs: 900, costUsd: i < 10 ? 0.0016 : 0.011, output: null,
    at: new Date(Date.parse(startedAt) + (i + 1) * 4000).toISOString(),
  }));
  const impact = runStatisticalMicrosimulation({ model, dataPack: pack, states: STATES, seed: `${STEP3_ID}:microsim`, version: 1 }) ?? undefined;
  const run: Run = {
    id: 'run-1', version: 1, status: running ? 'running' : 'done', rounds: running ? 1 : 3, journeys,
    coverage: measureCoverage(factors, model, suite), stopReason: running ? '' : '3 rounds done', startedAt,
    costUsd: calls.reduce((sum, call) => sum + call.costUsd, 0), ...(impact ? { populationImpact: impact } : {}),
  };
  return {
    ...template,
    id: STEP3_ID,
    name: 'SKAS Step 3 check',
    isExample: false,
    createdAt: '2026-12-08T01:00:00.000Z',
    versions: [version],
    population: { mode: 'public', states: STATES },
    suite,
    runs: [run],
    issues: groupIssues({ journeys, model, version: 1, previous: [] }),
    retests: [],
    aiLog: calls,
    approvals: [],
  };
}
