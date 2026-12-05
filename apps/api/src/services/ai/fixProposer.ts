import { z } from 'zod';
import {
  fail, ok, type AiCall, type ChangeIntent, type Clause, type Issue, type IssueKind, type PolicyModel, type Result,
} from '@civic/core';
import { callForJson } from '../bedrockService.js';

// The AI Fix Proposer: suggests new wording for one clause to resolve one issue. The suggestion is only stored: a
// person decides whether it becomes a version. It sees the policy text, its rules, the issue and how many test
// citizens it affects: never a citizen's id, name, story or facts.

export interface FixInput { issue: Issue; model: PolicyModel }
export type FixProposal = z.infer<typeof FixSchema>;
type SpendLog = (call: AiCall) => void;

const INTENTS = ['add_route', 'change_eligibility', 'clarify_wording'] as const satisfies readonly ChangeIntent[];
const NO_SUCH_CLAUSE = "The AI suggested a change to a clause this policy doesn't have. Please try again.";
const NO_WORDING = "The AI didn't suggest any new wording. Please try again.";

const FixSchema = z.object({
  clauseId: z.string(),
  newText: z.string(),
  expectedEffect: z.string().min(1),
  tradeoff: z.string().min(1),
  suggestedIntents: z.array(z.enum(INTENTS)),
});

const KIND_WORDS: Record<IssueKind, string> = {
  no_route: 'some people are blocked by a requirement of this clause',
  unclear_rule: 'this clause leaves a rule unclear, so some outcomes are unknown',
  wording: 'the wording of this clause is unclear',
};

const SYSTEM = `You suggest a fix for one issue in a government household cash-aid policy, for a programme officer to review.

Hard rules:
1. Change one clause. clauseId is its number and newText is its full new wording, written as policy text. Never invent a clause number.
2. Make the smallest change that fixes the issue. Keep the rest of the clause as it is.
3. expectedEffect says in one or two plain-English sentences who the change helps. tradeoff says in one or two sentences what it costs or risks, such as work for staff or people it might stop covering.
4. suggestedIntents lists what the change does: add_route adds another way to complete a step, change_eligibility changes who qualifies, clarify_wording makes the wording clearer.
5. You never decide whether anyone gets the aid, and the officer decides whether to use your wording. Answer only by calling the tool.`;

/** Formats clauses as labelled blocks of text for a prompt. */
function formatClauses(clauses: Clause[]): string {
  return clauses.map((clause) => `Clause ${clause.id} (page ${clause.page}):\n${clause.text}`).join('\n\n');
}

/** Builds the prompt: the policy, its rules, and the issue by title, kind, clause and how many test citizens it affects. */
function buildPrompt({ issue, model }: FixInput): string {
  const count = issue.witnessIds.length;
  return [
    `Policy clauses:\n${formatClauses(model.clauses)}`,
    `Rules a computer checks, read from those clauses:\n${JSON.stringify(model.rules)}`,
    [
      `The issue to fix, found in clause ${issue.clauseId}:`, `- Title: ${issue.title}`,
      `- Kind: ${issue.kind}, meaning ${KIND_WORDS[issue.kind]}`, `- Test citizens affected: ${count}`,
    ].join('\n'),
    'Suggest one change.',
  ].join('\n\n');
}

/** Checks the suggestion names a clause the policy has and gives new wording, or says plainly what is missing. */
function checkProposal(model: PolicyModel, proposal: FixProposal): Result<FixProposal> {
  if (!model.clauses.some((clause) => clause.id === proposal.clauseId)) return fail(NO_SUCH_CLAUSE, 'invalid_output');
  const newText = proposal.newText.trim();
  return newText ? ok({ ...proposal, newText }) : fail(NO_WORDING, 'invalid_output');
}

/** Asks the reasoning model for one clause change that fixes an issue; a refused answer is still reported through onSpend. */
export async function proposeFix(input: FixInput, onSpend?: SpendLog): Promise<Result<{ data: FixProposal; call: AiCall }>> {
  const asked = await callForJson({
    purpose: 'fix proposal', tier: 'reasoning', system: SYSTEM, prompt: buildPrompt(input),
    schema: FixSchema, toolName: 'propose_fix', maxTokens: 1500, onSpend,
  });
  if (!asked.ok) return asked;
  const { data, call } = asked.data;
  const checked = checkProposal(input.model, data);
  if (checked.ok) return ok({ data: checked.data, call });
  onSpend?.({ ...call, output: { failed: checked.kind ?? 'invalid_output', raw: data } });
  return checked;
}
