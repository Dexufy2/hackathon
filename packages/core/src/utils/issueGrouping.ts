import type { Channel, ClauseId, PolicyModel } from '../types/policy.js';
import type { Journey } from '../types/journey.js';
import type { Issue, IssueKind, IssueStatus, Severity } from '../types/issue.js';

// Turns citizen journeys into a register of issues: one issue is one clause plus one failed requirement.

export interface GroupInput { journeys: Journey[]; model: PolicyModel; version: number; previous: Issue[] }

/** One issue found in this run, before it is matched with the register. */
interface Candidate { key: string; kind: IssueKind; clauseId: ClauseId; ruleId?: string; requirement: string; witnessIds: string[] }

const SEVERITY: Record<IssueKind, Severity> = { no_route: 'critical', unclear_rule: 'medium', wording: 'low' };

const CHANNEL_WORDS: Record<Channel, string> = { app: 'the app', counter: 'a counter', phone: 'the phone', agent: 'an agent' };

/** Maps an issue kind to how serious it is. */
export function severityFor(kind: IssueKind): Severity {
  return SEVERITY[kind];
}

/** Normalises a blocked requirement so AI-chosen step names do not split one clause's channel issue. */
function requirementKeyOf(requirement: string): string {
  return /^step:.+:channel$/.test(requirement) ? 'step:channel' : requirement;
}

/** Builds the issue key a journey adds a witness to, or undefined when it adds none. */
export function issueKeyOf(journey: Journey): string | undefined {
  if (journey.outcome === 'blocked' && journey.blockedBy) {
    return `${journey.blockedBy.clauseId}:${requirementKeyOf(journey.blockedBy.requirement)}`;
  }
  const cause = journey.unknownCause;
  if (journey.outcome !== 'unknown' || cause?.kind !== 'policy_unclear') return undefined;
  if (!cause.clauseId || !cause.ruleId) return undefined;
  return `${cause.clauseId}:unclear:${cause.ruleId}`;
}

/** Describes the issue a journey belongs to, or undefined when it has none. */
function candidateOf(journey: Journey): Candidate | undefined {
  const key = issueKeyOf(journey);
  if (!key) return undefined;
  const { blockedBy, unknownCause } = journey;
  if (blockedBy) return { key, kind: 'no_route', clauseId: blockedBy.clauseId, ruleId: blockedBy.ruleId, requirement: blockedBy.requirement, witnessIds: [] };
  return { key, kind: 'unclear_rule', clauseId: unknownCause?.clauseId ?? '', ruleId: unknownCause?.ruleId, requirement: 'unclear', witnessIds: [] };
}

/** Collects the candidates from all journeys, in first-seen order, with their witnesses. */
function collectCandidates(journeys: Journey[]): Candidate[] {
  const found = new Map<string, Candidate>();
  for (const journey of journeys) {
    const candidate = candidateOf(journey);
    if (!candidate) continue;
    const entry = found.get(candidate.key) ?? candidate;
    if (!entry.witnessIds.includes(journey.citizenId)) entry.witnessIds.push(journey.citizenId);
    found.set(entry.key, entry);
  }
  return [...found.values()];
}

/** Lists the clauses whose reading is unclear and whose question was answered "not sure". */
function findWordingClauses(model: PolicyModel): ClauseId[] {
  const unclear = model.readings.filter(reading => reading.status === 'unclear').map(reading => reading.clauseId);
  const unsure = new Set(model.questions.filter(q => q.answer?.kind === 'not_sure').map(q => q.clauseId));
  return unclear.filter(clauseId => unsure.has(clauseId));
}

/** Adds a wording candidate for each not-sure unclear clause that no other issue covers. */
function addWordingCandidates(candidates: Candidate[], model: PolicyModel, previous: Issue[]): Candidate[] {
  const covered = new Set([...candidates.map(c => c.clauseId), ...previous.filter(i => i.kind !== 'wording').map(i => i.clauseId)]);
  const wording = findWordingClauses(model).filter(clauseId => !covered.has(clauseId));
  return [...candidates, ...wording.map(clauseId => ({ key: `${clauseId}:wording`, kind: 'wording' as const, clauseId, requirement: 'wording', witnessIds: [] }))];
}

/** A step's name as a title reads it: any leading number such as "1 - " dropped, and the first letter capitalised. */
function stepLabel(stepName: string): string {
  const name = stepName.replace(/^\s*\d+\s*[-.:)]\s*/, '').trim() || stepName.trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Writes the plain-English title for an issue from a code template. */
function titleFor(candidate: Candidate, model: PolicyModel): string {
  const { clauseId, requirement } = candidate;
  const rule = model.rules.find(r => r.id === candidate.ruleId);
  if (candidate.kind === 'wording') return `Clause ${clauseId} wording is unclear`;
  if (candidate.kind === 'unclear_rule') {
    const proxy = rule?.kind === 'step' && rule.proxyAllowed === 'unknown';
    return proxy ? `Clause ${clauseId} doesn't say whether someone can act for the recipient` : `Clause ${clauseId} leaves this rule unclear`;
  }
  if (requirement === 'on_recipient_list') return 'People not on the recipient list have no way to appeal';
  if (requirement === 'procedural_barrier') return `Clause ${clauseId} creates a practical or procedural barrier`;
  if (rule?.kind === 'step' && requirement.endsWith(':channel')) {
    return `“${stepLabel(rule.stepName)}” can only be done through ${rule.channels.map(c => CHANNEL_WORDS[c]).join(' or ')}`;
  }
  return `Some people are blocked by clause ${clauseId}`;
}

/** Works out the status of an issue that has witnesses in this version. */
function nextStatus(issue: Issue, version: number): IssueStatus {
  if (issue.status === 'fixed') return 'reopened';
  if (issue.status === 'new' && version > issue.firstSeenVersion) return 'open';
  return issue.status;
}

/** Adds a history entry only when the version and status differ from the last one. */
function extendHistory(history: Issue['history'], version: number, status: IssueStatus): Issue['history'] {
  const last = history[history.length - 1];
  return last?.version === version && last.status === status ? history : [...history, { version, status }];
}

/** Refreshes an existing issue with this run's witnesses. */
function updateIssue(issue: Issue, candidate: Candidate, input: GroupInput): Issue {
  const status = nextStatus(issue, input.version);
  const title = titleFor(candidate, input.model);
  return { ...issue, title, witnessIds: candidate.witnessIds, status, history: extendHistory(issue.history, input.version, status) };
}

/** Creates a brand-new issue with the given id. */
function createIssue(candidate: Candidate, id: string, input: GroupInput): Issue {
  return {
    id, key: candidate.key, kind: candidate.kind, severity: severityFor(candidate.kind), type: 'confirmed',
    title: titleFor(candidate, input.model), clauseId: candidate.clauseId, witnessIds: candidate.witnessIds,
    firstSeenVersion: input.version, status: 'new', history: [{ version: input.version, status: 'new' }],
  };
}

/** Finds the highest CZ-nnn number among the issues, or 0 when there are none. */
function highestIdNumber(issues: Issue[]): number {
  const numbers = issues.map(issue => /^CZ-(\d+)$/.exec(issue.id)?.[1]).map(digits => Number(digits ?? 0));
  return Math.max(0, ...numbers);
}

/** Formats an issue id from its number. */
function formatId(n: number): string {
  return `CZ-${String(n).padStart(3, '0')}`;
}

/** Groups journeys into issues, keeping ids and history from the previous register. */
export function groupIssues(input: GroupInput): Issue[] {
  const { previous } = input;
  const candidates = addWordingCandidates(collectCandidates(input.journeys), input.model, previous);
  const found = new Map(candidates.filter(c => c.witnessIds.length > 0).map(c => [c.key, c]));
  const kept = previous.map(issue => {
    const candidate = issue.type === 'confirmed' ? found.get(issue.key) : undefined;
    if (candidate) return updateIssue(issue, candidate, input);
    return issue.type === 'confirmed' ? { ...issue, witnessIds: [] } : issue;
  });
  const known = new Set(previous.filter(i => i.type === 'confirmed').map(i => i.key));
  let next = highestIdNumber(previous);
  const created = candidates.filter(c => !known.has(c.key)).map(c => createIssue(c, formatId(++next), input));
  return [...kept, ...created].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}
