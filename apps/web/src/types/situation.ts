import type { Outcome } from '@civic/core';

// One cell of the Situation Map, as the API sends it (apps/api/src/features/testRuns/situationCells.ts).
// The web never imports the API, so the shape is declared again here and must stay equal to it.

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

/** Picks out one cell of the map, such as the one the officer chose. */
export type SituationKey = Pick<SituationCell, 'income' | 'access'>;
