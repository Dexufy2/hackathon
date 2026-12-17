import { journeyOf, placeKey, stopPlan, walkLength } from '../engine';
import type { CitizenJourney, JourneyStep, PolicyVersion, StepKind, WorldCitizen, WorldData } from '../types';
import type { HudKey } from './hudText';

export { journeyOf, walkLength };

// The citizen's journey as the HUD plays it. journeyOf and walkLength are the engine's own, so the HUD and the town
// always agree on how many markers there are and where the walk ends. Each stop is named after the building that does
// its check (engine/stops.ts), the same building the town puts its marker at.

/** The word key and number for the town stop of step `index` (0-based) of a citizen's walk under one version. */
export function placeOf(world: WorldData, citizen: WorldCitizen, version: PolicyVersion, index: number): { key: HudKey; n: number } {
  const step = journeyOf(citizen, version).steps[index];
  return { key: step ? placeKey(stopPlan(world).kindOf(step)) : 'place.other', n: index + 1 };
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

/**
 * The kind of check a step is. Worlds built before steps kept their kind fall back to the engine's fixed labels:
 * "Who is covered: …", "Assumed to qualify", "Recipient list", "Deadline to/for …", and any other label is a step.
 */
export function stepKind(step: JourneyStep): StepKind {
  if (step.kind) return step.kind;
  if (step.result === 'info') return 'assumed';
  if (step.label.startsWith('Who is covered:')) return 'category';
  if (step.label === 'Recipient list') return 'list';
  if (/^Deadline (?:to|for) /.test(step.label)) return 'deadline';
  return 'step';
}

/** Coverage rules and categories answer the same question, "who is covered", so they pair with each other. */
function kindGroup(step: JourneyStep): string {
  const kind = stepKind(step);
  return kind === 'required' || kind === 'category' ? 'coverage' : kind;
}

/** The steps a citizen reaches under one version: up to and including the first blocked step. */
function reachedSteps(citizen: WorldCitizen, version: PolicyVersion): JourneyStep[] {
  const journey = journeyOf(citizen, version);
  return journey.steps.slice(0, lastReachedIndex(journey) + 1);
}

/**
 * Pairs each step the citizen reaches under the original with the same check under the amended version. An amendment
 * can reword a check ("All recipients — citizen resident in Sarawak" becomes "Everyone: citizen residing in
 * Sarawak"), so labels are not enough. Steps are paired within the same kind of check, most certain first: the same
 * label and clause, then the same label, then the same clause when only one check of that kind uses it, then the
 * remaining checks of that kind in the order the citizen meets them. A step only one version reaches gets a row of its
 * own, placed where the citizen meets it.
 */
export function pairedSteps(citizen: WorldCitizen): StepDifference[] {
  const original = reachedSteps(citizen, 'original');
  const amended = reachedSteps(citizen, 'amended');
  const partner = new Map<JourneyStep, JourneyStep>();
  const taken = new Set<JourneyStep>();
  const pass = (fits: (before: JourneyStep, after: JourneyStep) => boolean) => {
    for (const after of amended) {
      if (partner.has(after)) continue;
      const before = original.find((step) => !taken.has(step) && kindGroup(step) === kindGroup(after) && fits(step, after));
      if (!before) continue;
      partner.set(after, before);
      taken.add(before);
    }
  };
  const sameClauseCount = (steps: JourneyStep[], step: JourneyStep) =>
    steps.filter((other) => kindGroup(other) === kindGroup(step) && other.clauseRef === step.clauseRef).length;
  pass((before, after) => before.label === after.label && before.clauseRef === after.clauseRef);
  pass((before, after) => before.label === after.label);
  pass((before, after) => Boolean(after.clauseRef) && before.clauseRef === after.clauseRef
    && sameClauseCount(original, before) === 1 && sameClauseCount(amended, after) === 1);
  pass((before, after) => stepKind(before) === stepKind(after));
  pass(() => true);

  const rows: StepDifference[] = original.map((step) => ({ label: step.label, original: step, amended: null }));
  let at = 0;
  for (const after of amended) {
    const before = partner.get(after);
    const index = before ? rows.findIndex((row) => row.original === before) : -1;
    if (index >= 0) {
      rows[index]!.amended = after;
      at = index + 1;
    } else {
      rows.splice(at, 0, { label: after.label, original: null, amended: after });
      at += 1;
    }
  }
  return rows;
}

/** The same check under the other version, for the stop card: null when the citizen does not get that far there. */
export function otherVersionStep(citizen: WorldCitizen, version: PolicyVersion, index: number): JourneyStep | null {
  const here = journeyOf(citizen, version).steps[index];
  if (!here) return null;
  const other: PolicyVersion = version === 'original' ? 'amended' : 'original';
  return pairedSteps(citizen).find((row) => row[version] === here)?.[other] ?? null;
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
