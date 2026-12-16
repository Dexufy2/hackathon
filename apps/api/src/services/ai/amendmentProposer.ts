import { z } from 'zod';
import {
  checkAmendmentPlan, cleanIntents, groupIssuesByClause, namesNotInPolicy, ok,
  type AiCall, type ChangeIntent, type Clause, type ClauseGroup, type Issue, type IssueKind, type PolicyModel,
  type ProposedAmendment, type Result,
} from '@civic/core';
import { callForJson } from '../bedrockService.js';
import { AMENDMENT_PROPOSER_SYSTEM } from './prompts.js';

// The AI Amendment Proposer: one call that proposes a coordinated set of clause amendments for several issues at once.
// The issues are grouped by clause (and by clauses governing the same requirement) before the call, so each clause is
// rewritten once however many issues sit on it. Its answer is checked by code and only stored as a draft: the officer
// reviews, edits and approves it. It sees the policy text, its rules, the issues and how many test citizens each
// affects: never a citizen's id, name, story or facts.

export interface AmendmentInput { issues: Issue[]; model: PolicyModel }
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

/** Formats clauses as labelled blocks of text for a prompt. */
function formatClauses(clauses: Clause[]): string {
  return clauses.map((clause) => `Clause ${clause.id} (page ${clause.page}):\n${clause.text}`).join('\n\n');
}

/** Describes one clause group: its issues, and the related clauses to keep consistent. */
function describeGroup(group: ClauseGroup, issues: Map<string, Issue>): string {
  const lines = group.issueIds.flatMap((id) => {
    const issue = issues.get(id);
    return issue ? [`- ${issue.id}: ${issue.title} (${issue.kind}, meaning ${KIND_WORDS[issue.kind]}; test citizens affected: ${issue.witnessIds.length})`] : [];
  });
  const related = group.relatedClauseIds.length > 0 ? `\nRelated clauses to keep consistent: ${group.relatedClauseIds.join(', ')}` : '';
  return `Clause ${group.clauseId}:\n${lines.join('\n')}${related}`;
}

/** Builds the prompt: the policy, its rules, and the issues grouped by clause. */
function buildPrompt({ issues, model }: AmendmentInput, groups: ClauseGroup[]): string {
  const byId = new Map(issues.map((issue) => [issue.id, issue]));
  return [
    `Policy clauses:\n${formatClauses(model.clauses)}`,
    `Rules a computer checks, read from those clauses:\n${JSON.stringify(model.rules)}`,
    `Issues to fix, grouped by clause:\n${groups.map((group) => describeGroup(group, byId)).join('\n\n')}`,
    `Propose at most one amendment per clause (${groups.length} ${groups.length === 1 ? 'clause has' : 'clauses have'} issues).`,
    'Then check the other clauses for a requirement that still blocks the same people, and amend it or name it in the rationale.',
  ].join('\n\n');
}

/** Asks the reasoning model once for coordinated amendments to every given issue; refused answers are still reported through onSpend. */
export async function proposeAmendments(input: AmendmentInput, onSpend?: SpendLog): Promise<Result<{ data: AmendmentPlan; call: AiCall }>> {
  const groups = groupIssuesByClause(input.issues, input.model);
  const asked = await callForJson({
    purpose: 'amendment proposal', tier: 'reasoning', system: AMENDMENT_PROPOSER_SYSTEM, prompt: buildPrompt(input, groups),
    schema: PlanSchema, toolName: 'propose_amendments', maxTokens: 4000, onSpend,
  });
  if (!asked.ok) return asked;
  const { data, call } = asked.data;
  const checked = checkAmendmentPlan(input.model, input.issues.map((issue) => issue.id), data.amendments);
  if (!checked.ok) {
    onSpend?.({ ...call, output: { failed: checked.kind ?? 'invalid_output', raw: data } });
    return checked;
  }
  const amendments = checked.data.amendments.map((amendment) => flagNewNames(amendment, input.model));
  return ok({ data: { ...checked.data, amendments, intents: cleanIntents(data.suggestedIntents) }, call });
}
