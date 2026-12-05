import { describe, expect, it } from 'vitest';
import { fixtureCitizens, fixtureModel, runJourney, type Citizen } from '@civic/core';
import { situationCellsOf } from './situationCellsOf';

const MODEL = fixtureModel(['app']);

/** One fixture household, by id. */
function household(id: string): Citizen {
  const found = fixtureCitizens().find((citizen) => citizen.id === id);
  if (!found) throw new Error(`No household ${id}`);
  return found;
}

describe('situationCellsOf', () => {
  it('sorts the fixture households into income-by-access cells with the worst outcome, as the API does', () => {
    const citizens = fixtureCitizens();
    const journeys = citizens.map((citizen) => runJourney(MODEL, 1, citizen));
    const tested = situationCellsOf(MODEL, citizens, journeys).filter((cell) => cell.count > 0);
    expect(tested).toEqual([
      { income: 'below', access: 'app', count: 2, worst: 'route_open', citizenIds: ['H1', 'H7'] },
      { income: 'below', access: 'counter_only', count: 1, worst: 'blocked', citizenIds: ['H2'] },
      { income: 'below', access: 'none', count: 1, worst: 'blocked', citizenIds: ['H3'] },
      { income: 'below', access: 'unknown', count: 1, worst: 'unknown', citizenIds: ['H4'] },
      { income: 'at', access: 'app', count: 1, worst: 'excluded', citizenIds: ['H5'] },
      { income: 'above', access: 'counter_only', count: 1, worst: 'excluded', citizenIds: ['H6'] },
    ]);
  });

  it('always gives all 12 cells, and leaves out citizens with no journey in the run', () => {
    const citizens = fixtureCitizens();
    const cells = situationCellsOf(MODEL, citizens, [runJourney(MODEL, 1, household('H3'))]);
    expect(cells).toHaveLength(12);
    expect(cells.filter((cell) => cell.count > 0)).toEqual([{ income: 'below', access: 'none', count: 1, worst: 'blocked', citizenIds: ['H3'] }]);
  });

  it('keeps the worse outcome when a cell holds several', () => {
    const faridah = household('H1');
    const blockedInApp: Citizen = { ...household('H3'), id: 'X', facts: faridah.facts };
    const journeys = [runJourney(MODEL, 1, faridah), { ...runJourney(MODEL, 1, blockedInApp), outcome: 'blocked' as const }];
    const cell = situationCellsOf(MODEL, [faridah, blockedInApp], journeys).find((candidate) => candidate.income === 'below' && candidate.access === 'app');
    expect(cell).toMatchObject({ count: 2, worst: 'blocked' });
  });
});
