import type { ShowcasePopulation } from './populationShowcaseModel';

// Where each profile sits in the population field. Every state owns one sector, its angle proportional to the
// profiles allocated to it, read clockwise from twelve o'clock in data-pack order. Distance from the centre is the
// profile's income percentile within its state, area-true, so each of the 100 strata covers the same area and the
// disc's even density shows the stratified sampling. The page draws the disc as an ellipse, a stretch that keeps every
// area in proportion.

/** The hollow at the centre, as a share of the radius. */
export const INNER = 0.16;
const TAU = Math.PI * 2;

export interface Sector { from: number; to: number }

export interface FieldLayout {
  theta: Float32Array;
  rho: Float32Array;
  sectors: Sector[];
}

/** A stable value in [0, 1) for a profile, so its place never changes between visits. */
function unit(index: number, salt: number): number {
  let hash = Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca77);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x2c1b3c6d);
  hash ^= hash >>> 12;
  return (hash >>> 0) / 4294967296;
}

/** The radius, as a share of the field's, of a place in the income distribution (0 to 1). */
export function radiusOf(share: number): number {
  return Math.sqrt(INNER ** 2 + (1 - INNER ** 2) * share);
}

export function layoutPopulation(population: ShowcasePopulation): FieldLayout {
  let angle = 0;
  const sectors = population.states.map((state) => {
    const from = angle;
    angle += (TAU * state.sample) / population.count;
    return { from, to: angle };
  });
  const theta = new Float32Array(population.count);
  const rho = new Float32Array(population.count);
  for (let index = 0; index < population.count; index += 1) {
    const sector = sectors[population.stateIndex[index]!]!;
    const span = sector.to - sector.from;
    const gap = Math.min(0.014, span * 0.2);
    theta[index] = sector.from + gap / 2 + unit(index, 1) * (span - gap);
    rho[index] = radiusOf((population.percentile[index]! - 1 + unit(index, 2)) / 100);
  }
  return { theta, rho, sectors };
}

/** The field's centre and its two radii: an ellipse, the circle stretched across, so every stratum keeps an equal area. */
export interface FieldFrame { x: number; y: number; rx: number; ry: number }

/** A profile's place in the field's frame. */
export function pointOf(layout: FieldLayout, index: number, frame: FieldFrame): { x: number; y: number } {
  const distance = layout.rho[index]!;
  const angle = layout.theta[index]!;
  return { x: frame.x + frame.rx * distance * Math.sin(angle), y: frame.y - frame.ry * distance * Math.cos(angle) };
}
