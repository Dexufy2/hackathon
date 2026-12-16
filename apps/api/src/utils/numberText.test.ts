import { describe, expect, it } from 'vitest';
import { withThousandsCommas } from './numberText.js';

describe('withThousandsCommas', () => {
  it('adds commas to whole numbers of five or more digits', () => {
    expect(withThousandsCommas('up to 453880 households across 7615299 households and 10000 profiles'))
      .toBe('up to 453,880 households across 7,615,299 households and 10,000 profiles');
  });

  it('keeps the sign of a change', () => {
    expect(withThousandsCommas('reduced the upper bound by -99772 households')).toBe('reduced the upper bound by -99,772 households');
  });

  it('leaves years, clause numbers, issue ids, short counts, decimals and percentages alone', () => {
    const text = 'DOSM 2024 data, Clause 10, CZ-001, 1140 citizens, 92.8% and 0.30 each, ratio 1.23456';
    expect(withThousandsCommas(text)).toBe(text);
  });

  it('leaves numbers that already have commas alone', () => {
    expect(withThousandsCommas('7,615,299 households')).toBe('7,615,299 households');
  });
});
