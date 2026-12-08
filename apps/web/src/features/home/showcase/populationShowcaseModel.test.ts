import { describe, expect, it } from 'vitest';
import { DEFAULT_MICROSIM_COUNT, DataPackSchema, generateStratifiedCitizens } from '@civic/core';
import raw from '../../../../../api/data/datapack-my.json';
import { INNER, layoutPopulation } from './populationLayout';
import { DOMAINS, HIGHLIGHT_BIT, SHOWCASE_SEED, buildShowcasePopulation, datasetsOf, profileId, sliceOf, type Highlight } from './populationShowcaseModel';

// The figures page 01 states, checked against the committed data pack and @civic/core's generator.

const pack = DataPackSchema.parse(raw);
const population = buildShowcasePopulation(pack);

describe('page 01 figures', () => {
  it('names 13 OpenDOSM datasets, each in exactly one of the ten domains', () => {
    const fromPack = datasetsOf(pack).map((dataset) => dataset.id).sort();
    const fromDomains = DOMAINS.flatMap((domain) => domain.datasets).sort();
    expect(fromPack).toHaveLength(13);
    expect(fromDomains).toEqual(fromPack);
    expect(new Set(fromDomains).size).toBe(fromDomains.length);
    expect(DOMAINS).toHaveLength(10);
    expect(DOMAINS.filter((domain) => domain.role === 'sampled')).toHaveLength(6);
    expect(population.datasets.every((dataset) => dataset.year >= 2020)).toBe(true);
  });

  it('covers 16 of 16 states, each with 100 income percentile bands', () => {
    expect(pack.states).toHaveLength(16);
    expect(population.states).toHaveLength(16);
    for (const state of pack.states) {
      expect(state.incomePercentiles).toHaveLength(100);
      expect(state.households?.count ?? 0).toBeGreaterThan(0);
    }
  });

  it('draws DEFAULT_MICROSIM_COUNT (10,000) profiles, allocated in contiguous state blocks', () => {
    expect(DEFAULT_MICROSIM_COUNT).toBe(10_000);
    expect(population.count).toBe(DEFAULT_MICROSIM_COUNT);
    expect(population.states.reduce((sum, state) => sum + state.sample, 0)).toBe(DEFAULT_MICROSIM_COUNT);
    let start = 0;
    for (const state of population.states) {
      expect(state.start).toBe(start);
      start += state.sample;
    }
    // Each profile stands for about 910 households: 9,104,599 / 10,000.
    expect(Math.round(population.households / population.count)).toBe(910);
  });

  it('is reproducible: the same data and seed draw the same population', () => {
    const again = buildShowcasePopulation(pack);
    for (const column of ['stateIndex', 'percentile', 'age', 'income', 'traits', 'employment', 'household', 'children'] as const) {
      expect(again[column]).toEqual(population[column]);
    }
    expect(again.representatives).toEqual(population.representatives);
  });

  it('keeps the generator’s own profile ids and attributes', () => {
    const citizens = generateStratifiedCitizens({ dataPack: pack, states: pack.states.map((state) => state.code), seed: SHOWCASE_SEED, version: 1, count: DEFAULT_MICROSIM_COUNT });
    for (const index of [0, 548, 9_999]) {
      expect(citizens[index]!.id).toBe(profileId(index));
      expect(citizens[index]!.profile!.incomePercentile).toBe(population.percentile[index]);
      expect(citizens[index]!.facts.find((fact) => fact.key === 'state')?.value).toBe(sliceOf(population, index).code);
    }
  });

  it('picks ten representatives, one per income decile, each from a different state', () => {
    const { representatives } = population;
    expect(new Set(representatives).size).toBe(10);
    expect(new Set(representatives.map((index) => population.stateIndex[index])).size).toBe(10);
    representatives.forEach((index, decile) => {
      expect(Math.abs(population.percentile[index]! - (decile * 10 + 5))).toBeLessThanOrEqual(5);
    });
  });

  it('counts each highlight from the traits it lights', () => {
    for (const key of Object.keys(population.totals) as Highlight[]) {
      let count = 0;
      for (let index = 0; index < population.count; index += 1) if (population.traits[index]! & HIGHLIGHT_BIT[key]) count += 1;
      expect(population.totals[key]).toBe(count);
      expect(count).toBeGreaterThan(0);
    }
  });

  it('places every profile inside its own state’s sector, at its income distance', () => {
    const layout = layoutPopulation(population);
    for (let index = 0; index < population.count; index += 1) {
      const sector = layout.sectors[population.stateIndex[index]!]!;
      expect(layout.theta[index]).toBeGreaterThanOrEqual(sector.from);
      expect(layout.theta[index]).toBeLessThanOrEqual(sector.to);
      expect(layout.rho[index]).toBeGreaterThanOrEqual(INNER - 1e-6);
      expect(layout.rho[index]).toBeLessThanOrEqual(1 + 1e-6);
    }
  });
});
