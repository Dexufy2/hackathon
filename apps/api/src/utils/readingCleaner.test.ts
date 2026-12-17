import { describe, expect, it } from 'vitest';
import type { Clause, PolicyRule, ReadingChunk } from '@civic/core';
import { cleanChunk } from './readingCleaner.js';

const TEXT = 'Recipients must acknowledge eligibility in the app. Recipients who cannot use the app may alternatively acknowledge at any service counter. Recipients must submit documents at the counter.';
const CLAUSE: Clause = { id: '4', text: TEXT, page: 3 } as Clause;
const WHOLE = 'Recipients must acknowledge eligibility in the app. Recipients who cannot use the app may alternatively acknowledge at any service counter.';
const COUNTER = 'Recipients who cannot use the app may alternatively acknowledge at any service counter.';

type Step = Extract<PolicyRule, { kind: 'step' }>;
const step = (change: Partial<Step>): Step => ({
  id: 'R4', clauseId: '4', quote: WHOLE, source: 'document', kind: 'step', stepName: 'acknowledge eligibility', order: 1,
  channels: ['app', 'counter'], proxyAllowed: false, ...change,
});
const clean = (rules: PolicyRule[]): PolicyRule[] => {
  const chunk: ReadingChunk = { readings: [{ clauseId: '4', status: 'rule', plainSummary: 'Acknowledge.', quotes: [WHOLE], ruleIds: [] }], rules, questions: [] };
  return cleanChunk([CLAUSE], chunk).rules;
};
const ids = (rules: PolicyRule[]): string[] => rules.map((rule) => rule.id);

describe('a step the AI wrote twice', () => {
  it.each(['acknowledge eligibility at counter', 'acknowledge in person', 'Acknowledge at the counter'])('drops "%s" beside the step that already allows the counter', (stepName) => {
    expect(ids(clean([step({}), step({ id: 'R4b', quote: COUNTER, stepName, channels: ['counter'] })]))).toEqual(['R4']);
  });

  it('drops it whichever comes first, and moves its deadline to the step that stays', () => {
    const late: PolicyRule = { id: 'R4c', clauseId: '4', quote: COUNTER, source: 'document', kind: 'deadline', stepName: 'acknowledge at counter', lateOutcome: 'excluded' };
    const rules = clean([step({ id: 'R4b', quote: COUNTER, stepName: 'acknowledge at counter', channels: ['counter'] }), step({}), late]);
    expect(ids(rules)).toEqual(['R4', 'R4c']);
    expect(rules[1]).toMatchObject({ stepName: 'acknowledge eligibility' });
  });

  it('keeps a different act at the counter, so a real barrier is never hidden', () => {
    const other = step({ id: 'R4b', quote: 'Recipients must submit documents at the counter.', stepName: 'submit documents at counter', channels: ['counter'] });
    expect(ids(clean([step({}), other]))).toEqual(['R4', 'R4b']);
  });

  it('keeps a later step, and one with a channel the other lacks', () => {
    const counter = step({ id: 'R4b', quote: COUNTER, stepName: 'acknowledge at counter', channels: ['counter'] });
    expect(ids(clean([step({}), { ...counter, order: 2 }]))).toEqual(['R4', 'R4b']);
    expect(ids(clean([step({ channels: ['app'] }), counter]))).toEqual(['R4', 'R4b']);
  });
});
