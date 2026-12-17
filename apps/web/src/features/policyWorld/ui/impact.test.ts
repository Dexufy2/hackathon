import { describe, expect, it } from 'vitest';
import { skasWorldData } from '../data/skasWorldFixture';
import { impactCounts } from './impact';

describe('the policy impact counter', () => {
  it('uses the full test population and sums known modelled aid for newly helped citizens', () => {
    expect(impactCounts(skasWorldData)).toMatchObject({
      testedOriginal: 23,
      testedAmended: 23,
      helpedOriginal: 2,
      helpedAmended: 4,
      newlyBlocked: 0,
      newlyHelpedAidRm: 2200,
    });
  });

  it('omits the aid total when an amount is unknown', () => {
    const citizens = skasWorldData.citizens.map((citizen) => citizen.change === 'newly_helped'
      ? { ...citizen, journey: { ...citizen.journey, amended: { ...citizen.journey.amended, benefitRm: null } } }
      : citizen);
    expect(impactCounts({ ...skasWorldData, citizens }).newlyHelpedAidRm).toBeNull();
  });
});
