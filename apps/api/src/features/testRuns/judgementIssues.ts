import {
  describeCitizen, ok, severityFor,
  type AiCall, type Citizen, type Issue, type Journey, type PolicyModel, type Result,
} from '@civic/core';
import { judgeUnknown, type Judgement } from '../../services/ai/citizenReasoner.js';
import { describeForJudge } from '../../services/ai/judgeDescription.js';
import { runLimits } from '../../services/appSettings.js';

// "Needs your judgement" issues: the AI's view on journeys the rules left unknown because the policy is unclear.
// They sit beside the confirmed issues from groupIssues and never change an outcome. An issue is keyed by what the
// judge sees (clause, rule, factor levels and code labels), never by a citizen id, a name or a raw value. One person
// per key is judged, every unclear citizen with that key is a witness, and a later round or run that sees the same
// description keeps the issue's id, status and history.

export type Failure = Extract<Result<unknown>, { ok: false }>;
export interface Case { citizen: Citizen; journey: Journey }
export interface KeyedCase extends Case { key: string }
// backup is true when the backup AI model wrote the judgement because the main model was down.
export interface JudgedCase extends KeyedCase { judgement: Judgement; backup?: boolean }
export interface JudgeRequest { model: PolicyModel; cases: KeyedCase[]; beforeCall: () => Failure | undefined; log: (call: AiCall) => void }
export interface MergeInput { register: Issue[]; judged: JudgedCase[]; unclear: KeyedCase[]; version: number }
interface Batch { judged: JudgedCase[]; failure?: Failure }

const ASSESSMENT_WORDS: Record<Judgement['assessment'], string> = {
  likely_route: 'Likely has a way to claim',
  likely_blocked: 'Likely blocked',
  cannot_tell: "Can't tell",
};

/** Names the judgement issue of one case by what the judge sees: clause, rule, factor levels and code labels. */
function judgementKey(model: PolicyModel, item: Case): string {
  const cause = item.journey.unknownCause;
  const { levels, labels } = describeForJudge(model, item.citizen);
  return `${cause?.clauseId ?? ''}:judgement:${cause?.ruleId ?? ''}|${levels.join(', ')}|${labels.join('; ')}`;
}

/** Lists the policy_unclear journeys among the tested cases, in test order, each with its judgement key. */
export function unclearCases(model: PolicyModel, tested: Case[]): KeyedCase[] {
  return tested.filter((item) => item.journey.unknownCause?.kind === 'policy_unclear')
    .map((item) => ({ ...item, key: judgementKey(model, item) }));
}

/** Picks the cases to judge next: the first case of each key not judged yet, up to the limit the run has left. */
export function pickUnclear(unclear: KeyedCase[], judged: JudgedCase[], limit: number): KeyedCase[] {
  const done = new Set(judged.map((item) => item.key));
  const firsts = new Map<string, KeyedCase>();
  for (const item of unclear) if (!done.has(item.key) && !firsts.has(item.key)) firsts.set(item.key, item);
  return [...firsts.values()].slice(0, Math.max(0, limit - judged.length));
}

/** Asks the AI for its view on one case; every call it pays for goes to the log. */
async function judgeOne(request: JudgeRequest, item: KeyedCase): Promise<Result<JudgedCase>> {
  const judged = await judgeUnknown({ model: request.model, citizen: item.citizen, journey: item.journey }, request.log);
  if (!judged.ok) return judged;
  request.log(judged.data.call);
  return ok({ ...item, judgement: judged.data.data, ...(judged.data.call.backup ? { backup: true } : {}) });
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

/** Writes the title from code labels, as in "Clause 10 can't decide this case: can't use the app". */
function titleFor(item: Case): string {
  const clause = `Clause ${item.journey.unknownCause?.clauseId ?? ''} can't decide this case`;
  const labels = describeCitizen(item.citizen).map((label) => label.charAt(0).toLowerCase() + label.slice(1));
  return labels.length > 0 ? `${clause}: ${labels.join(', ')}` : clause;
}

const BACKUP_NOTE = ' Written by the backup AI model while the main one was unavailable, so check it with extra care.';

/** Writes the AI note: its view in plain words, its reasoning, the clauses it relied on, and whether the backup model wrote it. */
function noteFor(item: JudgedCase): string {
  const { judgement } = item;
  const clauses = judgement.clauseIds.length > 0 ? ` Clauses relied on: ${judgement.clauseIds.join(', ')}.` : '';
  return `${ASSESSMENT_WORDS[judgement.assessment]}. ${judgement.reasoning}${clauses}${item.backup ? BACKUP_NOTE : ''}`;
}

/** Lists the witnesses of each key: every unclear citizen with that key, in test order. */
function witnessesByKey(unclear: KeyedCase[]): Map<string, string[]> {
  const witnesses = new Map<string, string[]>();
  for (const item of unclear) witnesses.set(item.key, [...(witnesses.get(item.key) ?? []), item.citizen.id]);
  return witnesses;
}

/** Creates the judgement issue for one judged key. */
function createJudgement(item: JudgedCase, id: string, witnessIds: string[], version: number): Issue {
  return {
    id, key: item.key, kind: 'unclear_rule', severity: severityFor('unclear_rule'), type: 'judgement',
    title: titleFor(item), clauseId: item.journey.unknownCause?.clauseId ?? '', witnessIds,
    firstSeenVersion: version, status: 'new', history: [{ version, status: 'new' }], aiNote: noteFor(item),
  };
}

/** Refreshes an earlier judgement issue: its witnesses always, its title and note only when this run judged it.
 * Its id, status and history never change. */
function refreshJudgement(issue: Issue, item: JudgedCase | undefined, witnessIds: string[]): Issue {
  if (!item) return { ...issue, witnessIds };
  return { ...issue, title: titleFor(item), witnessIds, aiNote: noteFor(item) };
}

/** Finds the highest CZ-nnn number among the issues, or 0 when there are none. */
function highestIdNumber(issues: Issue[]): number {
  return Math.max(0, ...issues.map((issue) => Number(/^CZ-(\d+)$/.exec(issue.id)?.[1] ?? 0)));
}

/** Adds the run's judgement issues to a grouped register: a key seen before keeps its id, a new one takes the next id. */
export function mergeJudgements(input: MergeInput): Issue[] {
  const { register, judged, version } = input;
  const witnesses = witnessesByKey(input.unclear);
  const byKey = new Map(judged.map((item) => [item.key, item]));
  const kept = register.map((issue) => (issue.type === 'judgement'
    ? refreshJudgement(issue, byKey.get(issue.key), witnesses.get(issue.key) ?? []) : issue));
  const known = new Set(register.map((issue) => issue.key));
  let next = highestIdNumber(register);
  const created = judged.filter((item) => !known.has(item.key))
    .map((item) => createJudgement(item, `CZ-${String(++next).padStart(3, '0')}`, witnesses.get(item.key) ?? [], version));
  return [...kept, ...created].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}
