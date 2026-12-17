import { describe, expect, it } from 'vitest';
import { skasWorldData } from '../data/skasWorldFixture';
import { sideEffectWorldData } from '../data/sideEffectWorldFixture';
import { formatRinggit, pickerComparison, pickerStake } from './citizenFacts';
import { impactCounts } from './impact';
import { pickerGroups, shownOutcome, sureAidRm } from './journey';
import { makeTranslate } from './storyAdapter';
import * as story from '../story';

// Ringgit amounts as the HUD prints them: "RM" then the grouped number, with no space anywhere.

describe('formatRinggit', () => {
  it.each([
    [0, 'en', 'RM0'],
    [300, 'en', 'RM300'],
    [1100, 'en', 'RM1,100'],
    [1100, 'ms', 'RM1,100'],
    [25464, 'en', 'RM25,464'],
  ] as const)('formats %d in %s as %s', (amount, lang, expected) => {
    expect(formatRinggit(amount, lang)).toBe(expected);
  });

  it('never puts whitespace around the group separator', () => {
    expect(formatRinggit(1234567, 'ms')).not.toMatch(/\s/);
  });
});

describe('the SKAS picker', () => {
  it('grounds the stakes and outcome arc in the simulated activation check', () => {
    const haziq = skasWorldData.citizens.find((citizen) => citizen.displayName === 'Haziq bin Salleh')!;
    const english = makeTranslate(story, 'en');
    const malay = makeTranslate(story, 'ms');
    expect(pickerComparison(haziq, english, 'en')).toBe('Unclear → Can claim RM1,100');
    expect(pickerStake(haziq, english, 'en')).toBe("We don't know whether they can use the app, so clause 9 can't be checked.");
    expect(pickerComparison(haziq, malay, 'ms')).toBe('Belum jelas → Boleh menuntut RM1,100');
    expect(pickerStake(haziq, malay, 'ms')).toBe('Tidak diketahui sama ada mereka boleh menggunakan aplikasi, jadi fasal 9 tidak dapat disemak.');
  });

  it('never shows a claim that rests on an appeal as a sure claim with an amount', () => {
    const haziq = skasWorldData.citizens.find((citizen) => citizen.displayName === 'Haziq bin Salleh')!;
    const steps = haziq.journey.amended.steps.map((step) => (step.kind === 'list'
      ? { ...step, clauseRef: '3', text: 'Not on the recipient list, but clause 3 allows an appeal' } : step));
    const onAppeal = { ...haziq, journey: { ...haziq.journey, amended: { ...haziq.journey.amended, steps } } };
    expect(shownOutcome(onAppeal, 'amended')).toBe('appeal');
    expect(sureAidRm(onAppeal, 'amended')).toBeNull();
    expect(pickerComparison(onAppeal, makeTranslate(story, 'en'), 'en')).toBe('Unclear → Allowed via appeal');
    expect(pickerComparison(onAppeal, makeTranslate(story, 'ms'), 'ms')).toBe('Belum jelas → Dibenarkan melalui rayuan');
    expect(sureAidRm(haziq, 'amended')).toBe(1100);
    expect(sureAidRm(haziq, 'original')).toBeNull();
  });
});

describe('pickerGroups', () => {
  it('splits SKAS into Gains, Loses and No change, with counts, keeping everyone', () => {
    const groups = pickerGroups(skasWorldData);
    expect(groups.map(({ id, count }) => [id, count])).toEqual([['gains', 2], ['loses', 0], ['no_change', 21]]);
    expect(groups.map((group) => group.titleKey)).toEqual(['select.gains', 'select.loses', 'select.noChange']);
    expect(groups.flatMap((group) => group.citizens)).toHaveLength(skasWorldData.citizens.length);
    expect(groups[0]!.citizens.every((citizen) => citizen.change === 'newly_helped')).toBe(true);
  });

  it('puts the citizens an amendment newly blocks under Loses', () => {
    const groups = pickerGroups(sideEffectWorldData);
    const loses = groups.find((group) => group.id === 'loses')!;
    expect(loses.citizens.map((citizen) => citizen.id)).toContain('H7');
    expect(loses.count).toBe(loses.citizens.length);
    expect(groups.find((group) => group.id === 'gains')!.citizens.map((citizen) => citizen.id)).toContain('H2');
  });

  it('puts everyone under No change when there is no amendment', () => {
    const groups = pickerGroups({ ...skasWorldData, hasAmendment: false });
    expect(groups.map(({ count }) => count)).toEqual([0, 0, skasWorldData.citizens.length]);
  });
});

describe('impactCounts and appeals', () => {
  it('counts a newly helped claim that rests on an appeal apart, and leaves its amount out of the sure aid', () => {
    const haziq = skasWorldData.citizens.find((citizen) => citizen.displayName === 'Haziq bin Salleh')!;
    const steps = haziq.journey.amended.steps.map((step) => (step.kind === 'list'
      ? { ...step, clauseRef: '3', text: 'Not on the recipient list, but clause 3 allows an appeal' } : step));
    const onAppeal = { ...haziq, journey: { ...haziq.journey, amended: { ...haziq.journey.amended, steps } } };
    const world = { ...skasWorldData, citizens: skasWorldData.citizens.map((citizen) => (citizen.id === haziq.id ? onAppeal : citizen)) };
    expect(impactCounts(skasWorldData)).toMatchObject({ newlyHelpedAidRm: 2200, onAppealAmended: 0 });
    expect(impactCounts(world)).toMatchObject({ newlyHelpedAidRm: 1100, onAppealAmended: 1 });
  });
});
