import { describe, expect, it } from 'vitest';
import type { PolicyRule } from '../types/policy.js';
import { deadlineStep, isNounStep, routeStep, stepWords } from './journeyDetails.js';
import { readableIssueTitle, readableJourneyStep } from './readableWording.js';

const step = (stepName: string): Extract<PolicyRule, { kind: 'step' }> => ({
  id: 'R4', clauseId: '4', quote: 'q', source: 'document', kind: 'step', stepName, order: 1, channels: ['agent'], proxyAllowed: false,
});

describe('step names', () => {
  it('tells a noun step from a verb step by its first word', () => {
    expect(['verification', 'payment', 'registration of claims', 'renewal'].map(isNounStep)).toEqual([true, true, true, true]);
    expect(['acknowledge', 'distribute assistance', 'redeem', 'register'].map(isNounStep)).toEqual([false, false, false, false]);
  });
  it('keeps verb steps as they were and completes noun steps', () => {
    expect(stepWords('acknowledge')).toEqual({ doIt: 'acknowledge', label: 'How to acknowledge', deadline: 'Deadline to acknowledge' });
    expect(stepWords('verification')).toEqual({ doIt: 'complete verification', label: 'Verification', deadline: 'Deadline for verification' });
  });
  it('writes noun steps as sentences', () => {
    const blocked = routeStep(step('verification'), { result: 'fail' });
    expect(blocked).toMatchObject({ label: 'Verification', detail: "Can't get a helper to act for them and clause 4 allows no other way to complete verification" });
    const open = routeStep(step('verification'), { result: 'pass', via: 'agent' });
    expect(open.detail).toBe('Can complete verification through a helper, as clause 4 allows');
    const late = deadlineStep({ id: 'R5', clauseId: '5', quote: 'q', source: 'document', kind: 'deadline', stepName: 'verification', lateOutcome: 'excluded' }, { result: 'fail' });
    expect(late).toMatchObject({ label: 'Deadline for verification', detail: 'Acts after the deadline to complete verification, and clause 5 does not cover late claims' });
  });
});

describe('readableIssueTitle', () => {
  it('drops "complete" before a verb step in the old no-way titles', () => {
    expect(readableIssueTitle('No way to complete distribute assistance without an agent')).toBe('No way to distribute assistance without an agent');
    expect(readableIssueTitle('No way to complete verification without an agent')).toBe('No way to complete verification without an agent');
  });
  it('turns a case of code labels into one sentence', () => {
    expect(readableIssueTitle("Clause 4 can't decide this case: can't reach a counter, has someone who can help, acts after the deadline"))
      .toBe("Clause 4 can't decide for someone who can't reach a counter, has someone who can help and acts after the deadline");
    expect(readableIssueTitle("Clause 10 can't decide this case: app access unknown")).toBe("Clause 10 can't decide for someone who may not be able to use the app");
    expect(readableIssueTitle("Clause 2 can't decide this case: not on the recipient list, new label"))
      .toBe("Clause 2 can't decide for someone who isn't on the recipient list and new label");
  });
  it('leaves every other title alone', () => {
    for (const title of ['“Activate” can only be done through the app or a counter', "Clause 4 can't decide this case", 'Clause 2 leaves this rule unclear']) {
      expect(readableIssueTitle(title)).toBe(title);
    }
  });
});

describe('readableJourneyStep', () => {
  it('rewrites a saved noun step and its detail', () => {
    expect(readableJourneyStep({ label: 'How to verification', detail: 'Can verification in the app, as clause 3 allows' }))
      .toEqual({ label: 'Verification', detail: 'Can complete verification in the app, as clause 3 allows' });
    expect(readableJourneyStep({ label: 'Deadline to verification', detail: 'Acts in time to verification before the deadline in clause 3' }))
      .toEqual({ label: 'Deadline for verification', detail: 'Acts in time to complete verification before the deadline in clause 3' });
    expect(readableJourneyStep({ label: 'How to verification', detail: "They have a helper, but clause 3 doesn't say if a helper may verification for them" }).detail)
      .toBe("They have a helper, but clause 3 doesn't say if a helper may complete verification for them");
  });
  it('keeps verb steps and current wording as they are', () => {
    const verb = { label: 'How to acknowledge', detail: 'Can acknowledge in the app, as clause 10 allows', result: 'pass' as const };
    expect(readableJourneyStep(verb)).toBe(verb);
    const current = { label: 'Verification', detail: 'Can complete verification in the app, as clause 3 allows' };
    expect(readableJourneyStep(current)).toBe(current);
  });
});
