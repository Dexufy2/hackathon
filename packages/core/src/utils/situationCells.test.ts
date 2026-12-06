import { describe, expect, it } from 'vitest';
import type { Citizen } from '../types/citizen.js';
import type { Journey, Outcome } from '../types/journey.js';
import { runJourney } from './journeyRunner.js';
import { situationCells } from './situationCells.js';
import { fixtureCitizens, fixtureModel } from './testFixtures.js';

const V1 = fixtureModel(['app']);

/** Builds a bare journey with the given outcome, for checking how a cell ranks outcomes. */
function journeyWith(citizen: Citizen, outcome: Outcome): Journey {
  return { citizenId: citizen.id, version: 1, outcome, steps: [] };
}

/** One fixture household, by id. */
function household(id: string): Citizen {
  const found = fixtureCitizens().find((citizen) => citizen.id === id);
  if (!found) throw new Error(`No household ${id}`);
  return found;
}

describe('situationCells', () => {
  it('builds 12 situation cells in income-by-access order with the worst outcome', () => {
    const citizens = fixtureCitizens();
    const cells = situationCells(V1, citizens, citizens.map((c) => runJourney(V1, 1, c)));
    expect(cells).toHaveLength(12);
    expect(cells.map((c) => `${c.income}/${c.access}`)).toEqual([
      'below/app', 'below/counter_only', 'below/none', 'below/unknown',
      'at/app', 'at/counter_only', 'at/none', 'at/unknown',
      'above/app', 'above/counter_only', 'above/none', 'above/unknown',
    ]);
    const cell = (income: string, access: string) => cells.find((c) => c.income === income && c.access === access);
    expect(cell('below', 'none')).toEqual({ income: 'below', access: 'none', count: 1, worst: 'blocked', citizenIds: ['H3'] });
    expect(cell('below', 'app')).toMatchObject({ count: 2, worst: 'route_open', citizenIds: ['H1', 'H7'] });
    expect(cell('below', 'counter_only')).toMatchObject({ worst: 'blocked', citizenIds: ['H2'] });
    expect(cell('below', 'unknown')).toMatchObject({ worst: 'unknown', citizenIds: ['H4'] });
    expect(cell('at', 'app')).toMatchObject({ worst: 'excluded', citizenIds: ['H5'] });
    expect(cell('above', 'counter_only')).toMatchObject({ worst: 'excluded', citizenIds: ['H6'] });
    expect(cell('above', 'none')).toEqual({ income: 'above', access: 'none', count: 0, worst: null, citizenIds: [] });
  });

  it('ranks blocked over unknown over excluded over route_open', () => {
    const [h1, , , , , , h7] = fixtureCitizens() as [Citizen, Citizen, Citizen, Citizen, Citizen, Citizen, Citizen];
    const worstOf = (outcomes: [Outcome, Outcome]): Outcome | null =>
      situationCells(V1, [h1, h7], [journeyWith(h1, outcomes[0]), journeyWith(h7, outcomes[1])])[0]?.worst ?? null;
    expect(worstOf(['route_open', 'excluded'])).toBe('excluded');
    expect(worstOf(['unknown', 'excluded'])).toBe('unknown');
    expect(worstOf(['unknown', 'blocked'])).toBe('blocked');
    expect(worstOf(['route_open', 'route_open'])).toBe('route_open');
  });

  it('puts an unknown counter or app fact in the unknown column and skips citizens with no journey', () => {
    const [, h2] = fixtureCitizens() as [Citizen, Citizen];
    const counterUnknown: Citizen = { ...h2, id: 'X1', facts: h2.facts.map((f) => (f.key === 'counterReachable' ? { ...f, value: 'unknown', source: 'unknown' } : f)) };
    const untested: Citizen = { ...h2, id: 'X2' };
    const cells = situationCells(V1, [counterUnknown, untested], [runJourney(V1, 1, counterUnknown)]);
    expect(cells.find((c) => c.income === 'below' && c.access === 'unknown')).toMatchObject({ count: 1, citizenIds: ['X1'] });
    expect(cells.reduce((sum, c) => sum + c.count, 0)).toBe(1);
  });

  it('always gives all 12 cells when only one citizen has a journey in the run', () => {
    const citizens = fixtureCitizens();
    const cells = situationCells(V1, citizens, [runJourney(V1, 1, household('H3'))]);
    expect(cells).toHaveLength(12);
    expect(cells.filter((cell) => cell.count > 0)).toEqual([{ income: 'below', access: 'none', count: 1, worst: 'blocked', citizenIds: ['H3'] }]);
  });

  it('keeps the worse outcome when a cell holds several citizens', () => {
    const faridah = household('H1');
    const blockedInApp: Citizen = { ...household('H3'), id: 'X', facts: faridah.facts };
    const journeys = [runJourney(V1, 1, faridah), { ...runJourney(V1, 1, blockedInApp), outcome: 'blocked' as const }];
    const cell = situationCells(V1, [faridah, blockedInApp], journeys).find((candidate) => candidate.income === 'below' && candidate.access === 'app');
    expect(cell).toMatchObject({ count: 2, worst: 'blocked' });
  });
});
