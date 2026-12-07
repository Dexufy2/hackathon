import { z } from 'zod';
import { estimateClauseTokens, type AiCall, type Clause, type Result } from '@civic/core';
import { callForJson } from '../bedrockService.js';

// Deterministic + single-Haiku section relevance pre-filter: skips non-rule boilerplate sections
// (forewords, vision/mission, org charts, governance committees, blank forms) on long policies
// while deterministically protecting definitions, tables, and substantive eligibility/rule cues.

type SpendLog = (call: AiCall) => void;

export interface PolicySection {
  sectionId: string;
  heading: string;
  clauseIds: string[];
  pages: { start: number; end: number };
  preview: string;
  mustKeep: boolean;
}

export interface SectionFilterResult {
  kept: Clause[];
  skipped: Clause[];
  usedAi: boolean;
  call?: AiCall;
}

const MIN_CLAUSES_FOR_FILTER = 15;
const MIN_TOKENS_FOR_FILTER = 3000;
const PREVIEW_MAX_CHARS = 200;
const HEADING_MAX_CHARS = 120;

const STRUCTURAL_DISAMBIGUATED_ID =
  /^((?:Bahagian|Bab|Jadual|Lampiran|Part|Chapter|Schedule|Appendix)\s+[0-9A-Za-z.]+)\s*-\s*(\d+)/i;
const STRUCTURAL_ID =
  /^(Bahagian|Bab|Jadual|Lampiran|Part|Chapter|Schedule|Appendix)\s+[0-9A-Za-z.]+/i;
const NUMBERED_ID = /^(\d+)(?:\.\d+)*$/;
const HEADING_LINE = /^(?:#{1,6}\s+|(?:Bahagian|Bab|Jadual|Lampiran|Part|Chapter|Schedule|Appendix)\b)/i;

const DEFINITION_CUE = /\b(?:definition|definitions|interpretation|takrif|takrifan|tafsiran)\b/i;
const MARKDOWN_TABLE_CUE = /\|\s*:?-{3,}:?\s*\|/;
const AMOUNT_CUE = /\bRM\s?[\d,]+/i;
const SUBSTANTIVE_RULE_CUE =
  /\b(?:pendapatan|kelayakan|syarat(?:-syarat)?|rayuan|pengecualian|tarikh\s+tutup|eligibility|appeal|deadline|household\s+income)\b/i;
const BLANK_FORM_HEADING = /\b(?:borang(?:\s+permohonan)?|application\s+form|template)\b/i;
const PLACEHOLDER_BLANKS = /_{3,}|\.{4,}|\[\s*\]/;
const EMPTY_PLACEHOLDER_BODY = /^(?:tiada|n\/a|na|tbd|none|nil|[-–—.\s]*)$/i;

// Not registered or given a meta id: z.toJSONSchema must inline everything for Bedrock.
const FilterSchema = z.object({
  skipSectionIds: z.array(z.string()),
});

const FILTER_SYSTEM = `You triage sections of a Malaysian government household cash-aid policy (written in Bahasa Melayu or English) BEFORE detailed rule extraction.
Your job is to identify ONLY clearly non-rule administrative or boilerplate sections that are safe to skip.

Sections that ARE boilerplate and safe to skip (when they contain no eligibility or claim rules):
- Foreword / Preface (Kata Aluan, Prakata)
- Background / History (Latar Belakang)
- Objectives / General Purpose (Objektif, Tujuan)
- Vision / Mission (Visi, Misi)
- Organisational Chart (Carta Organisasi)
- Governance Committees / Secretariat (Tadbir Urus, Jawatankuasa)
- Acknowledgements (Penghargaan)
- Closing Remarks (Penutup)
- Blank Application Forms or Templates (Borang Permohonan) that contain only empty fill-in fields and no eligibility criteria

Sections you MUST CONSERVATIVELY KEEP (never list in skipSectionIds):
- Definitions / Interpretation (Takrif, Tafsiran, Definitions)
- Eligibility criteria, income/age/household/residency conditions (Syarat Kelayakan, Pendapatan)
- Benefit / rate tables and schedules (Jadual, Kadar Bantuan)
- Exclusions / Disqualifications (Pengecualian, Tidak Layak)
- Appeals (Rayuan)
- Deadlines, claim windows, or payment/acknowledgement steps, channels, and proxy rules (Tarikh Tutup, Tuntutan)
- ANY section where you are unsure — when in doubt, KEEP it.

Answer only by calling the tool with skipSectionIds containing ONLY clearly boilerplate section IDs (or an empty array if none should be skipped).`;

/** Collapses whitespace and truncates text cleanly to a maximum character length. */
function compactText(raw: string, maxChars: number): string {
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxChars) return collapsed;
  return `${collapsed.slice(0, Math.max(0, maxChars - 3)).trimEnd()}...`;
}

/** Extracts the first non-empty line of a clause with Markdown heading hashes stripped. */
function firstLineOf(text: string): string {
  const line = text.split(/\r?\n/).map((l) => l.trim()).find((l) => l !== '') ?? '';
  return line.replace(/^#{1,6}\s+/, '').trim();
}

/** Strips the leading heading line and clause numbers to inspect whether substantive body prose exists. */
function bodyTextOf(clauses: Clause[]): string {
  return clauses
    .map((c, idx) => {
      const lines = c.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (idx === 0 && lines.length > 1) return lines.slice(1).join(' ');
      return lines.join(' ').replace(/^\d+(?:\.\d+)*[.)]?\s*/, '');
    })
    .join(' ')
    .trim();
}

/** Checks whether a section is a blank form template with fill-in placeholders and no numeric rule amounts. */
function isBlankFormPlaceholder(heading: string, fullText: string): boolean {
  return BLANK_FORM_HEADING.test(heading) && PLACEHOLDER_BLANKS.test(fullText) && !AMOUNT_CUE.test(fullText);
}

/** Deterministically protects definitions, Markdown pipe tables, and substantive rule/eligibility/rate cues. */
function isMustKeepSection(sectionClauses: Clause[], heading: string): boolean {
  const fullText = `${heading}\n${sectionClauses.map((c) => c.text).join('\n')}`;
  if (DEFINITION_CUE.test(fullText)) return true;
  if (MARKDOWN_TABLE_CUE.test(fullText)) return true;
  if (AMOUNT_CUE.test(fullText)) return true;
  if (SUBSTANTIVE_RULE_CUE.test(fullText)) {
    const body = bodyTextOf(sectionClauses);
    if (EMPTY_PLACEHOLDER_BODY.test(body)) return false;
    if (isBlankFormPlaceholder(heading, fullText)) return false;
    return true;
  }
  return false;
}

/** Computes a grouping key for one clause based on its structural marker or top-level clause number. */
function sectionKeyOf(clause: Clause, index: number): { key: string; forceNew: boolean } {
  const disambiguated = STRUCTURAL_DISAMBIGUATED_ID.exec(clause.id);
  if (disambiguated) {
    return { key: `${disambiguated[1]!.toLowerCase()}#${disambiguated[2]}`, forceNew: Boolean(clause.heading) };
  }
  const structural = STRUCTURAL_ID.exec(clause.id);
  if (structural) {
    return { key: `struct:${structural[0].toLowerCase()}`, forceNew: true };
  }
  const numbered = NUMBERED_ID.exec(clause.id);
  if (numbered) {
    return { key: `num:${numbered[1]}`, forceNew: Boolean(clause.heading) };
  }
  const firstLine = firstLineOf(clause.text);
  if (clause.heading || HEADING_LINE.test(firstLine)) {
    return { key: `heading:${index}`, forceNew: true };
  }
  return { key: 'prose', forceNew: false };
}

/** Builds a concise heading label for a grouped section from its first clause. */
function sectionHeadingOf(first: Clause): string {
  const firstLine = firstLineOf(first.text);
  if (first.heading) {
    const cleanHeading = first.heading.replace(/^#{1,6}\s+/, '').trim();
    if (!firstLine || cleanHeading.toLowerCase().includes(firstLine.toLowerCase())) {
      return compactText(cleanHeading, HEADING_MAX_CHARS);
    }
    return compactText(`${cleanHeading} — ${firstLine}`, HEADING_MAX_CHARS);
  }
  return compactText(firstLine || `Clause ${first.id}`, HEADING_MAX_CHARS);
}

/** Groups clauses into logical policy sections with compact previews and deterministic always-keep flags. */
export function groupClausesIntoSections(clauses: Clause[]): PolicySection[] {
  const groups: { key: string; clauses: Clause[] }[] = [];

  for (let i = 0; i < clauses.length; i += 1) {
    const clause = clauses[i]!;
    const { key, forceNew } = sectionKeyOf(clause, i);
    const current = groups[groups.length - 1];
    if (!current || forceNew || current.key !== key) {
      groups.push({ key, clauses: [clause] });
    } else {
      current.clauses.push(clause);
    }
  }

  return groups.map((group, index) => {
    const first = group.clauses[0]!;
    const heading = sectionHeadingOf(first);
    const pages = group.clauses.map((c) => c.page);
    const preview = compactText(group.clauses.map((c) => c.text).join(' '), PREVIEW_MAX_CHARS);
    return {
      sectionId: `S${index + 1}`,
      heading,
      clauseIds: group.clauses.map((c) => c.id),
      pages: { start: Math.min(...pages), end: Math.max(...pages) },
      preview,
      mustKeep: isMustKeepSection(group.clauses, heading),
    };
  });
}

/** Formats the compact section index sent to Haiku 4.5 for boilerplate triage. */
function formatSectionIndex(title: string, sections: PolicySection[]): string {
  const lines = sections.map((section) => {
    const pageRange =
      section.pages.start === section.pages.end
        ? `p.${section.pages.start}`
        : `pp.${section.pages.start}-${section.pages.end}`;
    return `${section.sectionId} | ${section.heading} | ${section.clauseIds.length} clause(s), ${pageRange}\n  Preview: ${section.preview}`;
  });
  return `Policy: ${title || 'Untitled Policy'}\n\nSections (${sections.length} total):\n${lines.join('\n')}\n\nList ONLY the sectionId values that are clearly non-rule boilerplate safe to skip.`;
}

/**
 * Filters out non-rule boilerplate sections on long policies using deterministic guardrails and a single Haiku 4.5 pass.
 * Bypasses immediately on short policies (<= 15 clauses or <= 3000 estimated tokens) and fails safe by keeping all clauses.
 */
export async function filterRelevantClauses(
  clauses: Clause[],
  title: string,
  onSpend?: SpendLog,
): Promise<SectionFilterResult> {
  const totalTokens = clauses.reduce((sum, clause) => sum + estimateClauseTokens(clause), 0);
  if (clauses.length <= MIN_CLAUSES_FOR_FILTER || totalTokens <= MIN_TOKENS_FOR_FILTER) {
    return { kept: clauses, skipped: [], usedAi: false };
  }

  const sections = groupClausesIntoSections(clauses);
  if (sections.every((section) => section.mustKeep)) {
    return { kept: clauses, skipped: [], usedAi: false };
  }

  let asked: Result<{ data: z.infer<typeof FilterSchema>; call: AiCall }>;
  try {
    asked = await callForJson({
      purpose: 'section relevance filter',
      tier: 'fast',
      system: FILTER_SYSTEM,
      prompt: formatSectionIndex(title, sections),
      schema: FilterSchema,
      toolName: 'select_sections_to_skip',
      maxTokens: 1500,
      onSpend,
    });
  } catch {
    return { kept: clauses, skipped: [], usedAi: false };
  }

  if (!asked.ok) return { kept: clauses, skipped: [], usedAi: false };

  const requestedSkip = new Set(asked.data.data.skipSectionIds);
  const skippedClauseIds = new Set<string>();
  for (const section of sections) {
    if (requestedSkip.has(section.sectionId) && !section.mustKeep) {
      for (const clauseId of section.clauseIds) skippedClauseIds.add(clauseId);
    }
  }

  if (skippedClauseIds.size === 0) {
    return { kept: clauses, skipped: [], usedAi: true, call: asked.data.call };
  }

  const kept = clauses.filter((clause) => !skippedClauseIds.has(clause.id));
  const skipped = clauses.filter((clause) => skippedClauseIds.has(clause.id));
  if (kept.length === 0) {
    return { kept: clauses, skipped: [], usedAi: true, call: asked.data.call };
  }

  return { kept, skipped, usedAi: true, call: asked.data.call };
}
