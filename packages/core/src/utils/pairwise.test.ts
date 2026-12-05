import { describe, it, expect } from 'vitest';
import type { FactorKey } from '../types/coverage.js';
import { generatePairwise } from './pairwise.js';

interface FactorSpec { key: FactorKey; levels: readonly string[] }

/** Checks that every pair of levels across two different factors appears in some row. */
function expectEveryPair(factors: readonly FactorSpec[], rows: Record<FactorKey, string>[]): void {
  for (const [i, a] of factors.entries()) for (const b of factors.slice(i + 1)) for (const la of a.levels) for (const lb of b.levels)
    expect(rows.some(r => r[a.key] === la && r[b.key] === lb), `${a.key}=${la} with ${b.key}=${lb}`).toBe(true);
}

const FIVE: FactorSpec[] = [
  { key: 'incomeBand', levels: ['below', 'at', 'above'] },
  { key: 'ageBand', levels: ['below', 'at', 'above'] },
  { key: 'appAccess', levels: ['usable', 'not_usable', 'unknown'] },
  { key: 'counterReachable', levels: ['true', 'false'] },
  { key: 'state', levels: ['SWK', 'SBH'] },
];

describe('generatePairwise', () => {
  it('covers every pair and is deterministic', () => {
    const f = [{ key: 'incomeBand', levels: ['below', 'at', 'above'] }, { key: 'appAccess', levels: ['usable', 'not_usable'] }, { key: 'counterReachable', levels: ['true', 'false'] }] as const;
    const rows = generatePairwise([...f]);
    expect(rows.length).toBeLessThanOrEqual(9);
    for (const [i, a] of f.entries()) for (const b of f.slice(i + 1)) for (const la of a.levels) for (const lb of b.levels)
      expect(rows.some(r => r[a.key] === la && r[b.key] === lb)).toBe(true);
    expect(generatePairwise([...f])).toEqual(rows);
  });

  it('follows the greedy rule exactly: first uncovered pair, then most new pairs, ties by list order', () => {
    const rows = generatePairwise([
      { key: 'incomeBand', levels: ['below', 'at', 'above'] },
      { key: 'appAccess', levels: ['usable', 'not_usable'] },
      { key: 'counterReachable', levels: ['true', 'false'] },
    ]);
    expect(rows).toEqual([
      { incomeBand: 'below', appAccess: 'usable', counterReachable: 'true' },
      { incomeBand: 'below', appAccess: 'not_usable', counterReachable: 'false' },
      { incomeBand: 'at', appAccess: 'usable', counterReachable: 'false' },
      { incomeBand: 'at', appAccess: 'not_usable', counterReachable: 'true' },
      { incomeBand: 'above', appAccess: 'usable', counterReachable: 'true' },
      { incomeBand: 'above', appAccess: 'not_usable', counterReachable: 'false' },
    ]);
  });

  it('covers every pair of a larger five-factor case, deterministically', () => {
    const rows = generatePairwise(FIVE);
    expectEveryPair(FIVE, rows);
    expect(rows.length).toBeGreaterThanOrEqual(9);   // 3 x 3 is the floor
    expect(rows.length).toBeLessThanOrEqual(15);     // far below the 108 rows of every combination
    expect(generatePairwise(FIVE)).toEqual(rows);
  });

  it('fills every factor in every row with one of its own levels', () => {
    for (const row of generatePairwise(FIVE)) {
      expect(Object.keys(row)).toEqual(FIVE.map(f => f.key));
      for (const factor of FIVE) expect(factor.levels).toContain(row[factor.key]);
    }
  });

  it('gives one row per level for a single factor, and no rows for none', () => {
    expect(generatePairwise([{ key: 'counterReachable', levels: ['true', 'false'] }]))
      .toEqual([{ counterReachable: 'true' }, { counterReachable: 'false' }]);
    expect(generatePairwise([])).toEqual([]);
  });

  it('ignores a factor with no levels', () => {
    const rows = generatePairwise([...FIVE.slice(0, 2), { key: 'hasHelper', levels: [] }]);
    expectEveryPair(FIVE.slice(0, 2), rows);
    expect(rows.every(row => !('hasHelper' in row))).toBe(true);
  });
});
