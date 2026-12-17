import { describe, expect, it } from 'vitest';
import skasProject from '../../../../../api/fixtures/skas-2026/project.json';
import { buildWorldData, type WorldSource } from './buildWorldData';
import { sideEffectWorldData } from './sideEffectWorldFixture';
import { skasWorldData } from './skasWorldFixture';
import { sideEffectProject } from './worldTestProjects';

// The committed fixtures must stay what the builder makes today; when this fails after a deliberate change, regenerate
// the fixture file from the builder's output.

/** Counts a world's people by how their outcome changed. */
function changes(world: typeof skasWorldData): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const citizen of world.citizens) counts[citizen.change] = (counts[citizen.change] ?? 0) + 1;
  return counts;
}

describe('skasWorldData', () => {
  it('is the SKAS 2026 example as the builder sees it', () => {
    expect(buildWorldData(skasProject as unknown as WorldSource)).toEqual(skasWorldData);
  });

  it('holds the example: 23 people in two states, two newly helped and nobody newly blocked', () => {
    expect(skasWorldData.hasAmendment).toBe(true);
    expect(skasWorldData.citizens).toHaveLength(23);
    expect(skasWorldData.districts).toEqual(['Sarawak', 'Selangor']);
    expect(changes(skasWorldData)).toEqual({ same_helped: 2, same_blocked: 18, changed_other: 1, newly_helped: 2 });
    expect(skasWorldData.totals.original.eligible).toBe(2);
    expect(skasWorldData.totals.amended.eligible).toBe(4);
  });
});

describe('sideEffectWorldData', () => {
  it('is the side-effect test project as the builder sees it, with one person the amendment hurts', () => {
    expect(buildWorldData(sideEffectProject())).toEqual(sideEffectWorldData);
    expect(sideEffectWorldData.citizens.filter((citizen) => citizen.change === 'newly_blocked').map((citizen) => citizen.id)).toEqual(['H7']);
    expect(sideEffectWorldData.citizens.filter((citizen) => citizen.change === 'newly_helped').map((citizen) => citizen.id)).toEqual(['H2']);
  });
});
