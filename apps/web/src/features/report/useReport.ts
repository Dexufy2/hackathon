import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReportLanguage, Result } from '@civic/core';
import { apiErrorWords } from '@constants/copy';
import type { Report } from '@domain/reports';
import { getReport } from '@services/reportApi';

// The project's report as the API builds it now. A refresh keeps the report on screen until the new copy arrives, and
// a failed refresh keeps it too; the error only matters while there is no report to show. Answers older than the
// latest request are dropped, so a slow read never overwrites a newer one. An answer without a list of sections reads
// as an error the officer can retry, never as a crash. Each language keeps its own answer, because the summary differs:
// switching language never shows the other language's summary, and switching back shows the one already read at once
// while it is read again.

export interface ReportState {
  report: Report | null;
  error: string | null;
  refresh: () => Promise<void>;
}

interface Answer { report: Report | null; error: string | null }

const NO_ANSWER: Answer = { report: null, error: null };

/** Reads the project's report in a language when enabled (Report is unlocked), and again on refresh. */
export function useReport(projectId: string, enabled: boolean, language: ReportLanguage = 'en'): ReportState {
  const [answers, setAnswers] = useState<Partial<Record<ReportLanguage, Answer>>>({});
  const latestRequest = useRef(0);

  const load = useCallback(async (id: string, lang: ReportLanguage): Promise<void> => {
    latestRequest.current += 1;
    const request = latestRequest.current;
    const result = await getReport(id, lang);
    if (request === latestRequest.current) {
      setAnswers((previous) => ({ ...previous, [lang]: nextAnswer(previous[lang] ?? NO_ANSWER, result) }));
    }
  }, []);

  useEffect(() => {
    if (enabled) void load(projectId, language);
  }, [enabled, projectId, language, load]);

  const refresh = useCallback(() => load(projectId, language), [load, projectId, language]);
  const answer = answers[language] ?? NO_ANSWER;
  return { report: answer.report, error: answer.error, refresh };
}

/** Takes up a new report, or keeps the one already shown and notes the error when the read failed or wasn't a report. */
function nextAnswer(previous: Answer, result: Result<Report>): Answer {
  if (!result.ok) return { report: previous.report, error: result.error };
  if (!looksLikeReport(result.data)) return { report: previous.report, error: apiErrorWords.badResponse };
  return { report: result.data, error: null };
}

/** Checks an answer has the report's shape: a list of sections. */
function looksLikeReport(value: unknown): value is Report {
  return typeof value === 'object' && value !== null && Array.isArray((value as Partial<Report>).sections);
}
