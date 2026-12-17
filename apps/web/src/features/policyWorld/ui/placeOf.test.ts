import { describe, expect, it } from 'vitest';
import { skasWorldData } from '../data/skasWorldFixture';
import { placeholderStrings } from './hudText';
import { placeOf } from './journey';

describe('placeOf', () => {
  it('names every SKAS stop after the building that does its check, never "Stop N"', () => {
    const azlan = skasWorldData.citizens[0]!;
    const names = (version: 'original' | 'amended') => azlan.journey[version].steps.map((_, index) => {
      const place = placeOf(skasWorldData, azlan, version, index);
      return placeholderStrings.en[place.key];
    });
    expect(names('original')).toEqual([
      'Assessment office', 'Registration office', 'Registration office', 'Payment counter', 'Service centre', 'Aid office', 'Aid office',
    ]);
    expect(names('amended')).toEqual([
      'Assessment office', 'Registration office', 'Registration office', 'Payment counter', 'Aid office', 'Aid office',
    ]);
    expect(names('amended')).not.toContain('Stop {n}');
    // Past the last step there is no building, so the HUD falls back to the numbered stop
    expect(placeOf(skasWorldData, azlan, 'amended', 6)).toEqual({ key: 'place.other', n: 7 });
  });
});
