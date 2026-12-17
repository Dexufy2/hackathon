import { describe, expect, it } from 'vitest';
import { formatRinggit } from './citizenFacts';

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
