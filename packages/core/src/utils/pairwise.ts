import type { FactorKey } from '../types/coverage.js';

// A greedy all-pairs generator, written by hand (see the Task 5 brief for why no library).
// While some pair of levels is still uncovered: start a row with the first uncovered pair, fill every
// other factor in the given order with the level that covers the most still-uncovered pairs with the
// levels already in the row (ties go to the earlier level), then strike off every pair the row covers.
// Fully deterministic: no randomness anywhere.

export interface PairwiseFactor { key: FactorKey; levels: readonly string[] }

interface Pair { i: number; a: string; j: number; b: string }        // level a of factor i with level b of factor j
interface Slot { i: number; levels: readonly string[] }               // a factor and its position
type Row = (string | undefined)[];
interface Draft { uncovered: Map<string, Pair>; row: Row }            // a row being built, and the pairs still to cover

/** Names a pair of levels; the lower factor index always comes first, so either order gives the same name. */
function pairKey({ i, a, j, b }: Pair): string {
  return JSON.stringify(i < j ? [i, a, j, b] : [j, b, i, a]);
}

/** Pairs every level of one factor with every level of another. */
function pairsBetween(first: Slot, second: Slot): Pair[] {
  return first.levels.flatMap(a => second.levels.map(b => ({ i: first.i, a, j: second.i, b })));
}

/** Lists every pair of levels across two different factors, in factor order then level order. */
function listPairs(factors: readonly PairwiseFactor[]): Pair[] {
  const slots = factors.map((factor, i) => ({ i, levels: factor.levels }));
  return slots.flatMap((first, n) => slots.slice(n + 1).flatMap(second => pairsBetween(first, second)));
}

/** Counts the still-uncovered pairs that one level of factor k would cover with the levels already in the row. */
function countNewPairs(draft: Draft, k: number, level: string): number {
  return draft.row.filter((placed, g) =>
    placed !== undefined && draft.uncovered.has(pairKey({ i: g, a: placed, j: k, b: level }))).length;
}

/** Picks the level of factor k that covers the most uncovered pairs; ties go to the earlier level. */
function pickLevel(draft: Draft, k: number, levels: readonly string[]): string | undefined {
  let best: string | undefined;
  let bestCount = -1;
  for (const level of levels) {
    const count = countNewPairs(draft, k, level);
    if (count > bestCount) {
      best = level;
      bestCount = count;
    }
  }
  return best;
}

/** Gives the first still-uncovered pair, in the order the pairs were listed. */
function firstUncovered(uncovered: Map<string, Pair>): Pair | undefined {
  return uncovered.values().next().value;
}

/** Builds one row: the starting pair, then every other factor in the given order. */
function buildRow(factors: readonly PairwiseFactor[], uncovered: Map<string, Pair>, start: Pair): Row {
  const draft: Draft = { uncovered, row: factors.map(() => undefined) };
  draft.row[start.i] = start.a;
  draft.row[start.j] = start.b;
  factors.forEach((factor, k) => {
    if (draft.row[k] === undefined) draft.row[k] = pickLevel(draft, k, factor.levels);
  });
  return draft.row;
}

/** Strikes off every uncovered pair that the row covers. */
function strikeCovered(uncovered: Map<string, Pair>, row: Row): void {
  for (const [key, pair] of uncovered) {
    if (row[pair.i] === pair.a && row[pair.j] === pair.b) uncovered.delete(key);
  }
}

/** Turns a row of levels into a record keyed by factor. Rows hold only the given factors' keys. */
function toRecord(factors: readonly PairwiseFactor[], row: Row): Record<FactorKey, string> {
  return Object.fromEntries(factors.map((factor, k) => [factor.key, row[k]])) as Record<FactorKey, string>;
}

/** Gives one row per level when there is only one factor, since there are no pairs to cover. */
function singleFactorRows(factors: readonly PairwiseFactor[]): Record<FactorKey, string>[] {
  return factors.flatMap(factor => factor.levels.map(level => toRecord(factors, [level])));
}

/** Builds a small set of rows in which every pair of levels from two different factors appears at least once. */
export function generatePairwise(factors: readonly PairwiseFactor[]): Record<FactorKey, string>[] {
  const used = factors.filter(factor => factor.levels.length > 0);
  if (used.length === 1) return singleFactorRows(used);
  const uncovered = new Map(listPairs(used).map(pair => [pairKey(pair), pair]));
  const rows: Row[] = [];
  for (let start = firstUncovered(uncovered); start; start = firstUncovered(uncovered)) {
    const row = buildRow(used, uncovered, start);
    strikeCovered(uncovered, row);
    rows.push(row);
  }
  return rows.map(row => toRecord(used, row));
}
