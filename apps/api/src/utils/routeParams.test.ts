import { describe, expect, it } from 'vitest';
import { parseNonNegativeInt, parsePositiveInt } from './routeParams.js';

describe('parseNonNegativeInt', () => {
  it.each([['0', 0], ['1', 1], ['42', 42]])('reads %s as %d', (raw, value) => {
    expect(parseNonNegativeInt(raw)).toBe(value);
  });

  it.each(['', '-1', '1.5', '1e3', ' 2', '2abc', 'NaN', '9007199254740993'])('refuses %j', (raw) => {
    expect(parseNonNegativeInt(raw)).toBeUndefined();
  });
});

describe('parsePositiveInt', () => {
  it('reads 1 and up, and refuses 0', () => {
    expect(parsePositiveInt('1')).toBe(1);
    expect(parsePositiveInt('12')).toBe(12);
    expect(parsePositiveInt('0')).toBeUndefined();
    expect(parsePositiveInt('abc')).toBeUndefined();
  });
});
