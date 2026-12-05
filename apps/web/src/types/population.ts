import type { FactKey, HouseholdRange, RejectedRow, ShareRange, StateCode } from '@civic/core';

// Population answers as the API sends them (apps/api/src/features/population/publicWorkflow.ts and privateWorkflow.ts).
// The web never imports the API, so the shapes are declared again here and must stay equal to it.

/** The confirmed reading's income limit, such as { op: '<=', value: 4670 } for "RM4,670 or less". */
export interface IncomeLimit { op: '<' | '<='; value: number }

/** One picked state's DOSM evidence; null where the data pack has no figure. */
export interface StateEvidence {
  code: StateCode; name: string;
  households: { year: number; count: number } | null;
  shareBelow: ShareRange | null;
  householdsBelow: HouseholdRange | null;
  internetAccessPct: { year: number; value: number } | null;
  sources: string[];
  unknowns: string[];
}

/** PUT /population/public: the income limit used and the evidence of each picked state. */
export interface PublicEvidence { incomeLimit: IncomeLimit | null; states: StateEvidence[] }

/** POST /population/csv: the file's headers, a guessed column mapping and the first rows. */
export interface CsvPreview { headers: string[]; guessedMapping: Record<string, FactKey>; preview: string[][] }

/** PUT /population/private: how many rows became test citizens, the rows refused and blanks per column. */
export interface MappingSummary { rowCount: number; accepted: number; rejected: RejectedRow[]; missingByColumn: Record<string, number> }
