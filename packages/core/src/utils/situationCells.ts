import type { Citizen } from '../types/citizen.js';
import type { Journey, Outcome } from '../types/journey.js';
import type { PolicyModel } from '../types/policy.js';
import { levelOf } from './coverage.js';

// The Situation Map: 12 cells, income band (below, at, above the limit) by access (app, counter only, none,
// unknown). Each cell counts the tested citizens in it and keeps the worst outcome any of them met.

/** Where a household's income sits against the policy's income line. */
export type IncomeLevel = 'below' | 'at' | 'above';

/** How a household can act: the app, a counter only, neither, or not known. */
export type AccessLevel = 'app' | 'counter_only' | 'none' | 'unknown';

/** The tested citizens in one income-by-access situation, with the worst outcome any of them met (null when empty). */
export interface SituationCell {
  income: IncomeLevel;
  access: AccessLevel;
  count: number;
  worst: Outcome | null;
  citizenIds: string[];
}

const INCOME_LEVELS: IncomeLevel[] = ['below', 'at', 'above'];
const ACCESS_LEVELS: AccessLevel[] = ['app', 'counter_only', 'none', 'unknown'];
const OUTCOME_RANK: Record<Outcome, number> = { blocked: 3, unknown: 2, excluded: 1, route_open: 0 };

/** Places a citizen's access: the app if they can use it, else by the counter; unknown when an unknown fact decides it. */
function accessOf(model: PolicyModel, citizen: Citizen): AccessLevel {
  const app = levelOf('appAccess', model, citizen);
  if (app === 'usable') return 'app';
  const counter = levelOf('counterReachable', model, citizen);
  if (app !== 'not_usable' || counter === null) return 'unknown';
  return counter === 'true' ? 'counter_only' : 'none';
}

/** Keeps the worse of a cell's outcome so far and a new one. */
function worseOf(current: Outcome | null, next: Outcome): Outcome {
  return current !== null && OUTCOME_RANK[current] >= OUTCOME_RANK[next] ? current : next;
}

/** Builds the 12 empty cells, income band first, then access. */
function emptyCells(): SituationCell[] {
  return INCOME_LEVELS.flatMap((income) => ACCESS_LEVELS.map((access) => ({ income, access, count: 0, worst: null, citizenIds: [] })));
}

/** Sorts tested citizens into the 12 cells, in suite order; a citizen with no journey or no income band is left out. */
export function situationCells(model: PolicyModel, citizens: Citizen[], journeys: Journey[]): SituationCell[] {
  const cells = emptyCells();
  const outcomes = new Map(journeys.map((journey) => [journey.citizenId, journey.outcome]));
  for (const citizen of citizens) {
    const outcome = outcomes.get(citizen.id);
    const income = levelOf('incomeBand', model, citizen);
    const cell = cells.find((candidate) => candidate.income === income && candidate.access === accessOf(model, citizen));
    if (!outcome || !cell) continue;
    cell.count += 1;
    cell.citizenIds.push(citizen.id);
    cell.worst = worseOf(cell.worst, outcome);
  }
  return cells;
}
