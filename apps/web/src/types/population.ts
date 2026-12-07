import type { FactKey, IncomeLimit, PolicyDomain, RejectedRow, StateEvidence } from '@civic/core';

// Population answers as the API sends them (apps/api/src/features/population/publicWorkflow.ts and privateWorkflow.ts).
// The web never imports the API, so the answer shapes are declared again here and must stay equal to it. A state's
// evidence and the income limit come from @civic/core, which works them out for both.

export type { IncomeLimit, PolicyDomain, StateEvidence, StateIndicator } from '@civic/core';

/** PUT /population/public: the income limit used and the evidence of each picked state. */
export interface PublicEvidence {
  incomeLimit: IncomeLimit | null;
  states: StateEvidence[];
  relevantDomains?: PolicyDomain[];
}

/** POST /population/csv: the file's headers, a guessed column mapping and the first rows. */
export interface CsvPreview { headers: string[]; guessedMapping: Record<string, FactKey>; preview: string[][] }

/** POST /population/private/check and PUT /population/private: how many rows become test citizens, the rows refused and
 * the blanks per column. */
export interface MappingSummary { rowCount: number; accepted: number; rejected: RejectedRow[]; missingByColumn: Record<string, number> }
