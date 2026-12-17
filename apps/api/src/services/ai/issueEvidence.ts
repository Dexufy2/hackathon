import { issueKeyOf, type Citizen, type Issue, type Journey, type PolicyModel, type Run } from '@civic/core';
import { describeForJudge } from './judgeDescription.js';

// What "Fix all" tells the AI about why test citizens were stuck at each issue, as a few short counted lines. An issue
// the AI simulation found gets the lines the simulation wrote, from the newest test run with journeys of the same
// issue key (a later discovery round has none); an issue the rules found gets its current test citizens' factor levels;
// a judgement issue gets its stored AI note. Never a citizen's id or story: a line that names its own citizen (by id or
// a part of the name) is dropped, though other free text the simulation wrote passes through; a person from an
// uploaded list (private_row) is only counted, and a person no longer in the suite gives no text. No run, or nothing
// to say, gives no lines at all.

/** The issues to explain, with the test runs that have journeys, newest first. */
export interface EvidenceInput { issues: Issue[]; model: PolicyModel; baseVersion: number; runs: Run[]; suite: Citizen[] }
/** Evidence lines per issue id; an issue with nothing to say has no entry. */
export type IssueEvidence = Map<string, string[]>;

const MAX_BARRIER_LINES = 10;
const MAX_LEVEL_GROUPS = 5;
const MAX_NOTE = 400;
const MAX_LINE = 160;
/** The most evidence text one prompt carries, in characters, so the request stays small. */
export const MAX_EVIDENCE_CHARS = 8000;
// Words that join names ("bin", "binti") are too common to mark a line as naming its citizen.
const NAME_JOINERS = new Set(['bin', 'binti', 'anak', 'a/l', 'a/p', 'van', 'von', 'de']);
// Issue keys the AI simulation makes: a practical barrier, or a clause unclear in practice.
const SIMULATION_KEY = /:procedural_barrier$|:unclear:sim:/;

/** Collapses a line to one row of at most 160 characters. */
function oneLine(text: string, max = MAX_LINE): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/** Says "1 person" or "n people". */
function people(count: number): string {
  return count === 1 ? '1 person' : `${count} people`;
}

/** Says whether a line names the citizen it was written about, by id or by a part of the name. */
function namesCitizen(line: string, citizen: Citizen | undefined): boolean {
  if (!citizen) return false;
  const lower = line.toLowerCase();
  if (lower.includes(citizen.id.toLowerCase())) return true;
  const parts = citizen.name.toLowerCase().split(/[\s,.'"()]+/).filter((part) => part.length >= 3 && !NAME_JOINERS.has(part));
  return parts.some((part) => new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(lower));
}

/** The safe lines the simulation wrote for one journey, once each: what it found unclear, or the practical barriers. */
function barrierLinesOf(journey: Journey, citizen: Citizen): string[] {
  const note = journey.simulation;
  if (!note) return [];
  const unclear = note.flag === 'unclear_clause' && note.unclearClauseNote ? [note.unclearClauseNote] : [];
  const written = unclear.length > 0 ? unclear : note.practicalBarriers;
  const lines = written.map((line) => oneLine(line)).filter((line) => line && !namesCitizen(line, citizen));
  return [...new Set(lines)];
}

/** Says how many people from the uploaded list were counted but left out of the details. */
function privateLine(count: number): string[] {
  return count > 0 ? [`${people(count)} from the uploaded list (counted only; their details are not sent).`] : [];
}

/** Lists the most common groups with how many people each is true of, most common first, and says what was left out. */
function topGroups(counts: Map<string, number>, max: number, quote: boolean): string[] {
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  const shown = sorted.slice(0, max).map(([text, count]) => `${people(count)}: ${quote ? `"${text}"` : text}`);
  const rest = sorted.slice(max);
  if (rest.length === 0) return shown;
  // A person can have several barrier lines, so left-out lines are counted as lines, not people.
  if (quote) return [...shown, `${rest.length} more ${rest.length === 1 ? 'line' : 'lines'} not shown.`];
  return [...shown, `${people(rest.reduce((sum, [, count]) => sum + count, 0))} more in other groups.`];
}

/** The newest run with journeys of the issue's key, and those journeys; undefined when no run has any. */
function runWithIssue(issue: Issue, runs: Run[]): { run: Run; journeys: Journey[] } | undefined {
  for (const run of runs) {
    const journeys = run.journeys.filter((journey) => issueKeyOf(journey) === issue.key);
    if (journeys.length > 0) return { run, journeys };
  }
  return undefined;
}

/** Lines the simulation wrote with how many people each was written for, from the newest run with the issue's key. */
function simulationEvidence(issue: Issue, input: EvidenceInput, byId: Map<string, Citizen>): string[] {
  const found = runWithIssue(issue, input.runs);
  if (!found) return [];
  const counts = new Map<string, number>();
  let fromList = 0;
  for (const journey of found.journeys) {
    const citizen = byId.get(journey.citizenId);
    if (!citizen) continue; // no longer in the suite, so its text can't be checked for a name
    if (citizen.origin === 'private_row') { fromList += 1; continue; }
    for (const line of barrierLinesOf(journey, citizen)) counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  const lines = [...topGroups(counts, MAX_BARRIER_LINES, true), ...privateLine(fromList)];
  if (lines.length === 0) return [];
  const who = people(found.journeys.length);
  const head = issue.key.includes(':unclear:sim:')
    ? `What the test simulation found unclear for the ${who} it could not decide here`
    : `Barriers the test simulation wrote for the ${who} it stopped here`;
  const older = found.run.version < input.baseVersion;
  const label = older ? `${head}, seen when testing version ${found.run.version}; the current text may already fix it:` : `${head}:`;
  return [label, ...lines];
}

/** The issue's current test citizens grouped by their factor levels, with how many share each group. */
function levelEvidence(issue: Issue, input: EvidenceInput, byId: Map<string, Citizen>): string[] {
  const counts = new Map<string, number>();
  let fromList = 0;
  for (const id of issue.witnessIds) {
    const citizen = byId.get(id);
    if (!citizen) continue;
    if (citizen.origin === 'private_row') { fromList += 1; continue; }
    const { levels } = describeForJudge(input.model, citizen);
    const group = levels.length > 0 ? levels.join(', ') : 'no levels recorded';
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  const lines = [...topGroups(counts, MAX_LEVEL_GROUPS, false), ...privateLine(fromList)];
  return lines.length > 0 ? ['Test citizens still affected, by test levels:', ...lines] : [];
}

/** The evidence lines for one issue, by how the issue was found. */
function evidenceFor(issue: Issue, input: EvidenceInput, byId: Map<string, Citizen>): string[] {
  if (issue.type === 'judgement') {
    const note = issue.aiNote ? oneLine(issue.aiNote, MAX_NOTE) : '';
    return note ? [`The AI judge's note: "${note}"`] : [];
  }
  if (SIMULATION_KEY.test(issue.key)) return simulationEvidence(issue, input, byId);
  return levelEvidence(issue, input, byId);
}

/** Builds each issue's evidence from the test runs, whole issues in order until about 8 KB; empty with no run. */
export function buildIssueEvidence(input: EvidenceInput): IssueEvidence {
  const evidence: IssueEvidence = new Map();
  if (input.runs.length === 0) return evidence;
  const byId = new Map(input.suite.map((citizen) => [citizen.id, citizen]));
  let used = 0;
  for (const issue of input.issues) {
    const lines = evidenceFor(issue, input, byId);
    const size = lines.reduce((sum, line) => sum + line.length + 1, 0);
    if (lines.length === 0 || used + size > MAX_EVIDENCE_CHARS) continue;
    evidence.set(issue.id, lines);
    used += size;
  }
  return evidence;
}
