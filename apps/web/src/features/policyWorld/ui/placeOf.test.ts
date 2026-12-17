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
      'Assessment office', 'Registration office', 'Payment counter', 'Service centre', 'Aid office',
    ]);
    expect(names('amended')).toEqual([
      'Assessment office', 'Registration office', 'Payment counter', 'Aid office',
    ]);
    // No two stops in a row share a building: repeats at one counter are merged into one stop
    for (const version of ['original', 'amended'] as const) {
      const list = names(version);
      expect(list.some((name, index) => index > 0 && name === list[index - 1])).toBe(false);
    }
    expect(names('amended')).not.toContain('Stop {n}');
    // Past the last step there is no building, so the HUD falls back to the numbered stop
    expect(placeOf(skasWorldData, azlan, 'amended', 4)).toEqual({ key: 'place.other', n: 5 });
  });
});
