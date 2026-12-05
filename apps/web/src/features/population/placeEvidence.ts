import { estimateHouseholds, estimateShareBelow, type DataPack, type PolicyVersion, type StateCode, type StateData } from '@civic/core';
import { populationWords } from '@constants/copy';
import type { IncomeLimit } from '@domain/population';
import type { PlaceEvidence } from './populationTypes';

// A place's official DOSM figures, read from the data pack (GET /api/datapack) so the evidence panel can show any place
// the officer points at, chosen or not. PUT /population/public answers with the same figures, but it also saves the
// choice, so this mirrors the API's publicWorkflow.ts (findIncomeLimit, describeState) and must stay equal to it.

export type FigureKind = 'income' | 'households' | 'internet';

/** A figure's source in plain words, with the catalogue's address and year when the data pack gives them. */
export interface FigureSource {
  name: string;
  url: string | null;
  year: number | null;
}

// Which DOSM catalogue each figure comes from, found by a word in the source's address.
const CATALOGUE_WORDS: Record<FigureKind, string> = { income: 'percentile', households: 'hh_profile', internet: 'internet' };
const SOURCE_PATTERN = /^(\S+)(?:\s+\((\d{4})\))?$/;

/** Finds the income line of the latest confirmed reading, such as { op: '<', value: 4670 }, or null when it sets none. */
export function incomeLimitOf(versions: readonly PolicyVersion[]): IncomeLimit | null {
  const confirmed = versions.filter((candidate) => candidate.confirmedAt).at(-1);
  if (!confirmed) return null;
  // A model is never missing its rules once the API has checked it, but a screen must not fail over a partial one.
  const rules = confirmed.model.rules ?? [];
  const conditions = rules.flatMap((rule) => (rule.kind === 'eligibility' ? rule.conditions : []));
  for (const condition of conditions) {
    if (condition.field === 'householdIncome' && (condition.op === '<' || condition.op === '<=')) return { op: condition.op, value: condition.value };
  }
  return null;
}

/** Describes one place: its households, the share under the income line, internet access, sources and what is unknown. */
function evidenceOf(state: StateData, limit: IncomeLimit | null): PlaceEvidence {
  const { appUse, counterDistance, noIncomeLimit } = populationWords.unknowns;
  const shareBelow = limit ? estimateShareBelow(state.incomePercentiles, limit.value, limit.op) : null;
  return {
    code: state.code,
    name: state.name,
    households: state.households ?? null,
    shareBelow,
    householdsBelow: shareBelow ? estimateHouseholds(state, shareBelow) : null,
    internetAccessPct: state.internetAccessPct ?? null,
    sources: state.sources,
    unknowns: limit ? [appUse, counterDistance] : [appUse, counterDistance, noIncomeLimit],
    incomeYear: state.incomeYear,
  };
}

/** Works out every place's figures in the data pack against the policy's income line, keyed by the place's code. */
export function evidenceByPlace(pack: DataPack, limit: IncomeLimit | null): Partial<Record<StateCode, PlaceEvidence>> {
  return Object.fromEntries(pack.states.map((state) => [state.code, evidenceOf(state, limit)]));
}

/** Finds the source of one kind of figure among a place's sources, named in plain words; null when none matches. */
export function figureSource(sources: readonly string[], kind: FigureKind): FigureSource | null {
  const source = sources.find((candidate) => candidate.includes(CATALOGUE_WORDS[kind]));
  if (!source) return null;
  const match = SOURCE_PATTERN.exec(source.trim());
  const url = match?.[1]?.startsWith('https://') ? match[1] : null;
  const year = match?.[2] ? Number(match[2]) : null;
  return { name: populationWords.sourceNames[kind], url, year };
}
