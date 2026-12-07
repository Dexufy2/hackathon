import {
  confirmedModel,
  describeState,
  findIncomeLimit,
  selectRelevantDomains,
  type DataPack,
  type PolicyModel,
  type PolicyVersion,
  type StateCode,
} from '@civic/core';
import { populationWords } from '@constants/copy';
import type { IncomeLimit } from '@domain/population';
import type { PlaceEvidence } from './populationTypes';

// A place's official DOSM figures, read from the data pack (GET /api/datapack) so the evidence panel can show any place
// the officer points at, chosen or not. PUT /population/public answers with the same figures, but it also saves the
// choice; both work them out with @civic/core's describeState, so they stay equal.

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
  const model = confirmedModel(versions);
  return model ? findIncomeLimit(model) : null;
}

/** Works out every place's figures in the data pack against the policy's income line, keyed by the place's code. */
export function evidenceByPlace(
  pack: DataPack,
  limit: IncomeLimit | null,
  model?: PolicyModel | null,
): Partial<Record<StateCode, PlaceEvidence>> {
  const domains = model ? selectRelevantDomains(model) : undefined;
  return Object.fromEntries(pack.states.map((state) => [state.code, { ...describeState(state, limit, domains), incomeYear: state.incomeYear }]));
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
