import { createContext, useContext } from 'react';
import type { Outcome, ReportLanguage } from '@civic/core';
import {
  assumedCoverageWords, assumedCoverageWordsMs, outcomeWords, outcomeWordsMs, plainDatasetNames, populationImpactCardWords,
  populationImpactWordsMs, reportWords, reportWordsMs,
  type AssumedCoverageWords, type PopulationImpactWords, type ReportWords,
} from '@constants/copy';
import { reportUiWords, reportUiWordsMs, type ReportUiWords } from './reportCopy';
import { formatWhen, readableCell, readableListLines, readableReportText } from './reportFormat';
import { toMalay } from './reportTranslate';

// The language the impact report is shown in, English or Bahasa Malaysia, and everything that changes with it: the
// screen's words, how the API's English section text reads, the outcome words and the population card's words. The
// report's numbers never change with it: the API sends the same sections in both languages (only the AI summary
// differs), and the Bahasa Malaysia readers below keep every figure they are given. English reads exactly as before.

export interface ReportLanguagePack {
  language: ReportLanguage;
  words: ReportWords;
  ui: ReportUiWords;
  outcomes: Record<Outcome, string>;
  population: PopulationImpactWords;
  assumed: AssumedCoverageWords;
  /** The AI notice above the sheet, by its key in aiNoticeWords. */
  aiNotice: 'notice' | 'noticeMs';
  /** A section heading. */
  title: (title: string) => string;
  /** A paragraph of a section body. */
  text: (text: string) => string;
  /** A section's list lines, with the DOSM tables folded into one line. */
  list: (list: readonly string[]) => string[];
  /** A table cell or column name. */
  cell: (text: string) => string;
  /** An ISO time as "6 Dec 2026, 14:02", the month named in the report's language. */
  when: (iso: string | undefined) => string | undefined;
}

/** Reads the API's text the way every other step does, then puts it in Bahasa Malaysia. */
function malayText(text: string): string {
  return toMalay(plainDatasetNames(text));
}

const PACKS: Record<ReportLanguage, ReportLanguagePack> = {
  en: {
    language: 'en', words: reportWords, ui: reportUiWords, outcomes: outcomeWords, population: populationImpactCardWords,
    assumed: assumedCoverageWords, aiNotice: 'notice',
    title: (title) => title, text: readableReportText, list: (list) => readableListLines(list), cell: readableCell, when: formatWhen,
  },
  ms: {
    language: 'ms', words: reportWordsMs, ui: reportUiWordsMs, outcomes: outcomeWordsMs, population: populationImpactWordsMs,
    assumed: assumedCoverageWordsMs, aiNotice: 'noticeMs',
    title: toMalay, text: malayText, list: (list) => readableListLines(list, malayText, reportUiWordsMs.dosmSources),
    cell: (text) => toMalay(readableCell(text)),
    when: (iso) => {
      const when = formatWhen(iso);
      return when === undefined ? undefined : toMalay(when);
    },
  },
};

/** Gives the words and readers for one report language. */
export function reportLanguagePack(language: ReportLanguage): ReportLanguagePack {
  return PACKS[language];
}

/** Reads the report's language from the Report step's address: "?lang=ms" is Bahasa Malaysia, anything else English. */
export function languageFromParam(value: string | null): ReportLanguage {
  return value === 'ms' ? 'ms' : 'en';
}

/** The report language the Report screen is showing; English outside one. */
export const ReportLanguageContext = createContext<ReportLanguagePack>(PACKS.en);

/** Gives the words and readers of the report language on screen. */
export function useReportLanguage(): ReportLanguagePack {
  return useContext(ReportLanguageContext);
}
