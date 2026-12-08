import { describe, expect, it } from 'vitest';
import { fixtureCitizens, fixtureModel, type Issue, type PolicyVersion, type ProjectResponse as Project } from '@civic/core';
import { issueToRefine, versionInputOf } from './refineFacts';

const MODEL = fixtureModel(['app']);

/** An open issue with this id on this clause. */
function issue(id: string, clauseId: string, status: Issue['status'] = 'open'): Issue {
  return {
    id, key: `${clauseId}:step:acknowledge:channel`, kind: 'no_route', severity: 'critical', type: 'confirmed', title: id, clauseId,
    witnessIds: [], firstSeenVersion: 1, status, history: [],
  };
}

const V1: PolicyVersion = { number: 1, model: MODEL, confirmedAt: '2026-12-06T01:00:00.000Z', editedClauseIds: [] };
/** Version 2 changed clause 10 and still waits for its questions. */
const V2: PolicyVersion = { number: 2, model: MODEL, editedClauseIds: ['10'], intent: ['add_route'] };

/** A project with these issues, on version 1 or with version 2 waiting. */
function projectWith(issues: Issue[], waiting = false): Project {
  return {
    id: 'p1', name: 'Example', createdAt: '', isExample: true, versions: waiting ? [V1, V2] : [V1], suite: fixtureCitizens(),
    runs: [], issues, retests: [], aiLog: [], approvals: [],
  };
}

describe('issueToRefine', () => {
  const fixedOn10 = issue('CZ-001', '10', 'fixed');
  const openOn4 = issue('CZ-002', '4');
  const firstOn10 = issue('CZ-003', '10');
  const secondOn10 = issue('CZ-004', '10');
  const all = [fixedOn10, openOn4, firstOn10, secondOn10];

  it('opens the issue in the address, else the first one still open', () => {
    expect(issueToRefine(projectWith(all), 'CZ-004')?.id).toBe('CZ-004');
    expect(issueToRefine(projectWith(all), null)?.id).toBe('CZ-002');
  });

  it('keeps the issue in the address when it is on the clause of the version waiting for its retest', () => {
    expect(issueToRefine(projectWith(all, true), 'CZ-004')?.id).toBe('CZ-004');
  });

  it('otherwise opens the first open issue on the waiting clause, not a fixed one', () => {
    expect(issueToRefine(projectWith(all, true), 'CZ-002')?.id).toBe('CZ-003');
    expect(issueToRefine(projectWith(all, true), null)?.id).toBe('CZ-003');
  });

  it('opens any issue on the waiting clause when all of them are fixed', () => {
    expect(issueToRefine(projectWith([fixedOn10, openOn4], true), null)?.id).toBe('CZ-001');
  });

  it('keeps the issue a version is being read for, whatever the address asks', () => {
    expect(issueToRefine(projectWith(all), 'CZ-002', 'CZ-004')?.id).toBe('CZ-004');
    expect(issueToRefine(projectWith(all), null, 'CZ-004')?.id).toBe('CZ-004');
  });
});

describe('versionInputOf', () => {
  it('sends the primary clause and any changed extra clauses in one version', () => {
    const input = versionInputOf('10', {
      text: '  New wording for clause 10.  ',
      intents: ['add_route'],
      note: 'Updated both.',
      primaryChanged: true,
      extraEdits: [
        { clauseId: '9', original: 'Old 9.', text: 'New 9.' },
        { clauseId: '4', original: 'Unchanged 4.', text: '  Unchanged 4.  ' },
      ],
    });
    expect(input).toEqual({
      edits: [
        { clauseId: '10', newText: 'New wording for clause 10.' },
        { clauseId: '9', newText: 'New 9.' },
      ],
      intents: ['add_route'],
      note: 'Updated both.',
    });
  });

  it('sends only the changed extra clause when the primary clause is unchanged, without primary suggestionIssueId', () => {
    const input = versionInputOf('10', {
      text: 'Original 10.',
      intents: ['add_route'],
      note: '',
      primaryChanged: false,
      usedSuggestion: {
        issueId: 'CZ-001', clauseId: '10', newText: 'Suggested 10.', expectedEffect: 'e', tradeoff: 't', suggestedIntents: ['add_route'], at: 'x',
      },
      extraEdits: [{ clauseId: '9', original: 'Old 9.', text: 'New 9.' }],
    });
    expect(input).toEqual({
      edits: [{ clauseId: '9', newText: 'New 9.' }],
      intents: ['add_route'],
    });
  });
});
