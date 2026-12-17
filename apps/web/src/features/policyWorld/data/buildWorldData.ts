import {
  STATE_NAMES, levelOf, readableJourneyStep, runJourney, splitEligibility,
  type Citizen, type Journey, type Outcome as EngineOutcome, type PolicyVersion as SavedVersion, type ProjectResponse,
  type PolicyModel, type StateCode,
} from '@civic/core';
import type { Change, CitizenJourney, Outcome, PolicyVersion, WorldCitizen, WorldData } from '../types';
import { namesForIds } from './displayName';
import { amountInClause, categoryNames, journeySteps } from './journeySteps';

// Builds Policy World's people from a project with no AI call: every citizen of the saved test suite is walked through
// the first tested version (original) and the latest confirmed version (amended) by the rules engine, the same replay
// the Refine step's retest makes. Each person keeps the clause and the engine's own sentence that decided them, and
// their whole journey under each version with the aid amount the policy states.

/** The parts of a project the world is built from; the API's project answer fits it. */
export type WorldSource = Pick<ProjectResponse, 'id' | 'name' | 'versions' | 'suite'> & { runs: { version: number }[] };

/** The most people the world shows; every newly helped and newly blocked person is kept even past it. */
export const CITIZEN_CAP = 200;
export const UNKNOWN_DISTRICT = 'Unknown area';

type Totals = WorldData['totals'][PolicyVersion];
type Reason = WorldCitizen['reason'][PolicyVersion];

const OUTCOMES: Record<EngineOutcome, Outcome> = {
  route_open: 'eligible', blocked: 'blocked', unknown: 'unclear', excluded: 'not_covered',
};
const MUST_KEEP: readonly Change[] = ['newly_helped', 'newly_blocked'];

/** Picks the original (first tested) and amended (latest confirmed after it) versions; null when nothing was tested. */
export function pickVersions(source: WorldSource): { original: SavedVersion; amended: SavedVersion | null } | null {
  const confirmed = source.versions.filter((version) => version.confirmedAt).sort((a, b) => a.number - b.number);
  const tested = source.runs.map((run) => run.version);
  const firstTested = tested.length > 0 ? Math.min(...tested) : undefined;
  const original = confirmed.find((version) => version.number === firstTested) ?? confirmed[0];
  if (!original) return null;
  const latest = confirmed.filter((version) => version.number > original.number).at(-1);
  return { original, amended: latest ?? null };
}

/** Says how a person's outcome moved; only eligible counts as helped. */
export function changeOf(original: Outcome, amended: Outcome): Change {
  const before = original === 'eligible';
  const after = amended === 'eligible';
  if (before && after) return 'same_helped';
  if (!before && after) return 'newly_helped';
  if (before && (amended === 'blocked' || amended === 'not_covered')) return 'newly_blocked';
  if (!before && original === amended) return 'same_blocked';
  return 'changed_other';
}

/** The step that decided a journey: the failing or open step, or, for someone who can claim, the first step passed. */
function decidingStep(journey: Journey): Journey['steps'][number] | undefined {
  const withClause = journey.steps.filter((step) => step.clauseId !== undefined);
  if (journey.outcome === 'route_open') return withClause.find((step) => step.result === 'pass');
  if (journey.outcome === 'unknown') return withClause.find((step) => step.result === 'unknown');
  const blocking = journey.blockedBy && withClause.find((step) => step.result === 'fail' && step.ruleId === journey.blockedBy?.ruleId);
  return blocking || withClause.find((step) => step.result === 'fail');
}

/**
 * The clause and the engine's plain sentence that decided a journey; null when no step names one. With focusClause,
 * that clause's step is told instead when the journey has one, so a changed outcome is explained by the same clause
 * on both sides (the clause that blocked someone before is the clause that lets them through now). Clauses, not rule
 * ids, are matched: a new version may number its rules afresh.
 */
export function reasonOf(journey: Journey, focusClause?: string): Reason {
  const focused = focusClause === undefined ? undefined : journey.steps.find((step) => step.clauseId === focusClause);
  const step = focused ?? decidingStep(journey);
  if (!step) return null;
  const clauseRef = focused?.clauseId ?? journey.blockedBy?.clauseId ?? journey.unknownCause?.clauseId ?? step.clauseId ?? null;
  return { clauseRef, text: readableJourneyStep(step).detail };
}

/** The clause whose step tells why someone's outcome changed: the one that held back the side that was not eligible. */
function focusClauseOf(before: Journey, after: Journey): { before?: string; after?: string } {
  if (before.outcome === after.outcome) return {};
  if (after.outcome === 'route_open') return { after: decidingStep(before)?.clauseId };
  if (before.outcome === 'route_open') return { before: decidingStep(after)?.clauseId };
  return {};
}

/** A citizen's facts as plain values, plus the full state name and, where the policy has an income limit, the band. */
function traitsOf(citizen: Citizen, version: SavedVersion, gender: string): WorldCitizen['traits'] {
  const traits: WorldCitizen['traits'] = Object.fromEntries(citizen.facts.map((fact) => [fact.key, fact.value]));
  traits.gender = gender;
  const state = traits.state;
  if (typeof state === 'string' && Object.hasOwn(STATE_NAMES, state)) traits.stateName = STATE_NAMES[state as StateCode];
  const band = levelOf('incomeBand', version.model, citizen);
  if (band !== null) traits.incomeBand = band;
  return traits;
}

function place(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const label = value.trim();
  return label && label.toLowerCase() !== 'unknown' ? label : undefined;
}

/** Uses geographic facts supplied by the source, including extra fields on older project exports. */
function districtOf(citizen: Citizen): string {
  const facts = Object.fromEntries(citizen.facts.map((fact) => [fact.key, fact.value]));
  const state = place(facts.state);
  const stateName = state && Object.hasOwn(STATE_NAMES, state) ? STATE_NAMES[state as StateCode] : state;
  const labels = [place(facts.areaName) ?? place(facts.area), place(facts.district), stateName, place(facts.stratum)];
  return [...new Set(labels.filter(Boolean))].join(' · ') || UNKNOWN_DISTRICT;
}

/** A person's age when the facts give a number; null otherwise. */
function ageOf(citizen: Citizen): number | null {
  const age = citizen.facts.find((fact) => fact.key === 'age')?.value;
  return typeof age === 'number' && Number.isFinite(age) ? age : null;
}

/** Counts each outcome among everyone tested. */
function countOutcomes(outcomes: Outcome[]): Totals {
  const totals: Totals = { eligible: 0, blocked: 0, unclear: 0, notCovered: 0 };
  for (const outcome of outcomes) {
    if (outcome === 'not_covered') totals.notCovered += 1;
    else totals[outcome] += 1;
  }
  return totals;
}

interface Walked {
  citizen: Citizen; outcome: Record<PolicyVersion, Outcome>; reason: WorldCitizen['reason']; change: Change;
  journey: Record<PolicyVersion, CitizenJourney>;
}

/**
 * Keeps all newly helped and newly blocked people. Fills remaining slots with district representatives
 * and an even spread of the rest, returning everyone in suite order.
 */
export function capCitizens<T extends { change: Change; district?: string }>(people: T[], cap: number): T[] {
  if (people.length <= cap) return people;
  const kept = new Set(people.filter((person) => MUST_KEEP.includes(person.change)));
  const districts = new Set([...kept].map((person) => person.district));
  for (const person of people) {
    if (kept.size >= cap) break;
    if (!person.district || districts.has(person.district)) continue;
    kept.add(person);
    districts.add(person.district);
  }
  const rest = people.filter((person) => !kept.has(person));
  const room = Math.max(0, cap - kept.size);
  for (let slot = 0; slot < room; slot += 1) kept.add(rest[Math.floor((slot * rest.length) / room)]!);
  return people.filter((person) => kept.has(person));
}

type BenefitReader = (journey: Journey) => number | null;
const MONEY = /\bRM\s*(\d[\d,]*(?:\.\d+)?)/gi;
const VARIABLE_AWARD = /^\s*(?:[–—-]|to\b|or\b|\/\s*l\b|per\s+litre\b|(?:per|for each)\s+child\b)/i;
const RANGE_START = /\bRM\s*[\d,.]+\s*(?:[–—-]|to|or)\s*$/i;

/** Find a fixed award without borrowing another occurrence in the same clause. */
function fixedAward(text: string): number | null {
  const awards = new Set<number>();
  for (const match of text.matchAll(MONEY)) {
    const end = match.index + match[0].length;
    const isolated = text.slice(0, match.index).replace(MONEY, '$1') + match[0] + text.slice(end).replace(MONEY, '$1');
    const amount = amountInClause(isolated);
    if (amount === null) continue;
    if (VARIABLE_AWARD.test(text.slice(end)) || RANGE_START.test(text.slice(0, match.index))) return null;
    awards.add(amount);
  }
  return awards.size === 1 ? [...awards][0]! : null;
}

function startsCategory(line: string, name: string): boolean {
  const label = line.trimStart().toLowerCase();
  const prefix = name.toLowerCase();
  return label.startsWith(prefix) && !/^\w/.test(label.slice(prefix.length));
}

/** Read fixed annual payouts from SKAS and STR table rows. Amount ranges and SARA credit are separate. */
function annualTableAwards(text: string, names: string[], allNames: string[]): number[] {
  const heading = /(?:total\s+annual\s+entitlement[^\n]*|annual\s+benefit)\s*\n/i.exec(text);
  if (!heading) return [];
  const rows = text.slice(heading.index + heading[0].length)
    .split(/\n(?=STR Cash\s+Aid\b|SARA Credit\b)/i)
    .flatMap((section) => {
      const groups: string[][] = [];
      for (const line of section.replace(/^STR Cash\s+Aid\s+/i, '').split('\n')) {
        if (allNames.some((name) => startsCategory(line, name))) groups.push([line]);
        else groups.at(-1)?.push(line);
      }
      return groups;
    });
  return rows.filter(([first]) => names.some((name) => startsCategory(first ?? '', name)))
    .flatMap((row) => row.flatMap((line, index) => {
      const payout = /\bRM\s*([\d,]+(?:\.\d+)?)\s*(per year)?\s*$/i.exec(line);
      if (!payout) return [];
      const preceding = [...row.slice(0, index), line.slice(0, payout.index)].join(' ');
      const thresholds = [...preceding.matchAll(/\bRM\s*[\d,]+\s+(?:and|or) below\b/gi)].length;
      const earlierAmounts = [...preceding.matchAll(MONEY)].length;
      return earlierAmounts === thresholds && (payout[2] || thresholds > 0)
        ? [Number(payout[1]!.replace(/,/g, ''))] : [];
    }));
}

function benefitReader(model: PolicyModel): BenefitReader {
  const { categories, required } = splitEligibility(model.rules);
  const candidates = categories.length ? categories : required;
  const allNames = candidates.flatMap((rule) => categoryNames(rule.category));
  const awards = new Map(candidates.map((rule) => {
    const own = model.clauses.find((clause) => clause.id === rule.clauseId)?.text;
    const names = categoryNames(rule.category);
    const sameGroup = candidates.filter((candidate) => candidate.clauseId === rule.clauseId)
      .every((candidate) => candidate.quote === rule.quote);
    const matching = new Set(model.clauses.flatMap((clause) => annualTableAwards(clause.text, names, allNames)));
    const normalizedQuote = rule.quote.replace(/\s+/g, ' ').trim();
    const evidence = own && sameGroup ? own
      : normalizedQuote && own?.replace(/\s+/g, ' ').includes(normalizedQuote) ? normalizedQuote : '';
    const explicit = fixedAward(evidence);
    if (explicit !== null) matching.add(explicit);
    return [rule.id, matching.size === 1 ? [...matching][0]! : null] as const;
  }));
  const hasAward = [...awards.values()].some((award) => award !== null);
  return (journey) => {
    if (journey.outcome === 'unknown') return null;
    if (journey.outcome !== 'route_open') return hasAward ? 0 : null;
    const applicable = new Set(journey.steps.flatMap((step) => {
      const award = step.ruleId && step.result === 'pass' ? awards.get(step.ruleId) : null;
      return award == null ? [] : [award];
    }));
    return applicable.size === 1 ? [...applicable][0]! : null;
  };
}

/** Walks one citizen through both versions; with no amendment, both sides are the original. */
function walk(citizen: Citizen, original: SavedVersion, amended: SavedVersion, originalBenefit: BenefitReader, amendedBenefit: BenefitReader): Walked {
  const before = runJourney(original.model, original.number, citizen);
  const after = amended === original ? before : runJourney(amended.model, amended.number, citizen);
  const outcome = { original: OUTCOMES[before.outcome], amended: OUTCOMES[after.outcome] };
  const focus = focusClauseOf(before, after);
  const reason = { original: reasonOf(before, focus.before), amended: reasonOf(after, focus.after) };
  const journey = {
    original: { steps: journeySteps(original.model, before), outcome: outcome.original, benefitRm: originalBenefit(before) },
    amended: { steps: journeySteps(amended.model, after), outcome: outcome.amended, benefitRm: amendedBenefit(after) },
  };
  return { citizen, outcome, reason, change: changeOf(outcome.original, outcome.amended), journey };
}

/** Builds the world of a project: an empty one when no version was tested yet. */
export function buildWorldData(source: WorldSource): WorldData {
  const versions = pickVersions(source);
  const empty: Totals = { eligible: 0, blocked: 0, unclear: 0, notCovered: 0 };
  const base = { projectId: source.id, policyTitle: source.name };
  if (!versions) return { ...base, hasAmendment: false, citizens: [], totals: { original: empty, amended: { ...empty } }, districts: [] };
  const original = versions.original;
  const amended = versions.amended ?? original;
  const originalBenefit = benefitReader(original.model);
  const amendedBenefit = amended === original ? originalBenefit : benefitReader(amended.model);
  const walked = source.suite.map((citizen) => ({
    ...walk(citizen, original, amended, originalBenefit, amendedBenefit), district: districtOf(citizen),
  }));
  const shown = capCitizens(walked, CITIZEN_CAP);
  const names = namesForIds(shown.map(({ citizen }) => citizen.id));
  const citizens = shown.map(({ citizen, outcome, reason, change, journey, district }): WorldCitizen => {
    const name = names.get(citizen.id)!;
    return {
      id: citizen.id, displayName: name.name, age: ageOf(citizen), district,
      traits: traitsOf(citizen, amended, name.gender), outcome, reason, change, journey,
    };
  });
  return {
    ...base,
    hasAmendment: versions.amended !== null,
    citizens,
    totals: {
      original: countOutcomes(walked.map((person) => person.outcome.original)),
      amended: countOutcomes(walked.map((person) => person.outcome.amended)),
    },
    districts: [...new Set(citizens.map((citizen) => citizen.district))].sort(),
  };
}
