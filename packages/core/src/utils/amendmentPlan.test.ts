import { describe, expect, it } from 'vitest';
import type { Issue } from '../types/issue.js';
import type { PolicyModel } from '../types/policy.js';
import { checkAmendmentPlan, cleanIntents, groupIssuesByClause, namesNotInPolicy } from './amendmentPlan.js';

// A SKAS-like model: clauses 3 and 7 both rest on the recipient list, clauses 9 and 10 share no step, clause 4 sets income.
const model: PolicyModel = {
  family: 'household_cash_aid',
  clauses: [
    { id: '3', page: 1, text: 'Recipients are determined from STR recipient data.' },
    { id: '4', page: 1, text: 'Household income below RM4,670.' },
    { id: '7', page: 1, text: 'No new applications or appeals are opened.' },
    { id: '9', page: 2, text: 'Activate in the app.' },
    { id: '10', page: 2, text: 'Acknowledge in the app.' },
  ],
  readings: [],
  rules: [
    { id: 'R3', clauseId: '3', quote: 'STR', source: 'document', kind: 'list_required', appealAvailable: false },
    { id: 'R4', clauseId: '4', quote: 'RM4,670', source: 'document', kind: 'eligibility', category: 'c1', conditions: [{ field: 'householdIncome', op: '<', value: 4670 }] },
    { id: 'R7', clauseId: '7', quote: 'No appeals', source: 'document', kind: 'list_required', appealAvailable: false },
    { id: 'R9', clauseId: '9', quote: 'app', source: 'document', kind: 'step', stepName: 'activate', order: 1, channels: ['app'], proxyAllowed: false },
    { id: 'R10', clauseId: '10', quote: 'app', source: 'document', kind: 'step', stepName: 'Acknowledge', order: 2, channels: ['app'], proxyAllowed: false },
    { id: 'R10b', clauseId: '10', quote: 'by December', source: 'document', kind: 'deadline', stepName: 'acknowledge', lateOutcome: 'excluded' },
  ],
  questions: [],
};

function issue(id: string, clauseId: string): Issue {
  return {
    id, key: `${clauseId}:x`, kind: 'no_route', severity: 'critical', type: 'confirmed', title: id, clauseId,
    witnessIds: [], firstSeenVersion: 1, status: 'open', history: [],
  };
}

describe('groupIssuesByClause', () => {
  it('puts several issues on one clause in one group, in policy order, with the clauses sharing their requirement', () => {
    const groups = groupIssuesByClause([issue('CZ-004', '10'), issue('CZ-001', '3'), issue('CZ-003', '10'), issue('CZ-002', '9')], model);
    expect(groups).toEqual([
      { clauseId: '3', issueIds: ['CZ-001'], relatedClauseIds: ['7'] },
      { clauseId: '9', issueIds: ['CZ-002'], relatedClauseIds: [] },
      { clauseId: '10', issueIds: ['CZ-004', 'CZ-003'], relatedClauseIds: [] },
    ]);
  });

  it('gives 4 issues on 3 clauses exactly 3 groups', () => {
    const groups = groupIssuesByClause([issue('A', '3'), issue('B', '9'), issue('C', '10'), issue('D', '10')], model);
    expect(groups).toHaveLength(3);
  });
});

describe('checkAmendmentPlan', () => {
  const requested = ['CZ-001', 'CZ-002', 'CZ-003'];

  it('keeps valid amendments in policy order with the original wording, and lists unaddressed issues', () => {
    const checked = checkAmendmentPlan(model, requested, [
      { clauseId: '9', newText: ' Activate in the app or at a counter. ', addressesIssueIds: ['CZ-002'], rationale: ' Adds a counter. ' },
      { clauseId: '3', newText: 'Recipients come from STR data; others may appeal.', addressesIssueIds: ['CZ-001', 'CZ-999'], rationale: 'Adds an appeal.' },
    ]);
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.data.amendments).toEqual([
      { clauseId: '3', originalText: model.clauses[0]?.text, newText: 'Recipients come from STR data; others may appeal.', addressesIssueIds: ['CZ-001'], rationale: 'Adds an appeal.' },
      { clauseId: '9', originalText: 'Activate in the app.', newText: 'Activate in the app or at a counter.', addressesIssueIds: ['CZ-002'], rationale: 'Adds a counter.' },
    ]);
    expect(checked.data.unaddressedIssueIds).toEqual(['CZ-003']);
  });

  it('never rewrites one clause twice: a second amendment of a clause only adds its issues', () => {
    const checked = checkAmendmentPlan(model, requested, [
      { clauseId: '10', newText: 'First wording.', addressesIssueIds: ['CZ-002'], rationale: 'r1' },
      { clauseId: '10', newText: 'Second wording.', addressesIssueIds: ['CZ-003'], rationale: 'r2' },
    ]);
    expect(checked.ok && checked.data.amendments).toEqual([
      { clauseId: '10', originalText: 'Acknowledge in the app.', newText: 'First wording.', addressesIssueIds: ['CZ-002', 'CZ-003'], rationale: 'r1' },
    ]);
  });

  it('drops unknown clauses, unchanged or empty wording, and amendments that address no requested issue', () => {
    const checked = checkAmendmentPlan(model, requested, [
      { clauseId: '99', newText: 'Invented clause.', addressesIssueIds: ['CZ-001'], rationale: 'r' },
      { clauseId: '4', newText: 'Household income below RM4,670.', addressesIssueIds: ['CZ-001'], rationale: 'r' },
      { clauseId: '7', newText: '   ', addressesIssueIds: ['CZ-001'], rationale: 'r' },
      { clauseId: '9', newText: 'New wording.', addressesIssueIds: ['CZ-777'], rationale: 'r' },
    ]);
    expect(checked).toMatchObject({ ok: false, kind: 'invalid_output' });
  });
});

describe('cleanIntents', () => {
  it('keeps known intents once each, and defaults to adding a route', () => {
    expect(cleanIntents(['clarify_wording', 'add_route', 'clarify_wording', 'made_up'])).toEqual(['add_route', 'clarify_wording']);
    expect(cleanIntents([])).toEqual(['add_route']);
  });
});

describe('namesNotInPolicy', () => {
  it('lists the acronyms new wording names that the policy never names', () => {
    expect(namesNotInPolicy('Activate in the app or at a JKM counter, using STR data and RM4,670.', model)).toEqual(['JKM']);
    expect(namesNotInPolicy('Activate in the app or at an authorised counter.', model)).toEqual([]);
  });
});
