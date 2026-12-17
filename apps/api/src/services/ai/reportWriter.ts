import { z } from 'zod';
import { fail, ok, type AiCall, type ImpactDelta, type PopulationImpact, type ReportLanguage, type Result } from '@civic/core';
import { withThousandsCommas } from '../../utils/numberText.js';
import { callForJson } from '../bedrockService.js';
import { screenWithGuardrail } from '../guardrailService.js';
import { REPORT_WRITER_MALAY_RULE, REPORT_WRITER_SYSTEM } from './prompts.js';

// The AI Report Writer: writes the impact report's summary and recommendations from facts code has already built from
// the project. It sees counts, issue titles, clause ids, version numbers and intents, data source names, sign-off lines
// and the limits list: never a citizen's name, story, raw facts or row, and never the officer's own notes. Every other
// part of the report is built by code, and every number the AI writes must be one of the facts' numbers.

export interface ReportStateIndicator {
  state: string;
  domain: string;
  label: string;
  value: string;
  year: number;
  source: string;
}

export interface ReportFacts {
  versions: { number: number; confirmed: boolean; changes: string[]; clausesChanged: string[] }[];
  evidence: { version: number; citizensTested: number; outcomes: Record<string, number> } | null;
  coverage: { situations: number; tested: number; notTested: number; couldNotMeasure: number } | null;
  clausesNotTested: string[];
  issues: { id: string; title: string; clauseId: string; severity: string; status: string; peopleAffected: number }[];
  /** gotWorse: what one retest made worse, from the same shared fact as the Results screen. */
  retests: { change: string; counts: Record<string, number>; newIssues: number; gotWorse: RetestWorse }[];
  dataSources: string[];
  approvals: string[];
  limits: string[];
  stateIndicators?: ReportStateIndicator[];
  populationImpact?: PopulationImpact;
  impactDelta?: ImpactDelta;
}
// What one retest made worse: issues hit by more people or back, test citizens who lost their claim, and modelled households.
export interface RetestWorse {
  issues: string[];
  citizensWhoLostTheirClaim: number;
  moreBlockedHouseholds: number;
  fewerEligibleHouseholds: number;
}
export interface ReportText { summary: string; recommendations: string[] }
type SpendLog = (call: AiCall) => void;

const NO_SUMMARY = "The AI didn't write a summary. Please try again.";
const DIGITS = /\d+/g;
const ISSUE_ID = /CZ-\d+/g;
const CRITICAL_WORD = /\b(?:critical|kritikal)\b/gi;
const SENTENCE_END = /(?<=[.!?;])\s+/;

// The closing request, in the language the officer picked on the Report step. The facts stay in English either way: they
// are code-built, and every number in them is the number the report shows.
const ASK: Record<ReportLanguage, string> = {
  en: 'Write the summary and recommendations in formal English, using only numbers present in the facts.',
  ms: 'Write the summary and recommendations in formal Malaysian government Bahasa Malaysia, using only numbers present in the facts.',
};
// The system prompt for each language: Bahasa Malaysia adds its own rule after the English one, which it overrides.
const SYSTEM: Record<ReportLanguage, string> = {
  en: REPORT_WRITER_SYSTEM,
  ms: `${REPORT_WRITER_SYSTEM}\n\n${REPORT_WRITER_MALAY_RULE}`,
};

/** Builds the prompt: the facts as JSON, then the request in the report's language. */
function buildPrompt(facts: ReportFacts, language: ReportLanguage): string {
  return `Facts built by code from the project, as JSON:\n${JSON.stringify(facts, null, 2)}\n\n${ASK[language]}`;
}

/** Finds the issue id nearest a character position, or undefined when the sentence names none. */
function nearestIssue(sentence: string, position: number): string | undefined {
  const ids = [...sentence.matchAll(ISSUE_ID)];
  ids.sort((a, b) => Math.abs((a.index ?? 0) - position) - Math.abs((b.index ?? 0) - position));
  return ids[0]?.[0];
}

/** Lists the issues the text calls critical though the facts give another severity: in each sentence, the issue id
 * nearest each "critical" or "kritikal". */
function miscalledCritical(text: string, facts: ReportFacts): string[] {
  const severity = new Map(facts.issues.map((issue) => [issue.id, issue.severity]));
  const named = text.split(SENTENCE_END).flatMap((sentence) =>
    [...sentence.matchAll(CRITICAL_WORD)].map((word) => nearestIssue(sentence, word.index ?? 0)));
  return [...new Set(named.filter((id): id is string => id !== undefined && severity.has(id) && severity.get(id) !== 'Critical'))];
}

/** Builds the answer schema: a summary and recommendations whose every digit sequence is one of the facts' numbers, and
 * that call no issue critical unless the facts do. A failed check makes callForJson ask once more, naming the problem. */
function reportSchema(facts: ReportFacts): z.ZodType<ReportText> {
  const known = new Set(JSON.stringify(facts).match(DIGITS));
  return z.object({ summary: z.string(), recommendations: z.array(z.string()) }).superRefine((text, ctx) => {
    const all = [text.summary, ...text.recommendations].join(' ');
    const foreign = [...new Set((all.match(DIGITS) ?? []).filter((digits) => !known.has(digits)))];
    if (foreign.length > 0) {
      ctx.addIssue({ code: 'custom', message: `These numbers are not in the facts: ${foreign.join(', ')}. Use only numbers from the facts.` });
    }
    const miscalled = miscalledCritical(all, facts);
    if (miscalled.length > 0) {
      ctx.addIssue({ code: 'custom', message: `These issues are not Critical in the facts: ${miscalled.join(', ')}. Call an issue critical only when its severity is Critical.` });
    }
  });
}

/** Trims the summary and each recommendation, drops empty recommendations and adds thousands commas to long numbers
 * (only after the schema checked every number against the facts); an empty summary is refused. */
function cleanText(text: ReportText): Result<ReportText> {
  const summary = withThousandsCommas(text.summary.trim());
  const recommendations = text.recommendations.map((line) => withThousandsCommas(line.trim())).filter((line) => line !== '');
  return summary ? ok({ summary, recommendations }) : fail(NO_SUMMARY, 'invalid_output');
}

/** Asks the reasoning model for the report's summary and recommendations in the given language (English unless told
 * otherwise), then has the guardrail screen them, since the request's guardrail never checks a tool call; a refused or
 * blocked answer is still reported through onSpend. */
export async function writeReport(
  facts: ReportFacts, onSpend?: SpendLog, language: ReportLanguage = 'en',
): Promise<Result<{ data: ReportText; call: AiCall }>> {
  const asked = await callForJson({
    purpose: 'impact report', tier: 'reasoning', system: SYSTEM[language], prompt: buildPrompt(facts, language),
    schema: reportSchema(facts), toolName: 'write_report', maxTokens: 2000, onSpend,
  });
  if (!asked.ok) return asked;
  const { data, call } = asked.data;
  const cleaned = cleanText(data);
  if (!cleaned.ok) {
    onSpend?.({ ...call, output: { failed: cleaned.kind ?? 'invalid_output', raw: data } });
    return cleaned;
  }
  const screened = await screenWithGuardrail([cleaned.data.summary, ...cleaned.data.recommendations].join('\n\n'), 'OUTPUT', 'impact report');
  if (!screened.ok) {
    onSpend?.({ ...call, output: { failed: screened.kind ?? 'blocked', raw: null } });
    return screened;
  }
  return ok({ data: cleaned.data, call });
}
