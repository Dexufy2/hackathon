import type { CitizenJourney, JourneyStepResult, Outcome, PolicyVersion, WorldCitizen } from '../types';

// The journey the player walks as one citizen: one marker per step, in order. Pass, info and unclear steps lead on to
// the next marker; a blocked step ends the walk there. Pure, so the HUD and the engine agree on every count.

const FALLBACK_RESULT: Record<Outcome, JourneyStepResult> = {
  eligible: 'pass',
  blocked: 'blocked',
  unclear: 'unclear',
  not_covered: 'info',
};

/** The citizen's journey under one version; one stop from outcome and reason when the data has no journey. */
export function journeyOf(citizen: WorldCitizen, version: PolicyVersion): CitizenJourney {
  const journey = citizen.journey?.[version];
  if (journey && journey.steps.length > 0) return journey;
  const reason = citizen.reason[version];
  const outcome = citizen.outcome[version];
  return {
    steps: [{ label: 'Apply for aid', clauseRef: reason?.clauseRef ?? null, result: FALLBACK_RESULT[outcome], text: reason?.text ?? '' }],
    outcome,
    benefitRm: null,
  };
}

/** How many markers the walk has: up to and including the first blocked step, else every step. */
export function walkLength(journey: CitizenJourney): number {
  const blocked = journey.steps.findIndex((step) => step.result === 'blocked');
  return blocked === -1 ? journey.steps.length : blocked + 1;
}
