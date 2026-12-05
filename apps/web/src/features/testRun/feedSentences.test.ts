import { describe, expect, it } from 'vitest';
import { fixtureCitizens, fixtureModel, runJourney, type Citizen, type Run } from '@civic/core';
import { feedLines, sentenceFor } from './feedSentences';

const MODEL = fixtureModel(['app']);

/** One fixture household, by id. */
function household(id: string): Citizen {
  const found = fixtureCitizens().find((citizen) => citizen.id === id);
  if (!found) throw new Error(`No household ${id}`);
  return found;
}

describe('sentenceFor', () => {
  it('says where a journey was blocked or left unknown, and nothing more for one that can claim or is not covered', () => {
    const line = (id: string) => sentenceFor(household(id), runJourney(MODEL, 1, household(id)));
    expect(line('H3')).toBe('Kong Ah Seng, Sarawak: Blocked at clause 10.');
    expect(line('H4')).toBe('Mary anak Jalong, Sarawak: Unknown at clause 10.');
    expect(line('H1')).toBe('Faridah, Sarawak: Can claim.');
    expect(line('H5')).toBe('Ravi, Sarawak: Not covered by this policy.');
  });

  it('gives the age when the citizen has one, and leaves out a place it does not know', () => {
    const faridah = household('H1');
    const aged: Citizen = { ...faridah, facts: [...faridah.facts.filter((fact) => fact.key !== 'state'), { key: 'age' as const, value: 67, source: 'assumed' as const }] };
    expect(sentenceFor(aged, runJourney(MODEL, 1, aged))).toBe('Faridah, 67: Can claim.');
  });
});

describe('feedLines', () => {
  it('writes nothing without a run, and leaves out citizens not loaded yet', () => {
    const citizens = fixtureCitizens();
    const run = { journeys: citizens.map((citizen) => runJourney(MODEL, 1, citizen)) } as Run;
    expect(feedLines(undefined, citizens)).toEqual([]);
    expect(feedLines(run, citizens.slice(0, 2)).map((line) => line.id)).toEqual(['H2', 'H1']);
  });
});
