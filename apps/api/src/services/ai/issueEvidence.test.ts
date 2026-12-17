import { fixtureCitizens, fixtureModel, runJourney, type Citizen, type Issue, type Journey, type Run } from '@civic/core';
import { describe, expect, it } from 'vitest';
import { buildIssueEvidence, MAX_EVIDENCE_CHARS } from './issueEvidence.js';

const model = fixtureModel(['app']);

function issue(id: string, key: string, extra: Partial<Issue> = {}): Issue {
  return {
    id, key, kind: 'no_route', severity: 'critical', type: 'confirmed', title: `Issue ${id}`, clauseId: '10',
    witnessIds: [], firstSeenVersion: 1, status: 'open', history: [], ...extra,
  };
}

/** A journey the simulation blocked at clause 10 with the given barrier lines. */
function barrierJourney(citizenId: string, lines: string[], version = 1): Journey {
  return {
    citizenId, version, outcome: 'blocked', steps: [],
    blockedBy: { ruleId: 'sim:procedural:10', clauseId: '10', requirement: 'procedural_barrier' },
    simulation: { practicalBarriers: lines, clauseIds: ['10'], flag: 'procedural_barrier' },
  };
}

function run(journeys: Journey[], version = 1): Run {
  return {
    id: 'r1', version, status: 'done', rounds: 1, journeys, stopReason: '', startedAt: '', costUsd: 0,
    coverage: {} as Run['coverage'],
  };
}

const suite: Citizen[] = fixtureCitizens();
const SIM = issue('CZ-001', '10:procedural_barrier');

describe('buildIssueEvidence', () => {
  it('gives no evidence at all without a run', () => {
    const evidence = buildIssueEvidence({ issues: [SIM, issue('CZ-002', '10:step:channel', { witnessIds: ['H2'] })], model, baseVersion: 1, runs: [], suite });
    expect(evidence.size).toBe(0);
  });

  it('counts each distinct barrier line by the people it was written for, most common first, at most 10', () => {
    const journeys = [
      barrierJourney('H1', ['Missed the deadline', 'Needs a helper online']),
      barrierJourney('H2', ['Missed  the\ndeadline']),
      barrierJourney('H5', ['One', 'Two', 'Three', 'Four']),
      barrierJourney('H6', ['Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']),
    ];
    const lines = buildIssueEvidence({ issues: [SIM], model, baseVersion: 1, runs: [run(journeys)], suite }).get('CZ-001') ?? [];
    expect(lines[0]).toBe('Barriers the test simulation wrote for the 4 people it stopped here:');
    expect(lines[1]).toBe('2 people: "Missed the deadline"');
    expect(lines.filter((line) => line.includes(': "'))).toHaveLength(10);
    expect(lines.at(-1)).toBe('2 more lines not shown.');
  });

  it('labels barrier lines from a run of an older version', () => {
    const lines = buildIssueEvidence({ issues: [SIM], model, baseVersion: 2, runs: [run([barrierJourney('H1', ['Missed the deadline'])])], suite }).get('CZ-001');
    expect(lines?.[0]).toBe('Barriers the test simulation wrote for the 1 person it stopped here, seen when testing version 1; the current text may already fix it:');
  });

  it('takes the lines from an older run when a newer discovery round has no journeys of the issue', () => {
    const discovery = run([{ ...barrierJourney('H2', []), blockedBy: undefined, simulation: undefined, outcome: 'route_open' }], 1);
    const lines = buildIssueEvidence({ issues: [SIM], model, baseVersion: 1, runs: [discovery, run([barrierJourney('H1', ['Missed the deadline'])])], suite }).get('CZ-001');
    expect(lines).toEqual(['Barriers the test simulation wrote for the 1 person it stopped here:', '1 person: "Missed the deadline"']);
  });

  it('sends no text for a person who is no longer in the suite', () => {
    const journeys = [barrierJourney('GONE-1', ['Gone Person has no phone']), barrierJourney('H1', ['Missed the deadline'])];
    const text = (buildIssueEvidence({ issues: [SIM], model, baseVersion: 1, runs: [run(journeys)], suite }).get('CZ-001') ?? []).join('\n');
    expect(text).not.toContain('Gone Person');
    expect(text).toContain('1 person: "Missed the deadline"');
  });

  it('sends what the simulation found unclear, labelled as unclear, for an unclear-in-practice issue', () => {
    const unclearIssue = issue('CZ-004', '10:unclear:sim:unclear:10', { kind: 'unclear_rule' });
    const journey: Journey = {
      citizenId: 'H1', version: 1, outcome: 'unknown', steps: [],
      unknownCause: { kind: 'policy_unclear', clauseId: '10', ruleId: 'sim:unclear:10' },
      simulation: { practicalBarriers: ['Has no phone'], unclearClauseNote: 'The clause does not say who counts as a helper', clauseIds: ['10'], flag: 'unclear_clause' },
    };
    const lines = buildIssueEvidence({ issues: [unclearIssue], model, baseVersion: 1, runs: [run([journey])], suite }).get('CZ-004') ?? [];
    expect(lines[0]).toBe('What the test simulation found unclear for the 1 person it could not decide here:');
    expect(lines[1]).toBe('1 person: "The clause does not say who counts as a helper"');
  });

  it('never sends a name, id or story, and drops a line that names its citizen', () => {
    const journeys = [barrierJourney('H3', ['Kong cannot reach the office', 'Lives far from any office']), barrierJourney('H4', ['H4 has no phone'])];
    const text = (buildIssueEvidence({ issues: [SIM], model, baseVersion: 1, runs: [run(journeys)], suite }).get('CZ-001') ?? []).join('\n');
    expect(text).toContain('1 person: "Lives far from any office"');
    for (const citizen of suite) {
      expect(text).not.toContain(citizen.name);
      expect(text).not.toContain(citizen.story);
      expect(text).not.toMatch(new RegExp(`\\b${citizen.id}\\b`));
    }
    expect(text).not.toMatch(/Kong/);
  });

  it('only counts people from an uploaded list, never their lines or levels', () => {
    const privateSuite = suite.map((citizen) => (citizen.id === 'H2' ? { ...citizen, origin: 'private_row' as const } : citizen));
    const journeys = [barrierJourney('H1', ['Missed the deadline']), barrierJourney('H2', ['Secret row barrier'])];
    const rules = issue('CZ-002', '10:step:channel', { witnessIds: ['H2', 'H3'] });
    const evidence = buildIssueEvidence({ issues: [SIM, rules], model, baseVersion: 1, runs: [run(journeys)], suite: privateSuite });
    const text = [...evidence.values()].flat().join('\n');
    expect(text).not.toContain('Secret row barrier');
    expect(evidence.get('CZ-001')).toContain('1 person from the uploaded list (counted only; their details are not sent).');
    expect(evidence.get('CZ-002')).toContain('1 person from the uploaded list (counted only; their details are not sent).');
    expect(evidence.get('CZ-002')?.filter((line) => line.startsWith('1 person: '))).toHaveLength(1);
  });

  it('groups a rule-found issue by its current test citizens\' levels, with counts', () => {
    const journeys = suite.map((citizen) => runJourney(model, 1, citizen));
    const rules = issue('CZ-002', '10:step:channel', { witnessIds: ['H2', 'H3', 'H6'] });
    const lines = buildIssueEvidence({ issues: [rules], model, baseVersion: 1, runs: [run(journeys)], suite }).get('CZ-002') ?? [];
    expect(lines[0]).toBe('Test citizens still affected, by test levels:');
    expect(lines.slice(1).reduce((sum, line) => sum + Number(/^(\d+) (?:person|people)/.exec(line)?.[1] ?? 0), 0)).toBe(3);
    expect(lines.join('\n')).toMatch(/appAccess: not_usable/);
  });

  it('gives a judgement issue its AI note, cut to 400 characters', () => {
    const judged = issue('CZ-003', '10:judgement:x', { type: 'judgement', kind: 'unclear_rule', aiNote: `Can't tell. ${'a'.repeat(600)}` });
    const lines = buildIssueEvidence({ issues: [judged], model, baseVersion: 1, runs: [run([])], suite }).get('CZ-003') ?? [];
    expect(lines).toHaveLength(1);
    expect(lines[0]?.length).toBeLessThanOrEqual(400 + 30);
    expect(lines[0]).toMatch(/^The AI judge's note: "Can't tell\. a+…"$/);
  });

  it('keeps the total evidence under the cap by leaving whole issues out', () => {
    const many = Array.from({ length: 200 }, (_, n) => issue(`CZ-${n}`, `${n}:judgement`, { type: 'judgement', aiNote: 'x'.repeat(400) }));
    const evidence = buildIssueEvidence({ issues: many, model, baseVersion: 1, runs: [run([])], suite });
    const size = [...evidence.values()].flat().reduce((sum, line) => sum + line.length + 1, 0);
    expect(size).toBeLessThanOrEqual(MAX_EVIDENCE_CHARS);
    expect(evidence.size).toBeGreaterThan(0);
    expect(evidence.size).toBeLessThan(200);
  });
});
