import { describe, it, expect } from 'vitest';
import type { NationalData, PercentileBin, StateData } from '../types/dataPack.js';
import { estimateHouseholds, estimateShareBelow } from './impactEstimate.js';

/** Builds a small state with an optional household count. */
function state(count?: number): StateData {
  return {
    code: 'SWK', name: 'Sarawak', region: 'east', incomeYear: 2024, incomePercentiles: [], sources: [],
    ...(count === undefined ? {} : { households: { year: 2024, count } }),
  };
}

describe('estimateShareBelow', () => {
  it('gives the Appendix A Sarawak and Malaysia bounds', () => {
    const sarawak = Array.from({ length: 100 }, (_, i) =>
      i < 39 ? { p: i + 1, min: i * 100, max: i * 100 + 99 }
      : i === 39 ? { p: 40, min: 3900, max: 4668 }
      : { p: i + 1, min: 4670 + (i - 40) * 100, max: 4670 + (i - 40) * 100 + 99 });
    expect(estimateShareBelow(sarawak, 4670, '<')).toEqual({ lowerPct: 40, upperPct: 40 });
    const national = Array.from({ length: 100 }, (_, i) =>
      i < 28 ? { p: i + 1, min: i * 160, max: i * 160 + 159 }
      : i === 28 ? { p: 29, min: 4633, max: 4738 }
      : { p: i + 1, min: 4739 + (i - 29) * 160, max: 4739 + (i - 29) * 160 + 159 });
    expect(estimateShareBelow(national, 4670, '<')).toEqual({ lowerPct: 28, upperPct: 29 });
  });

  it('counts a bin ending on the limit fully under <= but only as a straddle under <', () => {
    const bins: PercentileBin[] = [{ p: 1, min: 0, max: 100 }, { p: 2, min: 101, max: 200 }, { p: 3, min: 201, max: 300 }];
    expect(estimateShareBelow(bins, 200, '<')).toEqual({ lowerPct: 1, upperPct: 2 });
    expect(estimateShareBelow(bins, 200, '<=')).toEqual({ lowerPct: 2, upperPct: 2 });
  });

  it('excludes a bin starting on the limit under < but lets it straddle under <=', () => {
    const bins: PercentileBin[] = [{ p: 1, min: 0, max: 100 }, { p: 2, min: 101, max: 200 }];
    expect(estimateShareBelow(bins, 101, '<')).toEqual({ lowerPct: 1, upperPct: 1 });
    expect(estimateShareBelow(bins, 101, '<=')).toEqual({ lowerPct: 1, upperPct: 2 });
  });

  it('never counts the open-ended top bin fully: it straddles or is excluded', () => {
    const bins: PercentileBin[] = [{ p: 99, min: 20000, max: 29999 }, { p: 100, min: 30000, max: null }];
    expect(estimateShareBelow(bins, 1_000_000, '<=')).toEqual({ lowerPct: 1, upperPct: 2 });
    expect(estimateShareBelow(bins, 30000, '<')).toEqual({ lowerPct: 1, upperPct: 1 });
  });
});

describe('estimateHouseholds', () => {
  it('turns a share into rounded household counts', () => {
    expect(estimateHouseholds(state(1_234_567), { lowerPct: 28, upperPct: 29 })).toEqual({ lower: 345679, upper: 358024 });
  });

  it('gives null when the state has no household figure', () => {
    expect(estimateHouseholds(state(), { lowerPct: 40, upperPct: 40 })).toBeNull();
  });

  it('accepts the national figures too', () => {
    const malaysia: NationalData = {
      code: 'MY', name: 'Malaysia', incomeYear: 2024, incomePercentiles: [], sources: [],
      households: { year: 2024, count: 1000 },
    };
    expect(estimateHouseholds(malaysia, { lowerPct: 28, upperPct: 29 })).toEqual({ lower: 280, upper: 290 });
  });
});
