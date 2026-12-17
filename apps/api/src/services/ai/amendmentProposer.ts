import { z } from 'zod';
import {
  checkAmendmentPlan, cleanIntents, fail, groupIssuesByClause, namesNotInPolicy, ok,
  type AiCall, type ChangeIntent, type Clause, type ClauseGroup, type Issue, type IssueKind, type PolicyModel,
  type ProposedAmendment, type Result,
} from '@civic/core';
import { callForJson } from '../bedrockService.js';
import type { IssueEvidence } from './issueEvidence.js';
import { AMENDMENT_PROPOSER_EVIDENCE_SYSTEM, AMENDMENT_PROPOSER_SYSTEM } from './prompts.js';

// The AI Amendment Proposer: one call that proposes a coordinated set of clause amendments for several issues at once.
// The issues are grouped by clause (and by clauses governing the same requirement) before the call, so each clause is
// rewritten once however many issues sit on it. Its answer is checked by code and only stored as a draft: the officer
// reviews, edits and approves it. It sees the policy text, its rules, the issues and how many test citizens each
// affects, and, when the latest test run has any, counted evidence lines under each issue (issueEvidence.ts): the
// barrier lines the test simulation wrote, the test levels of the people still affected, or the AI judge's note. Never
// a citizen's id, name or story, and people from an uploaded list only as counts. With no evidence, the system prompt
// and the prompt are exactly as they were before evidence existed.

/** The issues to fix, the confirmed reading they are fixed against, and any evidence lines per issue id. */
export interface AmendmentInput { issues: Issue[]; model: PolicyModel; evidence?: IssueEvidence }
export interface AmendmentPlan { amendments: ProposedAmendment[]; intents: ChangeIntent[]; unaddressedIssueIds: string[] }
type SpendLog = (call: AiCall) => void;

const INTENTS = ['add_route', 'change_eligibility', 'clarify_wording'] as const satisfies readonly ChangeIntent[];

const PlanSchema = z.object({
  amendments: z.array(z.object({
    clauseId: z.string(),
    newText: z.string(),
    addressesIssueIds: z.array(z.string()),
    rationale: z.string().min(1),
    tradeoff: z.string().optional(),
  })),
  suggestedIntents: z.array(z.enum(INTENTS)),
});

// Shown, inside "We couldn't draft the amendments: …", when evidence was sent and no amendment names a picked issue.
const NONE_PROPOSED = 'The AI proposed no amendment for the picked issues. They may be about who the policy covers, which a fix should not change. Open them on Issues to check, or write the change yourself.';

const KIND_WORDS: Record<IssueKind, string> = {
  no_route: 'some people are blocked by a requirement of this clause',
  unclear_rule: 'this clause leaves a rule unclear, so some outcomes are unknown',
  wording: 'the wording of this clause is unclear',
};

/** Adds a note to an amendment that names an agency, channel or place the policy never names, for the officer to check. */
function flagNewNames(amendment: ProposedAmendment, model: PolicyModel): ProposedAmendment {
  const names = namesNotInPolicy(amendment.newText, model);
  if (names.length === 0) return amendment;
  return { ...amendment, rationale: `${amendment.rationale} Check before approving: it names ${names.join(', ')}, which the policy text does not.` };
}

/** Says whether any amendment the AI wrote names one of the picked issues. */
function namesAnyIssue(amendments: { addressesIssueIds: string[] }[], issues: Issue[]): boolean {
  const picked = new Set(issues.map((issue) => issue.id));
  return amendments.some((amendment) => amendment.addressesIssueIds.some((id) => picked.has(id)));
}

/** Formats clauses as labelled blocks of text for a prompt. */
function formatClauses(clauses: Clause[]): string {
  return clauses.map((clause) => `Clause ${clause.id} (page ${clause.page}):\n${clause.text}`).join('\n\n');
}

/** Indents an issue's evidence lines under it; nothing when it has none. */
function evidenceLines(id: string, evidence: IssueEvidence | undefined): string[] {
  return (evidence?.get(id) ?? []).map((line) => `    ${line}`);
}

/** Describes one clause group: its issues with any evidence, and the related clauses to keep consistent. */
function describeGroup(group: ClauseGroup, issues: Map<string, Issue>, evidence?: IssueEvidence): string {
  const lines = group.issueIds.flatMap((id) => {
    const issue = issues.get(id);
    if (!issue) return [];
    return [`- ${issue.id}: ${issue.title} (${issue.kind}, meaning ${KIND_WORDS[issue.kind]}; test citizens affected: ${issue.witnessIds.length})`, ...evidenceLines(id, evidence)];
  });
  const related = group.relatedClauseIds.length > 0 ? `\nRelated clauses to keep consistent: ${group.relatedClauseIds.join(', ')}` : '';
  return `Clause ${group.clauseId}:\n${lines.join('\n')}${related}`;
}

/** Builds the prompt: the policy, its rules, and the issues grouped by clause. */
function buildPrompt({ issues, model, evidence }: AmendmentInput, groups: ClauseGroup[]): string {
  const byId = new Map(issues.map((issue) => [issue.id, issue]));
  return [
    `Policy clauses:\n${formatClauses(model.clauses)}`,
    `Rules a computer checks, read from those clauses:\n${JSON.stringify(model.rules)}`,
    `Issues to fix, grouped by clause:\n${groups.map((group) => describeGroup(group, byId, evidence)).join('\n\n')}`,
    `Propose at most one amendment per clause (${groups.length} ${groups.length === 1 ? 'clause has' : 'clauses have'} issues).`,
    'Then check the other clauses for a requirement that still blocks the same people, and amend it or name it in the rationale.',
  ].join('\n\n');
}

/** Asks the reasoning model once for coordinated amendments to every given issue; refused answers are still reported through onSpend. */
export async function proposeAmendments(input: AmendmentInput, onSpend?: SpendLog): Promise<Result<{ data: AmendmentPlan; call: AiCall }>> {
  const groups = groupIssuesByClause(input.issues, input.model);
  const withEvidence = (input.evidence?.size ?? 0) > 0;
  const asked = await callForJson({
    purpose: 'amendment proposal', tier: 'reasoning', system: withEvidence ? AMENDMENT_PROPOSER_EVIDENCE_SYSTEM : AMENDMENT_PROPOSER_SYSTEM,
    prompt: buildPrompt(input, groups),
    schema: PlanSchema, toolName: 'propose_amendments', maxTokens: 4000, onSpend,
  });
  if (!asked.ok) return asked;
  const { data, call } = asked.data;
  const checked = checkAmendmentPlan(input.model, input.issues.map((issue) => issue.id), data.amendments);
  if (!checked.ok) {
    onSpend?.({ ...call, output: { failed: checked.kind ?? 'invalid_output', raw: data } });
    // Leaving every picked issue out after reading the evidence most likely means they are all about who is covered.
    return withEvidence && !namesAnyIssue(data.amendments, input.issues) ? fail(NONE_PROPOSED, checked.kind ?? 'invalid_output') : checked;
  }
  const amendments = checked.data.amendments.map((amendment) => flagNewNames(amendment, input.model));
  return ok({ data: { ...checked.data, amendments, intents: cleanIntents(data.suggestedIntents) }, call });
}
