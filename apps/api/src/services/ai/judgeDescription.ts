import { describeCitizen, levelOf, type Citizen, type FactorKey, type PolicyModel } from '@civic/core';

// How the AI Citizen Reasoner sees a person: factor levels and code labels only, never a name, story, id or raw fact.
// Kept apart from the Bedrock call so the run can key judgement issues by exactly what the judge sees.

// The state is left out: no rule depends on it, and in private mode it comes from the officer's file.
const DESCRIBED_FACTORS: FactorKey[] = ['incomeBand', 'ageBand', 'appAccess', 'counterReachable', 'hasHelper', 'onRecipientList', 'actsOnDay'];

/** Describes the person as the judge sees them: the levels of the factors that apply, such as "incomeBand: below",
 * and the code labels. */
export function describeForJudge(model: PolicyModel, citizen: Citizen): { levels: string[]; labels: string[] } {
  const levels = DESCRIBED_FACTORS.flatMap((key) => {
    const level = levelOf(key, model, citizen);
    return level === null ? [] : [`${key}: ${level}`];
  });
  return { levels, labels: describeCitizen(citizen) };
}
