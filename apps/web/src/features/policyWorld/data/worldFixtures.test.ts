import { describe, expect, it } from 'vitest';
import skasProject from '../../../../../api/fixtures/skas-2026/project.json';
import { buildWorldData, type WorldSource } from './buildWorldData';
import { budiMadaniWorldData } from './budiMadaniWorldFixture';
import { sideEffectWorldData } from './sideEffectWorldFixture';
import { skasWorldData } from './skasWorldFixture';
import { strSaraWorldData } from './strSaraWorldFixture';
import { budiMadaniProject, sideEffectProject, strSaraProject } from './worldTestProjects';

// The committed fixtures must stay what the builder makes today; when this fails after a deliberate change, regenerate
// the fixture file from the builder's output.

/** Counts a world's people by how their outcome changed. */
function changes(world: typeof skasWorldData): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const citizen of world.citizens) counts[citizen.change] = (counts[citizen.change] ?? 0) + 1;
  return counts;
}

/** Checks a walk that ends at its first blocked stop tells the truth: an eligible walk is never stopped, a blocked or
 * not-covered walk ends on its one blocked stop, and an unclear walk is never blocked. */
function expectTrueWalks(world: typeof skasWorldData): void {
  for (const citizen of world.citizens) {
    for (const side of ['original', 'amended'] as const) {
      const journey = citizen.journey?.[side];
      expect(journey, `${citizen.id} ${side}`).toBeDefined();
      const results = journey!.steps.map((step) => step.result);
      const label = `${citizen.id} ${side}: ${results.join(',')}`;
      expect(journey!.outcome, label).toBe(citizen.outcome[side]);
      expect(results.length, label).toBeGreaterThan(0);
      if (journey!.outcome === 'eligible') expect(results.every((result) => result === 'pass' || result === 'info'), label).toBe(true);
      if (journey!.outcome === 'blocked' || journey!.outcome === 'not_covered') {
        expect(results.indexOf('blocked'), label).toBe(results.length - 1);
        expect([0, null], label).toContain(journey!.benefitRm);
      }
      if (journey!.outcome === 'unclear') {
        expect(results, label).not.toContain('blocked');
        expect(journey!.benefitRm, label).toBeNull();
      }
    }
  }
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

  it('gives every person a true walk, and the stated amount to those who can claim', () => {
    expectTrueWalks(skasWorldData);
    const paid = skasWorldData.citizens.filter((citizen) => citizen.outcome.amended === 'eligible');
    expect(paid.map((citizen) => citizen.journey?.amended.benefitRm)).toEqual([1100, 1100, 1100, 1100]);
  });
});

describe('sideEffectWorldData', () => {
  it('is the side-effect test project as the builder sees it, with one person the amendment hurts', () => {
    const world = buildWorldData(sideEffectProject());
    // The side-effect mock predates unknown benefits. Keep checking its other fields against the replay.
    const expected = structuredClone(sideEffectWorldData);
    expected.citizens.find((citizen) => citizen.id === 'H4')!.journey.original.benefitRm = null;
    expect(world).toEqual(expected);
    expect(sideEffectWorldData.citizens.filter((citizen) => citizen.change === 'newly_blocked').map((citizen) => citizen.id)).toEqual(['H7']);
    expect(sideEffectWorldData.citizens.filter((citizen) => citizen.change === 'newly_helped').map((citizen) => citizen.id)).toEqual(['H2']);
    expectTrueWalks(world);
  });
});

describe.each([
  ['BUDI MADANI', budiMadaniProject, budiMadaniWorldData],
  ['STR & SARA', strSaraProject, strSaraWorldData],
] as const)('%s local sample replay', (_, project, fixture) => {
  it('matches the source clauses and deterministic local replay', () => {
    const source = project();
    expect(buildWorldData(source)).toEqual(fixture);
    expect(fixture.hasAmendment).toBe(false);
    expect(fixture.districts).toEqual(['Johor', 'Kuala Lumpur', 'Labuan', 'Sabah', 'Sarawak', 'Selangor']);
    for (const version of source.versions) {
      for (const rule of version.model.rules) {
        expect(version.model.clauses.find((clause) => clause.id === rule.clauseId)?.text).toContain(rule.quote);
      }
    }
    expectTrueWalks(fixture);
  });
});

it('distinguishes the BUDI region exclusion from missing verification in Peninsular Malaysia', () => {
  for (const citizen of budiMadaniWorldData.citizens) {
    expect(citizen.outcome.original).toBe(['SBH', 'SWK', 'LBN'].includes(String(citizen.traits.state)) ? 'not_covered' : 'unclear');
    expect(citizen.journey.original.benefitRm).toBeNull();
  }
});

it('shows the fixed STR senior amount, preserving both household payout ranges as unknown', () => {
  const citizens = strSaraWorldData.citizens;
  expect(citizens.find(({ id }) => id.startsWith('CZ-senior-'))?.journey.original).toMatchObject({ outcome: 'eligible', benefitRm: 600 });
  for (const id of ['CZ-tier-1-married-0001', 'CZ-tier-2-married-0004']) {
    expect(citizens.find((citizen) => citizen.id === id)?.journey.original).toMatchObject({ outcome: 'eligible', benefitRm: null });
  }
});
