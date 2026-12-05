import { z } from 'zod';
import { fail, ok, type AiCall, type Result } from '@civic/core';
import { callForJson } from '../bedrockService.js';

// The AI Report Writer: writes the impact report's summary and recommendations from facts code has already built from
// the project. It sees counts, issue titles, clause ids, version numbers and intents, data source names, sign-off lines
// and the limits list: never a citizen's name, story, raw facts or row, and never the officer's own notes. Every other
// part of the report is built by code.

export interface ReportFacts {
  versions: { number: number; confirmed: boolean; changes: string[]; clausesChanged: string[] }[];
  evidence: { version: number; citizensTested: number; outcomes: Record<string, number> } | null;
  coverage: { situations: number; tested: number; notTested: number; couldNotMeasure: number } | null;
  clausesNotTested: string[];
  issues: { id: string; title: string; clauseId: string; severity: string; status: string; peopleAffected: number }[];
  retests: { change: string; counts: Record<string, number>; newIssues: number }[];
  dataSources: string[];
  approvals: string[];
  limits: string[];
}
export type ReportText = z.infer<typeof ReportSchema>;
type SpendLog = (call: AiCall) => void;

const NO_SUMMARY = "The AI didn't write a summary. Please try again.";

const ReportSchema = z.object({
  summary: z.string(),
  recommendations: z.array(z.string()),
});

const SYSTEM = `You write the summary of an impact report on a government household cash-aid policy, for the programme officer who tested it.

Hard rules:
1. Use only the facts given. Every number you write must appear in them. Never invent a number, a person or a clause number.
2. summary is one paragraph of at most five short sentences: what was tested, the most severe issues still open, what the changes fixed or broke, and what was not tested.
3. recommendations lists one to five next steps, one sentence each, most important first. Name the clause or issue each one is about.
4. Write plain English in active voice. Use the words in the facts: Issue, Side effect of your change, Fixed, Can claim, Blocked, Unknown, and "Not covered by this policy" (never "ineligible"). Mention a limit of the evidence where it matters.
5. You never decide whether anyone gets the aid: a rules engine decided every outcome. Answer only by calling the tool.`;

/** Builds the prompt: the facts as JSON, then the request. */
function buildPrompt(facts: ReportFacts): string {
  return `Facts built by code from the project, as JSON:\n${JSON.stringify(facts, null, 2)}\n\nWrite the summary and the recommendations.`;
}

/** Trims the summary and each recommendation and drops empty recommendations; an empty summary is refused. */
function cleanText(text: ReportText): Result<ReportText> {
  const summary = text.summary.trim();
  const recommendations = text.recommendations.map((line) => line.trim()).filter((line) => line !== '');
  return summary ? ok({ summary, recommendations }) : fail(NO_SUMMARY, 'invalid_output');
}

/** Asks the reasoning model for the report's summary and recommendations; a refused answer is still reported through onSpend. */
export async function writeReport(facts: ReportFacts, onSpend?: SpendLog): Promise<Result<{ data: ReportText; call: AiCall }>> {
  const asked = await callForJson({
    purpose: 'impact report', tier: 'reasoning', system: SYSTEM, prompt: buildPrompt(facts),
    schema: ReportSchema, toolName: 'write_report', maxTokens: 2000, onSpend,
  });
  if (!asked.ok) return asked;
  const { data, call } = asked.data;
  const cleaned = cleanText(data);
  if (cleaned.ok) return ok({ data: cleaned.data, call });
  onSpend?.({ ...call, output: { failed: cleaned.kind ?? 'invalid_output', raw: data } });
  return cleaned;
}
