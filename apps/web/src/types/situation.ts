import type { SituationCell } from '@civic/core';

export type { AccessLevel, IncomeLevel, SituationCell } from '@civic/core';

/** Picks out one cell of the map, such as the one the officer chose. */
export type SituationKey = Pick<SituationCell, 'income' | 'access'>;
