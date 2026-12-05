import {
  describeCitizen, ok, severityFor,
  type AiCall, type Citizen, type Issue, type Journey, type PolicyModel, type Result,
} from '@civic/core';
import { judgeUnknown, type Judgement } from '../../services/ai/citizenReasoner.js';
import { runLimits } from '../../services/appSettings.js';

// "Needs your judgement" issues: the AI's view on journeys the rules left unknown because the policy is unclear.
// They sit beside the confirmed issues from groupIssues and never change an outcome. One judged journey is one
// issue, keyed by its clause and citizen, so a later run that judges the same case keeps the issue's id.

export type Failure = Extract<Result<unknown>, { ok: false }>;
export interface Case { citizen: Citizen; journey: Journey }
export interface JudgedCase extends Case { judgement: Judgement }
export interface JudgeRequest { model: PolicyModel; cases: Case[]; beforeCall: () => Failure | undefined; log: (call: AiCall) => void }
interface Batch { judged: JudgedCase[]; failure?: Failure }

const ASSESSMENT_WORDS: Record<Judgement['assessment'], string> = {
  likely_route: 'Likely has a way to claim',
  likely_blocked: 'Likely blocked',
  cannot_tell: "Can't tell",
};

/** Picks the cases to judge next: policy_unclear journeys not judged yet, in test order, up to the limit left. */
export function pickUnclear(tested: Case[], judged: JudgedCase[], limit: number): Case[] {
  const done = new Set(judged.map((item) => item.citizen.id));
  const open = tested.filter(({ citizen, journey }) => journey.unknownCause?.kind === 'policy_unclear' && !done.has(citizen.id));
  return open.slice(0, Math.max(0, limit - judged.length));
}

/** Asks the AI for its view on one case; every call it pays for goes to the log. */
async function judgeOne(request: JudgeRequest, item: Case): Promise<Result<JudgedCase>> {
  const judged = await judgeUnknown({ model: request.model, citizen: item.citizen, journey: item.journey }, request.log);
  if (!judged.ok) return judged;
  request.log(judged.data.call);
  return ok({ ...item, judgement: judged.data.data });
}

/** Judges cases with at most aiConcurrency in flight, checking before each call; starts none after a stop or failure. */
export async function judgeCases(request: JudgeRequest): Promise<Batch> {
  const results: (JudgedCase | undefined)[] = [];
  let failure: Failure | undefined;
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < request.cases.length && !failure) {
      const index = next++;
      failure = request.beforeCall();
      const item = request.cases[index];
      if (failure || !item) return;
      const result = await judgeOne(request, item);
      if (result.ok) results[index] = result.data;
      else failure ??= result;
    }
  };
  await Promise.all(Array.from({ length: runLimits.aiConcurrency }, worker));
  const judged = results.filter((item): item is JudgedCase => item !== undefined);
  return failure ? { judged, failure } : { judged };
}

/** Names the judgement issue of one case: its clause and its citizen. */
function judgementKey(item: Case): string {
  return `${item.journey.unknownCause?.clauseId ?? ''}:judgement:${item.citizen.id}`;
}

/** Writes the title from code labels, as in "Clause 10 can't decide this case: can't use the app". */
function titleFor(item: Case): string {
  const clause = `Clause ${item.journey.unknownCause?.clauseId ?? ''} can't decide this case`;
  const labels = describeCitizen(item.citizen).map((label) => label.charAt(0).toLowerCase() + label.slice(1));
  return labels.length > 0 ? `${clause}: ${labels.join(', ')}` : clause;
}

/** Writes the AI note: its view in plain words, its reasoning, and the clauses it relied on. */
function noteFor(judgement: Judgement): string {
  const clauses = judgement.clauseIds.length > 0 ? ` Clauses relied on: ${judgement.clauseIds.join(', ')}.` : '';
  return `${ASSESSMENT_WORDS[judgement.assessment]}. ${judgement.reasoning}${clauses}`;
}

/** Creates the judgement issue for one judged case. */
function createJudgement(item: JudgedCase, id: string, version: number): Issue {
  return {
    id, key: judgementKey(item), kind: 'unclear_rule', severity: severityFor('unclear_rule'), type: 'judgement',
    title: titleFor(item), clauseId: item.journey.unknownCause?.clauseId ?? '', witnessIds: [item.citizen.id],
    firstSeenVersion: version, status: 'new', history: [{ version, status: 'new' }], aiNote: noteFor(item.judgement),
  };
}

/** Refreshes an earlier judgement issue with this run's view, or leaves it with no witnesses when this run didn't judge it. */
function refreshJudgement(issue: Issue, item: JudgedCase | undefined): Issue {
  if (!item) return { ...issue, witnessIds: [] };
  return { ...issue, title: titleFor(item), witnessIds: [item.citizen.id], aiNote: noteFor(item.judgement) };
}

/** Finds the highest CZ-nnn number among the issues, or 0 when there are none. */
function highestIdNumber(issues: Issue[]): number {
  return Math.max(0, ...issues.map((issue) => Number(/^CZ-(\d+)$/.exec(issue.id)?.[1] ?? 0)));
}

/** Adds the run's judgement issues to a grouped register: a key seen before keeps its id, a new one takes the next id. */
export function mergeJudgements(register: Issue[], judged: JudgedCase[], version: number): Issue[] {
  const byKey = new Map(judged.map((item) => [judgementKey(item), item]));
  const kept = register.map((issue) => (issue.type === 'judgement' ? refreshJudgement(issue, byKey.get(issue.key)) : issue));
  const known = new Set(register.map((issue) => issue.key));
  let next = highestIdNumber(register);
  const created = judged.filter((item) => !known.has(judgementKey(item)))
    .map((item) => createJudgement(item, `CZ-${String(++next).padStart(3, '0')}`, version));
  return [...kept, ...created].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}
