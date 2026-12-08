import { describe, expect, it } from 'vitest';
import type { Issue, PolicyModel, ProjectResponse as Project } from '@civic/core';
import { policyCheckFactsOf, stepBadgeText } from './policyCheckFacts';

const AT = '2026-12-06T09:00:00.000Z';
const EMPTY_MODEL: PolicyModel = { family: 'household_cash_aid', clauses: [], readings: [], rules: [], questions: [] };

function baseProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p1',
    name: 'SKAS 2026',
    createdAt: AT,
    isExample: false,
    suite: [],
    issues: [],
    retests: [],
    aiLog: [],
    approvals: [],
    versions: [],
    runs: [],
    ...overrides,
  };
}

function issue(status: Issue['status']): Issue {
  return {
    id: 'CZ-001',
    key: '10:CZ-001',
    kind: 'no_route',
    severity: 'critical',
    type: 'confirmed',
    title: 'Missing route',
    clauseId: '10',
    witnessIds: [],
    firstSeenVersion: 1,
    status,
    history: [{ version: 1, status }],
  };
}

function completedRun() {
  return {
    id: 'r1',
    version: 1,
    status: 'done' as const,
    rounds: 1,
    stopReason: '',
    startedAt: AT,
    journeys: [{ citizenId: 'H1', version: 1, outcome: 'route_open' as const, steps: [] }],
    coverage: { total: 0, covered: 0, noData: 0, uncovered: [] },
  };
}

describe('policyCheckFactsOf', () => {
  it.each([
    { states: ['SBH', 'SWK', 'LBN'], scope: 'East Malaysia' },
    { states: ['JHR', 'KDH', 'SGR'], scope: 'Peninsular Malaysia' },
    { states: ['JHR', 'KDH', 'SBH'], scope: 'National · Whole Malaysia' },
    { states: ['SBH', 'SWK'], scope: 'Sabah, Sarawak' },
  ] as const)('summarises the saved population as $scope', ({ states, scope }) => {
    const project = baseProject({ population: { mode: 'public', states: [...states] } });
    expect(policyCheckFactsOf(project).dashboard?.scope).toBe(scope);
  });

  it('returns notRead and neutral tone when no policy version exists', () => {
    const facts = policyCheckFactsOf(baseProject({ pdfName: 'skas.pdf' }));
    expect(facts).toMatchObject({
      step: 'prepare',
      status: 'Policy not read yet',
      pdfName: 'skas.pdf',
      openIssues: 0,
      hasReport: false,
      tone: 'neutral',
    });
  });

  it('returns toConfirm when a version exists without confirmedAt', () => {
    const facts = policyCheckFactsOf(baseProject({
      versions: [{ number: 1, model: EMPTY_MODEL, editedClauseIds: [] }],
    }));
    expect(facts.status).toBe('Reading to confirm');
    expect(facts.tone).toBe('neutral');
  });

  it('returns choosePopulation when confirmed but no population is set', () => {
    const facts = policyCheckFactsOf(baseProject({
      versions: [{ number: 1, model: EMPTY_MODEL, editedClauseIds: [], confirmedAt: AT }],
    }));
    expect(facts.status).toBe('Choose who to test');
    expect(facts.tone).toBe('neutral');
  });

  it('returns readyToTest when population is set but no run has completed', () => {
    const facts = policyCheckFactsOf(baseProject({
      versions: [{ number: 1, model: EMPTY_MODEL, editedClauseIds: [], confirmedAt: AT }],
      population: { mode: 'public', states: ['SWK'] },
    }));
    expect(facts.status).toBe('Ready to test');
    expect(facts.tone).toBe('neutral');
  });

  it('returns openIssues and attention tone when a completed run has open issues', () => {
    const facts = policyCheckFactsOf(baseProject({
      versions: [{ number: 1, model: EMPTY_MODEL, editedClauseIds: [], confirmedAt: AT }],
      population: { mode: 'public', states: ['SWK'] },
      runs: [completedRun()],
      issues: [issue('new'), issue('open'), issue('fixed')],
    }));
    expect(facts.openIssues).toBe(2);
    expect(facts.status).toBe('v1 · 2 open issues');
    expect(facts.tone).toBe('attention');
  });

  it('returns noIssues and settled tone when completed run has zero issues', () => {
    const facts = policyCheckFactsOf(baseProject({
      versions: [{ number: 1, model: EMPTY_MODEL, editedClauseIds: [], confirmedAt: AT }],
      population: { mode: 'public', states: ['SWK'] },
      runs: [completedRun()],
    }));
    expect(facts.status).toBe('v1 · No issues found');
    expect(facts.tone).toBe('settled');
  });

  it('returns allSettled and settled tone when all issues are fixed', () => {
    const facts = policyCheckFactsOf(baseProject({
      versions: [{ number: 1, model: EMPTY_MODEL, editedClauseIds: [], confirmedAt: AT }],
      population: { mode: 'public', states: ['SWK'] },
      runs: [completedRun()],
      issues: [issue('fixed')],
    }));
    expect(facts.status).toBe('v1 · All issues fixed');
    expect(facts.tone).toBe('settled');
  });

  it('returns reportWritten and settled tone when a report summary exists', () => {
    const facts = policyCheckFactsOf(baseProject({
      versions: [{ number: 2, model: EMPTY_MODEL, editedClauseIds: [], confirmedAt: AT }],
      population: { mode: 'public', states: ['SWK'] },
      runs: [completedRun()],
      report: { markdown: '# Report', at: AT, summary: 'All clear.' },
    }));
    expect(facts.hasReport).toBe(true);
    expect(facts.status).toBe('v2 · Report written');
    expect(facts.tone).toBe('settled');
  });
});

describe('stepBadgeText', () => {
  it('formats step index and name', () => {
    expect(stepBadgeText('prepare')).toBe('Step 1 · Prepare');
    expect(stepBadgeText('issues')).toBe('Step 4 · Issues');
    expect(stepBadgeText('report')).toBe('Step 7 · Report');
  });
});
