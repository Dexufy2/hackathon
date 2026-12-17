import { describe, expect, it } from 'vitest';
import type { RetestResult } from '@civic/core';
import { buildOutcomeFlow } from './outcomeFlow';
import { FLOW_BADGE_GAP, FLOW_BADGE_HEIGHT, pillWidth } from './outcomeFlowBadges';
import { BUDI_MADANI, BUDI_MADANI_DENSE, SKAS, STR_SARA } from './outcomeFlowFixtures';

/** Lists every pair of band keys whose count badges overlap, for a chart of the given width. */
function overlappingBadges(result: RetestResult, width?: number): string[] {
  const { bands } = buildOutcomeFlow(result, width);
  const overlaps: string[] = [];
  for (let i = 0; i < bands.length; i += 1) {
    for (let j = i + 1; j < bands.length; j += 1) {
      const a = bands[i]!;
      const b = bands[j]!;
      const minDx = (pillWidth(a.count) + pillWidth(b.count)) / 2 + FLOW_BADGE_GAP;
      const minDy = FLOW_BADGE_HEIGHT + FLOW_BADGE_GAP;
      if (Math.abs(a.label.x - b.label.x) < minDx && Math.abs(a.label.y - b.label.y) < minDy) overlaps.push(`${a.key} / ${b.key}`);
    }
  }
  return overlaps;
}

describe('count badge placement', () => {
  it('sizes a badge for 1 to 4 digits', () => {
    expect(pillWidth(7)).toBe(34);
    expect(pillWidth(81)).toBe(34);
    expect(pillWidth(101)).toBe(42);
    expect(pillWidth(1000)).toBe(52);
  });

  it.each([
    ['STR & SARA', STR_SARA],
    ['SKAS', SKAS],
    ['BUDI MADANI', BUDI_MADANI],
    ['BUDI MADANI (p-8c94a877)', BUDI_MADANI_DENSE],
  ])('places every band count badge with no overlapping rectangles for %s, at the design width and wider', (_name, result) => {
    expect(overlappingBadges(result)).toEqual([]);
    expect(overlappingBadges(result, 900)).toEqual([]);
  });
});
