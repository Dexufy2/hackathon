import { describe, expect, it } from 'vitest';
import { skasWorldData } from '../data/skasWorldFixture';
import { formatRinggit, pickerComparison, pickerStake } from './citizenFacts';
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
    expect(pickerStake(haziq, english, 'en')).toBe('The test could not confirm app access for clause 9.');
    expect(pickerComparison(haziq, malay, 'ms')).toBe('Belum jelas → Boleh menuntut RM1,100');
    expect(pickerStake(haziq, malay, 'ms')).toContain('akses kepada aplikasi bagi fasal 9');
  });
});
