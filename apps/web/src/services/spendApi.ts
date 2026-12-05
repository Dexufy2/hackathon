import type { Result } from '@civic/core';
import type { Spend } from '@domain/spend';
import { apiGet } from './apiClient';

// Spend route: the app's estimated AI spend so far against its limit, both in US dollars.

/** Reads the AI spend so far and the limit, such as { spentUsd: 0.35, limitUsd: 10 }. */
export function getSpend(): Promise<Result<Spend>> {
  return apiGet<Spend>('/api/spend');
}
