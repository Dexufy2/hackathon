import { FACT_LABELS, describeCitizen, uncheckedDetail, type Citizen, type FactKey, type Issue, type Journey, type Outcome, type PolicyModel, type StateCode } from '@civic/core';
import { stateNames } from '@constants/copy';
import { journeyWords } from './testRunCopy';

// The Citizen journeys tab's rows: every synthetic citizen the run walked, with their region, the circumstance that
// decided their outcome (in plain words, from the journey the rules engine wrote), where the scenario came from, and
// the issue that names them as a witness. Search and the three filters narrow the rows; nothing is ranked or hidden.

export interface JourneyRow {
  citizen: Citizen;
  journey: Journey;
  region?: StateCode;
  regionName: string;
  circumstance: string;
  source: string;
  issue?: Issue;
}

export interface JourneyFilters { query: string; region: string; outcome: 'all' | Outcome; source: string }

export const NO_FILTERS: JourneyFilters = { query: '', region: 'all', outcome: 'all', source: 'all' };

/** A citizen's known state, or undefined when the fact is missing or not a state code. */
function regionOf(citizen: Citizen): StateCode | undefined {
  const value = citizen.facts.find((fact) => fact.key === 'state')?.value;
  return typeof value === 'string' && value in stateNames ? (value as StateCode) : undefined;
}

/** The step name in a requirement such as "step:acknowledge:channel". */
function stepNameOf(requirement: string): string | undefined {
  const match = /^step:(.+):channel$/.exec(requirement);
  return match?.[1];
}

/** Says in plain words what decided a journey, as in "No usable way to acknowledge" or "Age not known". */
export function circumstanceOf(citizen: Citizen, journey: Journey): string {
  if (journey.outcome === 'blocked') {
    const requirement = journey.blockedBy?.requirement ?? '';
    if (requirement === 'on_recipient_list') return 'Not on the recipient list';
    if (requirement === 'procedural_barrier') return `Practical barrier at clause ${journey.blockedBy?.clauseId ?? ''}`.trim();
    const step = stepNameOf(requirement);
    return step ? `No usable way to ${step}` : 'Blocked by a requirement';
  }
  if (journey.outcome === 'unknown') {
    const cause = journey.unknownCause;
    if (cause?.kind === 'citizen_fact' && cause.factKey) return `${FACT_LABELS[cause.factKey as FactKey]} not known`;
    if (cause?.kind === 'not_checkable' && cause.unchecked?.length) return uncheckedDetail(cause.unchecked);
    return cause?.clauseId ? `Unclear wording in clause ${cause.clauseId}` : 'Outcome unclear';
  }
  if (journey.outcome === 'excluded') {
    const late = journey.steps.some((step) => step.result === 'fail' && /deadline/i.test(step.label));
    return late ? 'Acts after the deadline' : 'Outside the eligibility conditions';
  }
  return describeCitizen(citizen)[0] ?? journeyWords.circumstance.standard;
}

/** The scenario's source in words, with the round for AI edge cases, as in "AI edge case · Round 2". */
function sourceOf(citizen: Citizen): string {
  const base = journeyWords.sources[citizen.origin] ?? citizen.origin;
  return citizen.round > 1 ? `${base} · ${journeyWords.round(citizen.round)}` : base;
}

/** Builds one row per walked citizen, in journey order, with the first live issue that names them. */
export function journeyRows(cases: { citizen: Citizen; journey: Journey }[], issues: Issue[]): JourneyRow[] {
  return cases.map(({ citizen, journey }) => {
    const region = regionOf(citizen);
    const issue = issues.find((candidate) => candidate.witnessIds.includes(citizen.id));
    return {
      citizen,
      journey,
      ...(region ? { region } : {}),
      regionName: region ? stateNames[region] : journeyWords.circumstance.unknownRegion,
      circumstance: circumstanceOf(citizen, journey),
      source: sourceOf(citizen),
      ...(issue ? { issue } : {}),
    };
  });
}

/** Keeps the rows matching the search (name, ID or circumstance, any case) and the three filters. */
export function filterRows(rows: JourneyRow[], filters: JourneyFilters): JourneyRow[] {
  const query = filters.query.trim().toLowerCase();
  return rows.filter((row) => {
    if (filters.region !== 'all' && row.region !== filters.region) return false;
    if (filters.outcome !== 'all' && row.journey.outcome !== filters.outcome) return false;
    if (filters.source !== 'all' && row.source !== filters.source) return false;
    if (!query) return true;
    return [row.citizen.name, row.citizen.id, row.circumstance].some((text) => text.toLowerCase().includes(query));
  });
}

/** The clause that decided a journey: the one that blocked it or left it unclear; none for one that can claim. */
export function decidingClauseOf(journey: Journey): string | undefined {
  if (journey.outcome === 'blocked') return journey.blockedBy?.clauseId ?? journey.steps.findLast((step) => step.result === 'fail')?.clauseId;
  if (journey.outcome === 'unknown') return journey.unknownCause?.clauseId ?? journey.steps.find((step) => step.result === 'unknown')?.clauseId;
  if (journey.outcome === 'excluded') return journey.steps.findLast((step) => step.result === 'fail')?.clauseId;
  return undefined;
}

/** A clause's text and page in the run's version, when the model holds it. */
export function clauseOf(model: PolicyModel | undefined, clauseId: string): { text: string; page: number } | undefined {
  const clause = model?.clauses.find((candidate) => candidate.id === clauseId);
  return clause ? { text: clause.text, page: clause.page } : undefined;
}
