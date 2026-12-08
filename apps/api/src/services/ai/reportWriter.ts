import { z } from 'zod';
import { fail, ok, type AiCall, type ImpactDelta, type PolicyLanguage, type PopulationImpact, type Result } from '@civic/core';
import { callForJson } from '../bedrockService.js';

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
  /** The policy's language, which the summary and recommendations are written in: 'en' English, 'ms' Bahasa Melayu. */
  language: PolicyLanguage;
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

// Both languages: severity and "new" follow the facts word for word.
const FACT_WORDS_RULE = `Call an issue critical only when its severity in the facts is "Critical"; a "Medium" or "Low" issue is never critical, so name its own severity instead. Call an issue new only when its status in the facts is "New". Never write that nothing got worse or that there were no regressions when a retest's gotWorse lists an issue or a number above 0; name what got worse instead.`;

const SYSTEM_EN = `You write the summary and recommendations of an impact report on a government household cash-aid policy, for the programme officer who tested it.
Write BOTH summary and recommendations in clear, formal English, in the active voice and plain words.

Hard rules:
1. Use only the facts given. Every number and digit sequence you write must appear in the facts (write numbers using the exact digit sequences from the facts without adding thousands-separator commas). Never invent a number, a person, or a clause ID. Preserve exact figures, exact clause citations (e.g. "Clause 10" keeping the exact clause number), and exact issue IDs (e.g. "CZ-001"). When stateIndicators are present in the facts, you may cite relevant official state context figures and their year, preserving the exact numbers as given. When populationImpact is present in the facts, cite the weighted projected household counts, percentages, key state impacts, and vulnerable-group impacts by each group's label, using ONLY exact numbers from the facts. When populationImpact.method is "statistical_microsimulation", say that the projection comes from a statistical microsimulation of populationImpact.sampleSize modelled profiles (write the exact digit sequence from facts without commas) and include the methodological caveat from populationImpact.caveat. When impactDelta is present, cite the before-and-after comparison of the policy change (projected household and percentage changes) using ONLY exact numbers from the facts.
2. summary must be one paragraph in English of at most five concise sentences: what was tested (including the projected household impact and the statistical microsimulation caveat when populationImpact is present), the most severe open issues, what the changes fixed or broke (including the before-and-after comparison when impactDelta is present), and what was not tested together with any key evidence limit.
3. recommendations must list one to five concrete next steps in English, one sentence each, most important first. Name the exact clause (e.g. Clause 10) or issue ID (e.g. CZ-001) each recommendation relates to.
4. Use the facts' own words for outcomes and statuses: "Can claim", "Blocked", "Not covered by this policy" (never "ineligible"), "Unknown", "Side effect of your change" and "Fixed". ${FACT_WORDS_RULE}
5. You never decide whether anyone gets the aid: a rules engine decided every outcome. Answer only by calling the tool.`;

const SYSTEM_MS = `You write the summary and recommendations of an impact report on a government household cash-aid policy, for the programme officer who tested it.
Write BOTH summary and recommendations in clear, formal Bahasa Melayu using active voice and official Malaysian public-policy terminology.

Hard rules:
1. Use only the facts given. Every number and digit sequence you write must appear in the facts (write numbers using the exact digit sequences from the facts without adding thousands-separator commas). Never invent a number, a person, or a clause ID. Preserve exact figures, exact clause citations (e.g. "Fasal 10" keeping the exact clause number), and exact issue IDs (e.g. "CZ-001"). When stateIndicators are present in the facts, you may cite relevant official state context figures and their year, preserving the exact numbers as given. When populationImpact is present in the facts, cite the weighted projected Malaysian household counts (isi rumah), percentages, key state impacts, and vulnerable-group impacts (Miskin Tegar, Warga Emas, Tiada Internet, Penganggur, Bukan Warganegara) using ONLY exact numbers from the facts. When populationImpact.method is "statistical_microsimulation", note that the projection is modelled through mikrosimulasi statistik using populationImpact.sampleSize profil sintetik (write the exact digit sequence from facts without commas) and include the methodological caveat from populationImpact.caveat (anggapan tertakluk kepada model populasi sintetik rasmi). When impactDelta is present, cite the perbandingan sebelum dan selepas perubahan dasar (projected household and percentage changes) using ONLY exact numbers from the facts.
2. summary must be one paragraph in Bahasa Melayu of at most five concise sentences: what was tested (including projected isi rumah impact and the mikrosimulasi statistik methodological caveat when populationImpact is present), the most severe open issues, what the changes fixed or broke (including perbandingan sebelum dan selepas perubahan dasar when impactDelta is present), and what was not tested together with any key evidence limit.
3. recommendations must list one to five concrete next steps in Bahasa Melayu, one sentence each, most important first. Name the exact clause (e.g. Fasal 10) or issue ID (e.g. CZ-001) each recommendation relates to.
4. Translate English status/outcome terms in the facts using these exact official Bahasa Melayu terms:
   - "Can claim" -> "Boleh menuntut"
   - "Blocked" -> "Disekat"
   - "Not covered by this policy" -> "Tidak diliputi dasar ini" (never use "tidak layak")
   - "Unknown" -> "Tidak diketahui"
   - "Issue" -> "Isu"
   - "Side effect of your change" -> "Kesan sampingan perubahan"
   - "Fixed" -> "Diperbaiki"
   - "Critical" -> "Kritikal", "Medium" -> "Sederhana", "Low" -> "Rendah"
   ${FACT_WORDS_RULE}
5. You never decide whether anyone gets the aid: a rules engine decided every outcome. Answer only by calling the tool.`;

// The system prompt and the closing request for each language the policy can be written in.
const WRITERS: Record<PolicyLanguage, { system: string; ask: string }> = {
  en: { system: SYSTEM_EN, ask: 'Write the summary and recommendations in formal English, using only numbers present in the facts.' },
  ms: { system: SYSTEM_MS, ask: 'Write the summary and recommendations in formal Bahasa Melayu, using only numbers present in the facts.' },
};

/** Builds the prompt: the facts as JSON, then the request in the policy's language. */
function buildPrompt(facts: ReportFacts): string {
  return `Facts built by code from the project, as JSON:\n${JSON.stringify(facts, null, 2)}\n\n${WRITERS[facts.language].ask}`;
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

/** Trims the summary and each recommendation and drops empty recommendations; an empty summary is refused. */
function cleanText(text: ReportText): Result<ReportText> {
  const summary = text.summary.trim();
  const recommendations = text.recommendations.map((line) => line.trim()).filter((line) => line !== '');
  return summary ? ok({ summary, recommendations }) : fail(NO_SUMMARY, 'invalid_output');
}

/** Asks the reasoning model for the report's summary and recommendations; a refused answer is still reported through onSpend. */
export async function writeReport(facts: ReportFacts, onSpend?: SpendLog): Promise<Result<{ data: ReportText; call: AiCall }>> {
  const asked = await callForJson({
    purpose: 'impact report', tier: 'reasoning', system: WRITERS[facts.language].system, prompt: buildPrompt(facts),
    schema: reportSchema(facts), toolName: 'write_report', maxTokens: 2000, onSpend,
  });
  if (!asked.ok) return asked;
  const { data, call } = asked.data;
  const cleaned = cleanText(data);
  if (cleaned.ok) return ok({ data: cleaned.data, call });
  onSpend?.({ ...call, output: { failed: cleaned.kind ?? 'invalid_output', raw: data } });
  return cleaned;
}
