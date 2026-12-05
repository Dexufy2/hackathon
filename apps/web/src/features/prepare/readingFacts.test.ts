import { describe, expect, it } from 'vitest';
import type { PolicyModel, Project } from '@civic/core';
import { clausesOnPage, confirmUsesAi, countRead, isReadingConfirmed, markOf, openQuestions, pagesOf, readingVersion } from './readingFacts';

const MODEL: PolicyModel = {
  family: 'household_cash_aid',
  clauses: [
    { id: '1', text: '1. Purpose.', page: 1 },
    { id: '2', text: '2. Income below RM4,670.', page: 1 },
    { id: '3', text: '3. Acknowledge in the app.', page: 2 },
    { id: '4', text: '4. Skipped by the reader.', page: 2 },
  ],
  readings: [
    { clauseId: '1', status: 'no_rule', plainSummary: 'Says what the aid is for.', quotes: [], ruleIds: [] },
    { clauseId: '2', status: 'rule', plainSummary: 'Income under RM4,670.', quotes: ['below RM4,670'], ruleIds: ['R2'] },
    { clauseId: '3', status: 'unclear', plainSummary: 'Unclear who may acknowledge.', quotes: ['Acknowledge in the app'], ruleIds: [] },
    { clauseId: '4', status: 'unclear', plainSummary: "Couldn't read this clause. Check it yourself.", quotes: [], ruleIds: [] },
  ],
  rules: [{ id: 'R2', clauseId: '2', quote: 'below RM4,670', source: 'document', kind: 'eligibility', category: 'Household', conditions: [{ field: 'householdIncome', op: '<', value: 4670 }] }],
  questions: [
    { id: 'Q3', clauseId: '3', text: 'Who may acknowledge?', answer: { kind: 'not_sure' } },
    { id: 'Q4', clauseId: '4', text: 'What does clause 4 say?' },
  ],
};

describe('readingFacts', () => {
  it('counts a clause the reader never managed to read as unread', () => {
    expect(countRead(MODEL)).toBe(3);
  });

  it('marks a clause ? while its question is open, ○ for no rule, and ✓ otherwise, even once answered', () => {
    expect(['1', '2', '3', '4'].map((id) => markOf(MODEL, id))).toEqual(['no_rule', 'rule', 'rule', 'ask']);
  });

  it('lists only the questions without an answer, as Confirm checks them', () => {
    expect(openQuestions(MODEL).map((question) => question.id)).toEqual(['Q4']);
  });

  it('lists the pages that hold clauses, and the clauses on each', () => {
    expect(pagesOf(MODEL)).toEqual([1, 2]);
    expect(clausesOnPage(MODEL, 2).map((clause) => clause.id)).toEqual(['3', '4']);
  });

  it('shows the reading of the uploaded PDF, which is version 1, even after later versions', () => {
    const v1 = { number: 1, model: MODEL, editedClauseIds: [] };
    const v2 = { number: 2, model: MODEL, editedClauseIds: ['2'] };
    expect(readingVersion([v1, v2])).toBe(v1);
    expect(readingVersion([])).toBeNull();
  });

  it('tells when Confirm will call the AI: an answer is Clarify or Not sure', () => {
    expect(confirmUsesAi(MODEL)).toBe(true);
    const confirmOnly = { ...MODEL, questions: [{ id: 'Q3', clauseId: '3', text: 'Who?', answer: { kind: 'confirm' as const } }] };
    expect(confirmUsesAi(confirmOnly)).toBe(false);
  });

  it('tells whether a fetched project shows its reading confirmed', () => {
    const project = (confirmedAt?: string): Project => ({
      id: 'p1', name: 'SKAS', createdAt: '2026-12-06T00:00:00.000Z', isExample: false, suite: [], runs: [], issues: [], retests: [],
      aiLog: [], approvals: [], versions: [{ number: 1, model: MODEL, editedClauseIds: [], ...(confirmedAt ? { confirmedAt } : {}) }],
    });
    expect(isReadingConfirmed(project())).toBe(false);
    expect(isReadingConfirmed(project('2026-12-06T01:00:00.000Z'))).toBe(true);
  });
});
