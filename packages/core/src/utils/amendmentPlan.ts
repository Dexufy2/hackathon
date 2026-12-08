import { fail, ok, type Result } from '../types/result.js';
import type { ClauseId, PolicyModel, PolicyRule } from '../types/policy.js';
import type { Issue } from '../types/issue.js';
import type { ChangeIntent } from '../types/retest.js';
import type { ProposedAmendment } from '../types/remediation.js';

// Plans one coordinated set of clause amendments for several issues at once. Issues are grouped by the clause they are
// about, and clauses that govern the same requirement (the same claim step, or the recipient list) are grouped together,
// so one AI call can rewrite each clause once instead of once per issue. The AI's answer is then checked by code: every
// amendment names a clause the policy has, changes it, addresses at least one requested issue, and no clause is
// rewritten twice.

/** Requested issues on one clause, with the other clauses that govern the same requirement. */
export interface ClauseGroup { clauseId: ClauseId; issueIds: string[]; relatedClauseIds: ClauseId[] }

/** An amendment as the AI proposes it, before checking. */
export interface RawAmendment { clauseId: string; newText: string; addressesIssueIds: string[]; rationale: string; tradeoff?: string }

export interface CheckedPlan { amendments: ProposedAmendment[]; unaddressedIssueIds: string[] }

const MAX_WORDING = 4000;
const NO_AMENDMENTS = "The AI didn't propose any clause amendments. Please try again.";
const INTENTS: readonly ChangeIntent[] = ['add_route', 'change_eligibility', 'clarify_wording'];

/** Names the requirement a rule governs, so clauses sharing one are amended together; undefined for income rules. */
function requirementOf(rule: PolicyRule): string | undefined {
  if (rule.kind === 'list_required') return 'recipient_list';
  if (rule.kind === 'step' || rule.kind === 'deadline') return `step:${rule.stepName.trim().toLowerCase()}`;
  return undefined;
}

/** Maps each clause to the requirements its rules govern. */
function requirementsByClause(model: PolicyModel): Map<ClauseId, Set<string>> {
  const found = new Map<ClauseId, Set<string>>();
  for (const rule of model.rules) {
    const requirement = requirementOf(rule);
    if (!requirement) continue;
    const set = found.get(rule.clauseId) ?? new Set<string>();
    set.add(requirement);
    found.set(rule.clauseId, set);
  }
  return found;
}

/** Orders clause ids as the policy lists them; an id the policy lacks goes last. */
function byPolicyOrder(model: PolicyModel, ids: Iterable<ClauseId>): ClauseId[] {
  const order = new Map(model.clauses.map((clause, index) => [clause.id, index]));
  return [...new Set(ids)].sort((a, b) => (order.get(a) ?? Number.MAX_SAFE_INTEGER) - (order.get(b) ?? Number.MAX_SAFE_INTEGER));
}

/** Groups the requested issues by clause, in policy order, each with the other clauses governing the same requirement. */
export function groupIssuesByClause(issues: Issue[], model: PolicyModel): ClauseGroup[] {
  const requirements = requirementsByClause(model);
  const byClause = new Map<ClauseId, string[]>();
  for (const issue of issues) byClause.set(issue.clauseId, [...(byClause.get(issue.clauseId) ?? []), issue.id]);
  return byPolicyOrder(model, byClause.keys()).map((clauseId) => {
    const own = requirements.get(clauseId) ?? new Set<string>();
    const related = [...requirements.entries()]
      .filter(([other, set]) => other !== clauseId && [...set].some((requirement) => own.has(requirement)))
      .map(([other]) => other);
    return { clauseId, issueIds: byClause.get(clauseId) ?? [], relatedClauseIds: byPolicyOrder(model, related) };
  });
}

/** Keeps the requested issue ids an amendment names, once each, in the order asked. */
function knownIds(ids: string[], requested: string[]): string[] {
  const named = new Set(ids);
  return requested.filter((id) => named.has(id));
}

/** Merges a second amendment of the same clause into the first: its issues join, its wording is dropped. */
function mergeInto(kept: RawAmendment, extra: RawAmendment): RawAmendment {
  return { ...kept, addressesIssueIds: [...kept.addressesIssueIds, ...extra.addressesIssueIds] };
}

/**
 * Checks the AI's amendments: unknown clauses, unchanged or over-long wording and amendments that address no requested
 * issue are dropped; a clause named twice keeps its first wording with both sets of issues. Fails when nothing is left.
 */
export function checkAmendmentPlan(model: PolicyModel, requestedIds: string[], raw: RawAmendment[]): Result<CheckedPlan> {
  const clauses = new Map(model.clauses.map((clause) => [clause.id, clause]));
  const byClause = new Map<ClauseId, RawAmendment>();
  for (const amendment of raw) {
    const clause = clauses.get(amendment.clauseId);
    const newText = amendment.newText.trim();
    if (!clause || !newText || newText === clause.text.trim() || newText.length > MAX_WORDING) continue;
    const cleaned = { ...amendment, newText, rationale: amendment.rationale.trim() };
    const kept = byClause.get(amendment.clauseId);
    byClause.set(amendment.clauseId, kept ? mergeInto(kept, cleaned) : cleaned);
  }
  const amendments = byPolicyOrder(model, byClause.keys()).flatMap((clauseId) => {
    const amendment = byClause.get(clauseId);
    const clause = clauses.get(clauseId);
    const addressesIssueIds = amendment ? knownIds(amendment.addressesIssueIds, requestedIds) : [];
    if (!amendment || !clause || addressesIssueIds.length === 0) return [];
    const tradeoff = amendment.tradeoff?.trim();
    return [{ clauseId, originalText: clause.text, newText: amendment.newText, addressesIssueIds, rationale: amendment.rationale, ...(tradeoff ? { tradeoff } : {}) }];
  });
  if (amendments.length === 0) return fail(NO_AMENDMENTS, 'invalid_output');
  const addressed = new Set(amendments.flatMap((amendment) => amendment.addressesIssueIds));
  return ok({ amendments, unaddressedIssueIds: requestedIds.filter((id) => !addressed.has(id)) });
}

/** An agency, channel or place written as an acronym: two to six capitals, such as a department's initials. */
const ACRONYM = /\b[A-Z][A-Z0-9]{1,5}\b/g;

/** Lists the acronyms new wording names that the policy text never names, such as an agency the policy doesn't use. */
export function namesNotInPolicy(newText: string, model: PolicyModel): string[] {
  const policyText = model.clauses.map((clause) => `${clause.heading ?? ''} ${clause.text}`).join(' ').toUpperCase();
  const named = new Set(policyText.match(/[A-Z0-9]+/g) ?? []);
  return [...new Set(newText.match(ACRONYM) ?? [])].filter((name) => !named.has(name));
}

/** Keeps the known intents, once each; with none, the amendment adds a route, the usual fix for a blocked claim. */
export function cleanIntents(intents: readonly string[]): ChangeIntent[] {
  const known = INTENTS.filter((intent) => intents.includes(intent));
  return known.length > 0 ? known : ['add_route'];
}
