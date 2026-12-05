import { z } from 'zod';
import {
  ok, type AiCall, type Clause, type Factor, type FactorKey, type Issue, type PolicyModel, type Result, type Situation,
} from '@civic/core';
import { callForJson } from '../bedrockService.js';

// The AI Test Architect: proposes edge-case citizens as one level per factor, first for situations no test
// citizen has reached, then for unusual but realistic lives. It sees policy text, factor levels, issue titles
// and counts only: never a citizen's name, story, id or raw facts.

export interface ArchitectInput { model: PolicyModel; factors: Factor[]; uncovered: Situation[]; issues: Issue[]; existing: string[] }
export interface ProposedCitizen { name: string; story: string; levels: Partial<Record<FactorKey, string>> }
type SpendLog = (call: AiCall) => void;

const MAX_CITIZENS = 12;

const FACTOR_MEANINGS: Record<FactorKey, string> = {
  incomeBand: "Monthly household income against the policy's income limit: below it, exactly at it, or above it.",
  ageBand: "Age against the policy's age limit: below it, exactly at it, or above it.",
  appAccess: 'Whether they can use the app themselves; unknown means nobody has checked.',
  counterReachable: 'Whether they can get to a counter in person.',
  hasHelper: 'Whether someone they trust could act for them.',
  onRecipientList: 'Whether they are already on the recipient list.',
  actsOnDay: 'Whether they act within the window or after the deadline.',
  state: 'The state or territory they live in.',
};

const SYSTEM = `You are the Test Architect for a government household cash-aid policy. You propose fictional Malaysian people to test the policy with, so a programme officer can see who it fails.

Hard rules:
1. Propose at most 12 people.
2. First, reach the situations listed as not yet tested. A situation is a pair of factor levels that no test person has together yet.
3. Then add unusual but realistic lives the rules may not expect, such as someone bedridden, a caregiver, a family in a remote longhouse, or someone recently widowed.
4. Every person has a fictional name, a story of one or two plain sentences, and exactly one level for every factor, chosen only from that factor's levels. The levels must match the story. The story never gives an amount, an age or a date: those are set from the levels.
5. Never use a real person. You never decide whether anyone gets the aid. Answer only by calling the tool.`;

/** Builds the answer schema: each person's levels hold one level for every factor, chosen from that factor's levels. */
function proposalSchema(factors: Factor[]) {
  const shape = Object.fromEntries(factors.map((factor) => [factor.key, z.enum(factor.levels as [string, ...string[]])]));
  return z.object({ citizens: z.array(z.object({ name: z.string().min(1), story: z.string().min(1), levels: z.object(shape) })) });
}

/** Formats clauses as labelled blocks of text for a prompt. */
function formatClauses(clauses: Clause[]): string {
  return clauses.map((clause) => `Clause ${clause.id} (page ${clause.page}):\n${clause.text}`).join('\n\n');
}

/** Describes one factor: its levels and what they mean. */
function describeFactor(factor: Factor): string {
  return `- ${factor.key}: ${factor.levels.join(', ')}. ${FACTOR_MEANINGS[factor.key]}`;
}

/** Describes one untested situation, such as "incomeBand at with counterReachable false". */
function describeSituation({ a, b }: Situation): string {
  return `- ${a.factor} ${a.level} with ${b.factor} ${b.level}`;
}

/** Describes one issue by its severity, clause, title and how many citizens it stops. */
function describeIssue(issue: Issue): string {
  const count = issue.witnessIds.length;
  return `- ${issue.severity}, clause ${issue.clauseId}: ${issue.title} (${count} ${count === 1 ? 'citizen' : 'citizens'})`;
}

/** Lists lines under a heading, or says there are none. */
function section(heading: string, lines: string[], none: string): string {
  return `${heading}\n${lines.length > 0 ? lines.join('\n') : none}`;
}

/** Builds the prompt: the policy, its rules, the factors, what is untested, the issues so far and who was tested. */
function buildPrompt(input: ArchitectInput): string {
  return [
    `Policy clauses:\n${formatClauses(input.model.clauses)}`,
    `Rules a computer checks, read from those clauses:\n${JSON.stringify(input.model.rules)}`,
    section('Factors (give every person one level of each):', input.factors.map(describeFactor), 'None.'),
    section('Situations not yet tested:', input.uncovered.map(describeSituation), 'None. Every situation has a test person.'),
    section('Issues found so far:', input.issues.map(describeIssue), 'None yet.'),
    section('Test people so far, counted by their levels:', input.existing, 'None yet.'),
    `Propose at most ${MAX_CITIZENS} new people.`,
  ].join('\n\n');
}

/** Asks the AI for at most 12 edge-case people as factor levels; any extra people or fields it adds are dropped. */
export async function proposeEdgeCases(input: ArchitectInput, onSpend?: SpendLog):
  Promise<Result<{ data: { citizens: ProposedCitizen[] }; call: AiCall }>> {
  const asked = await callForJson({
    purpose: 'test architect', tier: 'reasoning', system: SYSTEM, prompt: buildPrompt(input),
    schema: proposalSchema(input.factors), toolName: 'propose_citizens', maxTokens: 5000, onSpend,
  });
  if (!asked.ok) return asked;
  const citizens = asked.data.data.citizens.slice(0, MAX_CITIZENS).map(({ name, story, levels }) => ({ name, story, levels }));
  return ok({ data: { citizens }, call: asked.data.call });
}
