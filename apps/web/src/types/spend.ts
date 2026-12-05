// The app's AI spend as GET /api/spend answers it (apps/api/src/features/spend/spendRoutes.ts).

/** Estimated AI spend so far against the app's limit, both in US dollars. */
export interface Spend { spentUsd: number; limitUsd: number }
