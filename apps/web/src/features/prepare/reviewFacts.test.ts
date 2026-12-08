import { describe, expect, it } from 'vitest';
import type { PolicyModel, Question } from '@civic/core';
import { answerToSave, unsavedOf } from './pendingAnswers';
import { ruleFacts } from './ruleFacts';
import { defaultTab, markPassages, nextOpenQuestion, passageQuotes, reviewCounts } from './reviewFacts';

const QUESTIONS: Question[] = [
  { id: 'Q1', clauseId: '1', text: 'One?', answer: { kind: 'not_sure' } },
  { id: 'Q2', clauseId: '2', text: 'Two?' },
  { id: 'Q3', clauseId: '3', text: 'Three?', proposedReading: 'Yes.' },
];

const MODEL: PolicyModel = {
  family: 'household_cash_aid',
  clauses: [
    { id: '1', text: 'Income below RM4,670 counts. Income below RM4,670 again.', page: 1 },
    { id: '2', text: 'Skipped.', page: 1 },
    { id: '3', text: 'Act in the app.', page: 2 },
  ],
  readings: [
    { clauseId: '1', status: 'rule', plainSummary: 'Income under RM4,670.', quotes: ['below RM4,670'], ruleIds: ['R1'] },
    { clauseId: '2', status: 'unclear', plainSummary: "Couldn't read this clause.", quotes: [], ruleIds: [] },
    { clauseId: '3', status: 'rule', plainSummary: 'Act in the app.', quotes: [], ruleIds: ['R3'] },
  ],
  rules: [
    { id: 'R1', clauseId: '1', quote: 'Income below', source: 'document', kind: 'eligibility', category: 'Household', conditions: [{ field: 'householdIncome', op: '<', value: 4670 }] },
    { id: 'R3', clauseId: '3', quote: 'in the app', source: 'officer', kind: 'step', stepName: 'Acknowledge', order: 1, channels: ['app', 'counter'], proxyAllowed: 'unknown' },
  ],
  questions: QUESTIONS,
};

describe('reviewFacts', () => {
  it('counts clauses, unread clauses, rules, open, resolved and uncertain answers straight off the model', () => {
    expect(reviewCounts(MODEL)).toEqual({ clauses: 3, unread: 1, rules: 2, questions: 3, open: 2, resolved: 1, uncertain: 1 });
  });

  it('opens on Needs attention only while a question is open on an unconfirmed reading', () => {
    expect(defaultTab(MODEL, false)).toBe('attention');
    expect(defaultTab(MODEL, true)).toBe('clauses');
    expect(defaultTab({ ...MODEL, questions: [QUESTIONS[0]!] }, false)).toBe('clauses');
    expect(defaultTab(null, false)).toBe('clauses');
  });

  it('picks the next open question after the given one, wrapping round and skipping answered ones', () => {
    expect(nextOpenQuestion(QUESTIONS)?.id).toBe('Q2');
    expect(nextOpenQuestion(QUESTIONS, 'Q2')?.id).toBe('Q3');
    expect(nextOpenQuestion(QUESTIONS, 'Q3')?.id).toBe('Q2');
    expect(nextOpenQuestion([QUESTIONS[0]!, QUESTIONS[2]!], 'Q3')).toBeUndefined();
  });

  it('marks every place the reading and rule quotes appear word for word, merging overlaps', () => {
    const quotes = passageQuotes(MODEL, '1');
    expect(quotes).toEqual(['below RM4,670', 'Income below']);
    const segments = markPassages(MODEL.clauses[0]!.text, quotes);
    expect(segments.filter((s) => s.marked).map((s) => s.text)).toEqual(['Income below RM4,670', 'Income below RM4,670']);
    expect(segments.map((s) => s.text).join('')).toBe(MODEL.clauses[0]!.text);
    expect(markPassages('No match here.', ['missing'])).toEqual([{ text: 'No match here.', marked: false }]);
  });
});

describe('ruleFacts', () => {
  it('lists only the fields each rule really carries', () => {
    expect(ruleFacts(MODEL.rules[0]!)).toEqual([
      { label: 'Category', value: 'Household' },
      { label: 'Household income', value: 'Under RM4,670', numeric: true },
    ]);
    expect(ruleFacts(MODEL.rules[1]!)).toEqual([
      { label: 'Step', value: '1 · Acknowledge' },
      { label: 'Channels', value: 'App, Counter' },
      { label: 'Someone may act for them', value: 'Unknown' },
    ]);
    expect(ruleFacts({ id: 'R7', clauseId: '7', quote: 'q', source: 'document', kind: 'list_required', appealAvailable: false })).toEqual([
      { label: 'Recipient list', value: 'Required' },
      { label: 'Appeal allowed', value: 'No' },
    ]);
    expect(ruleFacts({ id: 'R8', clauseId: '8', quote: 'q', source: 'document', kind: 'deadline', stepName: 'Acknowledge', lateOutcome: 'excluded' })).toEqual([
      { label: 'Step', value: 'Acknowledge' },
      { label: 'If late', value: 'Not covered' },
    ]);
  });
});

describe('pendingAnswers', () => {
  const open = QUESTIONS[1]!;
  it('reports an unsaved choice or own words, and nothing once it matches the saved answer', () => {
    expect(unsavedOf(open, undefined)).toBe('');
    expect(unsavedOf(open, { kind: 'clarify', text: '   ' })).toBe('');
    expect(unsavedOf(open, { kind: 'clarify', text: ' Under 18. ' })).toBe('Under 18.');
    expect(unsavedOf(open, { kind: 'not_sure', text: '' })).toBe('not_sure');
    expect(unsavedOf(QUESTIONS[0]!, { kind: 'not_sure', text: '' })).toBe('');
  });

  it('builds the answer in the API shape; Not sure stays not_sure and carries no words', () => {
    expect(answerToSave(open, { kind: 'not_sure', text: 'typed before switching' })).toEqual({ kind: 'not_sure' });
    expect(answerToSave(open, { kind: 'clarify', text: '' })).toBeUndefined();
    expect(answerToSave(open, { kind: 'clarify', text: ' Under 18. ' })).toEqual({ kind: 'clarify', text: 'Under 18.' });
    expect(answerToSave(open, undefined)).toBeUndefined();
    expect(answerToSave(QUESTIONS[0]!, undefined)).toEqual({ kind: 'not_sure' });
  });
});
