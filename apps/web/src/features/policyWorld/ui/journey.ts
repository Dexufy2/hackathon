import { journeyOf, walkLength } from '../engine';
import type { CitizenJourney, JourneyStep, PolicyVersion, WorldCitizen, WorldData } from '../types';
import type { HudKey } from './hudText';

export { journeyOf, walkLength };

// The citizen's journey as the HUD plays it. journeyOf and walkLength are the engine's own, so the HUD and the town
// always agree on how many markers there are and where the walk ends. Steps map to town stops by order: aid office, documents counter, payment counter, market, then numbered stops.

const PLACES: HudKey[] = ['place.aidOffice', 'place.documents', 'place.payment', 'place.market'];

/** The word key and number for the town stop of step `index` (0-based). */
export function placeOf(index: number): { key: HudKey; n: number } {
  return { key: PLACES[index] ?? 'place.other', n: index + 1 };
}

/** Says whether the walk ends at this step. As in the engine, only a blocked step stops it; unclear leads on. */
export function endsJourney(step: JourneyStep): boolean {
  return step.result === 'blocked';
}

/** The index of the last step the citizen reaches: the first blocked step, or the final step. */
export function lastReachedIndex(journey: CitizenJourney): number {
  return walkLength(journey) - 1;
}

/** One row of the ending's comparison: a stop whose result differs between the versions, or that only one reaches. */
export interface StepDifference {
  /** The stop's position in the walk (0-based), which is also its town stop. */
  index: number;
  original: JourneyStep | null;
  amended: JourneyStep | null;
}

/** The steps a version's walk reaches: up to and including the first blocked step. */
export function reachedSteps(citizen: WorldCitizen, version: PolicyVersion): JourneyStep[] {
  const journey = journeyOf(citizen, version);
  return journey.steps.slice(0, lastReachedIndex(journey) + 1);
}

/**
 * The stops where the two versions part ways. Stops are matched by position, as the engine places one marker per step
 * in order; labels can be reworded by an amendment ("How to activate S Pay Global account" became "How to activate")
 * or repeat ("Recipient list" twice), so they cannot be the key.
 */
export function journeyDifferences(citizen: WorldCitizen): StepDifference[] {
  const original = reachedSteps(citizen, 'original');
  const amended = reachedSteps(citizen, 'amended');
  const rows: StepDifference[] = [];
  for (let index = 0; index < Math.max(original.length, amended.length); index += 1) {
    const a = original[index] ?? null;
    const b = amended[index] ?? null;
    if (a?.result !== b?.result || a?.text !== b?.text) rows.push({ index, original: a, amended: b });
  }
  return rows;
}

const changeOrder: Record<WorldCitizen['change'], number> = {
  newly_helped: 0,
  newly_blocked: 1,
  changed_other: 2,
  same_helped: 3,
  same_blocked: 4,
};

/** The people to choose from: those the amendment changes first (newly helped, then newly blocked), then the rest. */
export function choosableCitizens(world: WorldData): { changed: WorldCitizen[]; others: WorldCitizen[] } {
  const sorted = [...world.citizens].sort((a, b) => changeOrder[a.change] - changeOrder[b.change] || a.displayName.localeCompare(b.displayName));
  const isChanged = (citizen: WorldCitizen) => world.hasAmendment && (citizen.change === 'newly_helped' || citizen.change === 'newly_blocked' || citizen.change === 'changed_other');
  return { changed: sorted.filter(isChanged), others: sorted.filter((citizen) => !isChanged(citizen)) };
}
