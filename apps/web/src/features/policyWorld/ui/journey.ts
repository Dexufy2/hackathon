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

/** One row of the ending's comparison: a step whose result differs between the versions, or that only one reaches. */
export interface StepDifference {
  label: string;
  original: JourneyStep | null;
  amended: JourneyStep | null;
}

/** The steps where the two versions part ways, matched by label, in the order the citizen meets them. */
export function pairedSteps(citizen: WorldCitizen): StepDifference[] {
  const reached = (version: PolicyVersion) => {
    const journey = journeyOf(citizen, version);
    return journey.steps.slice(0, lastReachedIndex(journey) + 1);
  };
  const original = reached('original');
  const amended = reached('amended');
  const rows: StepDifference[] = original.map((step) => ({ label: step.label, original: step, amended: null }));
  // More than one clause can have the same label. Match like clauses first, then pair renamed clauses in order.
  const unmatched: JourneyStep[] = [];
  for (const step of amended) {
    const row = rows.find((item) => !item.amended && item.label === step.label && item.original?.clauseRef === step.clauseRef);
    if (row) row.amended = step;
    else unmatched.push(step);
  }
  for (const step of unmatched) {
    // A rewritten check can change its name. Only use its clause when both sides have one such check.
    const sameClause = (candidate: JourneyStep) => candidate.clauseRef === step.clauseRef;
    const uniqueClause = step.clauseRef && original.filter(sameClause).length === 1 && amended.filter(sameClause).length === 1;
    const row = (uniqueClause && rows.find((item) => !item.amended && item.original && sameClause(item.original)))
      || rows.find((item) => !item.amended && item.label === step.label);
    if (row) row.amended = step;
    else rows.push({ label: step.label, original: null, amended: step });
  }
  return rows;
}

/** Use the same pairs in the stop dialog and the final comparison. */
export function journeyDifferences(citizen: WorldCitizen): StepDifference[] {
  return pairedSteps(citizen).filter(({ original, amended }) =>
    original?.result !== amended?.result || original?.text !== amended?.text ||
    original?.check !== amended?.check || original?.clauseRef !== amended?.clauseRef);
}

const changeOrder: Record<WorldCitizen['change'], number> = {
  newly_helped: 0,
  newly_blocked: 1,
  changed_other: 2,
  same_helped: 3,
  same_blocked: 4,
};

export type HelpedFilterMode = 'newly_helped' | 'eligible' | 'fallback';

/** Citizens helped by the policy: newly helped when an amendment helps people, otherwise eligible citizens, with a safe fallback. */
export function helpedCitizens(world: WorldData): { citizens: WorldCitizen[]; mode: HelpedFilterMode } {
  const sorted = [...world.citizens].sort((a, b) => changeOrder[a.change] - changeOrder[b.change] || a.displayName.localeCompare(b.displayName));
  if (world.hasAmendment) {
    const newlyHelped = sorted.filter((citizen) => citizen.change === 'newly_helped');
    if (newlyHelped.length > 0) return { citizens: newlyHelped, mode: 'newly_helped' };
    const eligibleAmended = sorted.filter((citizen) => citizen.outcome.amended === 'eligible');
    if (eligibleAmended.length > 0) return { citizens: eligibleAmended, mode: 'eligible' };
  } else {
    const eligibleOriginal = sorted.filter((citizen) => citizen.outcome.original === 'eligible');
    if (eligibleOriginal.length > 0) return { citizens: eligibleOriginal, mode: 'eligible' };
  }
  return { citizens: sorted, mode: 'fallback' };
}
