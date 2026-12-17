import type { CitizenJourney, JourneyStep, Outcome, PolicyVersion, WorldCitizen, WorldData } from '../types';
import type { HudKey } from './hudText';

// The citizen's journey as the HUD plays it. Steps come from the rules engine's run (WorldCitizen.journey); when the
// data lane has not filled it, one stop is built from the citizen's outcome and reason, as types.ts says.
// Steps map to town stops by order: aid office, documents counter, payment counter, market, then numbered stops.

const PLACES: HudKey[] = ['place.aidOffice', 'place.documents', 'place.payment', 'place.market'];

/** The word key and number for the town stop of step `index` (0-based). */
export function placeOf(index: number): { key: HudKey; n: number } {
  return { key: PLACES[index] ?? 'place.other', n: index + 1 };
}

const fallbackResult: Record<Outcome, JourneyStep['result']> = {
  eligible: 'pass',
  blocked: 'blocked',
  unclear: 'unclear',
  not_covered: 'blocked',
};

/** The citizen's journey under one version, or one stop built from their outcome and reason when it is missing. */
export function journeyOf(citizen: WorldCitizen, version: PolicyVersion): CitizenJourney {
  const given = citizen.journey?.[version];
  if (given && given.steps.length > 0) return given;
  const reason = citizen.reason[version];
  const outcome = citizen.outcome[version];
  return {
    steps: [{ label: '', clauseRef: reason?.clauseRef ?? null, result: fallbackResult[outcome], text: reason?.text ?? '' }],
    outcome,
    benefitRm: given?.benefitRm ?? null,
  };
}

/** Says whether the walk ends at this step: a blocked or unclear step stops it. */
export function endsJourney(step: JourneyStep): boolean {
  return step.result === 'blocked' || step.result === 'unclear';
}

/** The index of the last step the citizen reaches: the first that stops them, or the final step. */
export function lastReachedIndex(journey: CitizenJourney): number {
  const stop = journey.steps.findIndex(endsJourney);
  return stop >= 0 ? stop : journey.steps.length - 1;
}

/** One row of the ending's comparison: a step whose result differs between the versions, or that only one reaches. */
export interface StepDifference {
  label: string;
  original: JourneyStep | null;
  amended: JourneyStep | null;
}

/** The steps where the two versions part ways, matched by label, in the order the citizen meets them. */
export function journeyDifferences(citizen: WorldCitizen): StepDifference[] {
  const reached = (version: PolicyVersion) => {
    const journey = journeyOf(citizen, version);
    return journey.steps.slice(0, lastReachedIndex(journey) + 1);
  };
  const original = reached('original');
  const amended = reached('amended');
  const labels = [...new Set([...original, ...amended].map((step) => step.label))];
  return labels
    .map((label) => ({
      label,
      original: original.find((step) => step.label === label) ?? null,
      amended: amended.find((step) => step.label === label) ?? null,
    }))
    .filter((row) => row.original?.result !== row.amended?.result || row.original?.text !== row.amended?.text);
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
