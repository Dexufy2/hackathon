// Feature-local words for the Report step: the pinned bar's way back and summary line, the version line under the
// title, and the one line naming the DOSM tables the report's data comes from (their plain names are plainDatasetNames
// in @constants/copy, shared with Population).

export const reportUiWords = {
  /** The pinned bar's name. */
  barLabel: 'Save the report',
  /** The pinned bar's way back, to the step before the report that has something to show, such as "Back to Results". */
  backTo: (stepName: string) => `Back to ${stepName}`,
  /** The pinned bar's line while the summary is written; the sheet says it at more length. */
  summaryWriting: 'The summary is being written.',
  /** The pinned bar's line while the summary is out of date. */
  summaryOutOfDate: 'The summary is out of date.',
  /** The line under the report's title: which version the report covers, and why that one. */
  coversVersion: (version: number) => `Covers policy version ${version}, the latest confirmed reading`,
  /** One line naming every DOSM table behind the test, in place of one "Data source: DOSM table …" line each. */
  dosmSources: (names: string[]) => `Data from the Department of Statistics Malaysia (DOSM): ${names.join('; ')}.`,
} as const;
