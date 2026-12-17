import { describe, expect, it } from 'vitest';
import { skasWorldData } from '../data/skasWorldFixture';
import type { JourneyStep, StepKind, WorldCitizen } from '../types';
import { journeyDifferences, otherVersionStep, pairedSteps, sameStepResult, stepKind, stepQuestion } from './journey';

// Pairing the same check across the original and amended versions, by kind of check and order, not by label.

const at = (label: string, kind: StepKind, clauseRef: string, result: JourneyStep['result'] = 'pass', text = label): JourneyStep =>
  ({ label, kind, clauseRef, result, text });

function citizen(original: JourneyStep[], amended: JourneyStep[]): WorldCitizen {
  const outcome = (steps: JourneyStep[]) => (steps.some((step) => step.result === 'blocked') ? 'blocked' : 'eligible');
  return {
    id: 'X', displayName: 'X', age: 30, district: 'Sarawak', traits: {}, change: 'changed_other',
    outcome: { original: outcome(original), amended: outcome(amended) }, reason: { original: null, amended: null },
    journey: { original: { steps: original, outcome: outcome(original), benefitRm: null }, amended: { steps: amended, outcome: outcome(amended), benefitRm: null } },
  };
}

describe('pairedSteps', () => {
  it('pairs a reworded coverage check, a renamed step on the same clause, and keeps a new step in its place', () => {
    const person = citizen(
      [at('Who is covered: All recipients — citizen resident in Sarawak', 'required', '2'), at('Recipient list', 'list', '3'),
        at('How to install the app', 'step', '9'), at('Deadline to acknowledge', 'deadline', '10')],
      [at('Who is covered: Everyone: citizen residing in Sarawak', 'required', '2'), at('Recipient list', 'list', '3'),
        at('How to register at a counter', 'step', '9'), at('How to acknowledge', 'step', '10'), at('Deadline to acknowledge', 'deadline', '10')],
    );
    expect(pairedSteps(person).map((row) => [row.original?.label ?? null, row.amended?.label ?? null])).toEqual([
      ['Who is covered: All recipients — citizen resident in Sarawak', 'Who is covered: Everyone: citizen residing in Sarawak'],
      ['Recipient list', 'Recipient list'],
      ['How to install the app', 'How to register at a counter'],
      [null, 'How to acknowledge'],
      ['Deadline to acknowledge', 'Deadline to acknowledge'],
    ]);
    expect(otherVersionStep(person, 'original', 0)?.label).toBe('Who is covered: Everyone: citizen residing in Sarawak');
    expect(otherVersionStep(person, 'amended', 3)).toBeNull();
  });

  it('pairs a required rule with a category when the amendment turned one into the other', () => {
    const person = citizen([at('Who is covered: Sarawakians', 'required', '2')], [at('Who is covered: Household', 'category', '3')]);
    expect(pairedSteps(person)).toHaveLength(1);
  });

  it('reads the kind from the engine\'s labels for a world built before steps kept it', () => {
    const bare = (label: string, result: JourneyStep['result'] = 'pass'): JourneyStep => ({ label, clauseRef: '1', result, text: '' });
    expect([bare('Who is covered: X'), bare('Recipient list'), bare('Deadline for payment'), bare('How to apply'), bare('Assumed to qualify', 'info')].map(stepKind))
      .toEqual(['category', 'list', 'deadline', 'step', 'assumed']);
  });

  it('gives every SKAS citizen a partner for stop 1 under both versions', () => {
    for (const person of skasWorldData.citizens) {
      expect(otherVersionStep(person, 'original', 0), person.id).not.toBeNull();
      expect(otherVersionStep(person, 'amended', 0), person.id).not.toBeNull();
      // A check one version reaches alone never has an unpaired twin of the same kind on the other side.
      const rows = journeyDifferences(person);
      const lonely = (side: 'original' | 'amended') => new Set(rows.filter((row) => row[side] && !row[side === 'original' ? 'amended' : 'original']).map((row) => stepKind(row[side]!)));
      const both = [...lonely('original')].filter((kind) => lonely('amended').has(kind));
      expect(both, person.id).toEqual([]);
    }
  });
});

describe('visible questions and comparisons', () => {
  it('keeps the S Pay Global activation and the later acknowledgement questions distinct', () => {
    const person = citizen(
      [at('How to activate S Pay Global account', 'step', '9', 'unclear')],
      [at('How to activate', 'step', '9'), at('How to acknowledge', 'step', '10'), at('Deadline to acknowledge', 'deadline', '10')],
    );
    for (const lang of ['en', 'ms'] as const) {
      const title = stepQuestion(person, 'original', 0, lang);
      expect(title).toContain('S Pay Global');
      expect(stepQuestion(person, 'amended', 0, lang)).toBe(title);
      expect(new Set(person.journey.amended.steps.map((_, index) => stepQuestion(person, 'amended', index, lang))).size).toBe(3);
    }
    expect(sameStepResult(person.journey.original.steps[0], person.journey.amended.steps[0])).toBe(false);
  });

  it('only collapses results with the same evidence and clause', () => {
    const app = at('How to activate S Pay Global account', 'step', '9', 'pass', 'Can activate S Pay Global account in the app, as clause 9 allows');
    const sameApp = { ...app, label: 'How to activate', text: 'Can activate in the app, as clause 9 allows' };
    expect(sameStepResult(app, sameApp)).toBe(true);
    expect(sameStepResult(app, { ...sameApp, text: 'Can activate at a counter, as clause 9 allows' })).toBe(false);
    expect(sameStepResult(app, { ...sameApp, clauseRef: '10' })).toBe(false);
    expect(sameStepResult(app, null)).toBe(false);
  });
});
