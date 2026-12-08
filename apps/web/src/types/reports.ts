import type { ImpactDelta, PopulationImpact } from '@civic/core';

// The impact report as GET /report answers it (apps/api/src/features/reports/reportWorkflow.ts and reportSections.ts).
// The web never imports the API, so the shapes are declared again here and must stay equal to it.

/** A table in a report section: column names and rows of text. */
export interface ReportTable { columns: string[]; rows: string[][] }

/** One of the nine sections; aiWritten marks text the AI wrote. */
export interface ReportSection { title: string; aiWritten: boolean; body: string; list?: string[]; table?: ReportTable }

/** The report built live from the project; writtenAt once the summary exists, stale when the results changed since. */
export interface Report {
  sections: ReportSection[];
  writtenAt?: string;
  stale: boolean;
  populationImpact?: PopulationImpact;
  impactDelta?: ImpactDelta;
}
