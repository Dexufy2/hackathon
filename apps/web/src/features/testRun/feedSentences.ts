import type { Citizen, ClauseId, Journey, Outcome, Run } from '@civic/core';
import { outcomeWords, stateNames, testRunWords } from '@constants/copy';

// The activity feed's sentences: one plain line per tested citizen, as in "Aminah, 67, Sarawak: Blocked at clause 10.",
// newest at the top. The data has no town, so the place is the citizen's state. A run tests its citizens round by
// round in suite order, so the last journeys are the newest.

/** How many sentences the feed keeps. */
export const FEED_LIMIT = 50;

export interface FeedLine { id: string; text: string; outcome?: Outcome }

/** Writes the run's newest sentences first, at most 50; citizens not loaded yet are left out until they are. */
export function feedLines(run: Run | undefined, citizens: Citizen[]): FeedLine[] {
  if (!run) return [];
  const byId = new Map(citizens.map((citizen) => [citizen.id, citizen]));
  const lines: FeedLine[] = [];
  for (const journey of [...run.journeys].reverse()) {
    const citizen = byId.get(journey.citizenId);
    if (citizen) lines.push({ id: journey.citizenId, text: sentenceFor(citizen, journey), outcome: journey.outcome });
    if (lines.length === FEED_LIMIT) break;
  }
  return lines;
}

/** Writes one citizen's line: name, age and state, then their outcome and the clause where it was decided. */
export function sentenceFor(citizen: Citizen, journey: Journey): string {
  const age = citizen.facts.find((fact) => fact.key === 'age')?.value;
  const state = citizen.facts.find((fact) => fact.key === 'state')?.value;
  const place = typeof state === 'string' ? stateNames[state as keyof typeof stateNames] : undefined;
  const who = [citizen.name, typeof age === 'number' ? String(age) : undefined, place].filter(Boolean).join(', ');
  const outcome = outcomeWords[journey.outcome];
  const clauseId = decidingClause(journey);
  return testRunWords.feedLine(who, clauseId ? testRunWords.atClause(outcome, clauseId) : outcome);
}

/** Finds the clause that blocked a journey or left it unknown; nothing for one that can claim or isn't covered. */
function decidingClause(journey: Journey): ClauseId | undefined {
  if (journey.outcome === 'blocked') {
    return journey.blockedBy?.clauseId ?? journey.steps.findLast((step) => step.result === 'fail')?.clauseId;
  }
  if (journey.outcome === 'unknown') {
    return journey.unknownCause?.clauseId ?? journey.steps.find((step) => step.result === 'unknown')?.clauseId;
  }
  return undefined;
}
