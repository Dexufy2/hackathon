import type { WordsLike } from '@constants/copy';

// Feature-local words for the Report step: the pinned bar's way back and summary line, the version line under the
// title, and the one line naming the DOSM tables the report's data comes from (their plain names are plainDatasetNames
// in @constants/copy, shared with Population). reportUiWordsMs below says the same in Bahasa Malaysia.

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
export type ReportUiWords = WordsLike<typeof reportUiWords>;

/** The steps the report's way back may name, in Bahasa Malaysia, by their English names. */
const BACK_STEP_NAMES_MS: Readonly<Record<string, string>> = { Test: 'Ujian', Issues: 'Isu', Results: 'Keputusan' };

/** The same words on the Bahasa Malaysia report. */
export const reportUiWordsMs: ReportUiWords = {
  barLabel: 'Simpan laporan',
  backTo: (stepName: string) => `Kembali ke ${BACK_STEP_NAMES_MS[stepName] ?? stepName}`,
  summaryWriting: 'Ringkasan sedang ditulis.',
  summaryOutOfDate: 'Ringkasan tidak terkini.',
  coversVersion: (version: number) => `Merangkumi dasar versi ${version}, bacaan terkini yang disahkan`,
  dosmSources: (names: string[]) => `Data daripada Jabatan Perangkaan Malaysia (DOSM): ${names.join('; ')}.`,
};
