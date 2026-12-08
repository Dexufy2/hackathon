import { DataPackSchema } from '@civic/core';
import pack from '../../../../../api/data/datapack-my.json';
import { buildShowcasePopulation, transferablesOf, type ShowcasePopulation } from './populationShowcaseModel';

// Draws the showcase's 10,000 synthetic profiles off the main thread, so page 01's entrance never waits on it. The
// data pack ships inside this worker's own chunk: the page makes no request to the API.

export type PopulationReply = { ok: true; population: ShowcasePopulation } | { ok: false };

const parsed = DataPackSchema.safeParse(pack);
if (parsed.success) {
  const population = buildShowcasePopulation(parsed.data);
  self.postMessage({ ok: true, population } satisfies PopulationReply, { transfer: transferablesOf(population) });
} else {
  self.postMessage({ ok: false } satisfies PopulationReply);
}
