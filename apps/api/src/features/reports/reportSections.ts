import {
  MICROSIM_CAVEAT, describeCitizen, runJourney,
  type Citizen, type FactorKey, type ImpactDelta, type Issue, type Journey, type PolicyVersion, type PopulationImpact,
  type Project, type RetestResult, type Run, type SavedReport, type Severity, type Situation,
} from '@civic/core';
import {
  INTENT_WORDS, MOVE_WORDS, MOVES, OUTCOME_WORDS, OUTCOMES, SEVERITY_WORDS, statusFact,
  assumedCoverageLines, buildLimits, changeName, countMoves, countOutcomes, latestConfirmed, plural, retestWorse, signOffs, sortIssues,
  untestedClauses, withDelta,
  type ReportContext,
} from './reportFacts.js';
import { withThousandsCommas } from '../../utils/numberText.js';

// The impact report's 9 sections, built by code from the project each time it is read, so every number comes from the
// project. Only the Summary is AI-written: its body is the saved AI summary and its list the saved recommendations.
// People appear only by id, code labels and outcome words, never by name, story or raw value.

export interface ReportTable { columns: string[]; rows: string[][] }
export interface ReportSection { title: string; aiWritten: boolean; body: string; list?: string[]; table?: ReportTable }

const NOT_TESTED = 'Not tested yet.';
const ASSUMED_DELTA = "Who qualifies depends on facts the app can't check, so the Blocked changes are upper bounds: they hold only for households that qualify.";
const NONE = '—';
const EXAMPLE_LIMIT = 3;
const SEVERITIES: Severity[] = ['critical', 'medium', 'low'];
const ORIGINS: Citizen['origin'][] = ['stratified', 'pairwise', 'architect', 'private_row'];
const ORIGIN_WORDS: Record<Citizen['origin'], string> = {
  stratified: 'OpenDOSM-grounded simulated citizens',
  pairwise: 'Built by code for each situation',
  architect: 'Edge cases proposed by the AI',
  private_row: 'From your own list',
};

// Each level of a factor as it would follow "Someone who"; a state reads as "lives in" its name.
const LEVEL_WORDS: Record<Exclude<FactorKey, 'state'>, Record<string, string>> = {
  incomeBand: { below: 'earns below the limit', at: 'earns exactly the limit', above: 'earns above the limit' },
  ageBand: { below: 'is younger than the age limit', at: 'is exactly the age limit', above: 'is older than the age limit' },
  appAccess: { usable: 'can use the app', not_usable: "can't use the app", unknown: 'may or may not be able to use the app' },
  counterReachable: { true: 'can reach a counter', false: "can't reach a counter" },
  hasHelper: { true: 'has someone who can help', false: 'has nobody who can help' },
  onRecipientList: { true: 'is on the recipient list', false: 'is not on the recipient list' },
  actsOnDay: { in_window: 'acts in time', after_deadline: 'acts after the deadline' },
};

const WHEN = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kuala_Lumpur',
});

/** Writes a date and time in Malaysian time, as in "5 Dec 2026, 08:00". */
function formatWhen(iso: string): string {
  return WHEN.format(new Date(iso));
}

/** Gives a list field only when it has lines, so an empty list never reaches the report. */
function listOf(lines: string[]): { list?: string[] } {
  return lines.length > 0 ? { list: lines } : {};
}

/** Summary: the saved AI summary and recommendations, marked AI-written; the body is empty until it is written. Long
 * numbers read with thousands commas, also in summaries saved before the writer added them. */
function summarySection(saved: SavedReport | undefined): ReportSection {
  const section = { title: 'Summary', aiWritten: true, body: withThousandsCommas(saved?.summary ?? '') };
  return { ...section, ...listOf((saved?.recommendations ?? []).map(withThousandsCommas)) };
}

/** Says whose wording a version uses: the PDF's, the AI's word for word, or the officer's. */
function wordingOf(version: PolicyVersion): string {
  if (version.aiSuggested) return 'Suggested by AI';
  return version.editedClauseIds.length > 0 ? 'Written by you' : 'From the PDF';
}

/** Describes one version: when it was confirmed, what the change does, which clauses, whose wording and the note. */
function versionRow(version: PolicyVersion): string[] {
  const changes = (version.intent ?? []).map((intent) => INTENT_WORDS[intent]).join('; ');
  const edited = version.editedClauseIds.length > 0;
  return [
    `Version ${version.number}`, version.confirmedAt ? formatWhen(version.confirmedAt) : 'Not confirmed',
    changes || (edited ? NONE : 'The uploaded policy'), version.editedClauseIds.join(', ') || NONE, wordingOf(version),
    version.intentNote ?? NONE,
  ];
}

/** Policy and versions: every version with its confirmation, what it changed and whose wording it used. */
function versionsSection(project: Project): ReportSection {
  const title = 'Policy and versions';
  if (project.versions.length === 0) return { title, aiWritten: false, body: 'No policy uploaded yet.' };
  const confirmed = latestConfirmed(project);
  const latest = confirmed ? `Version ${confirmed.number} is the latest confirmed reading.` : 'No reading is confirmed yet.';
  const body = `${project.pdfName ?? 'The policy'} has ${plural(project.versions.length, 'version')}. ${latest}`;
  const columns = ['Version', 'Confirmed', 'What the change does', 'Clauses changed', 'Wording', 'Your note'];
  return { title, aiWritten: false, body, table: { columns, rows: project.versions.map(versionRow) } };
}

/** Says where the test citizens live, or which list they were built from. */
function populationSentence(project: Project, context: ReportContext): string {
  const population = project.population;
  if (population?.mode === 'private') {
    return ` They were built from your own list of ${plural(population.rowCount, 'person', 'people')} (${population.fileName}).`;
  }
  const names = (population?.states ?? []).map((code) => context.stateNames[code] ?? code);
  return names.length > 0 ? ` They live in ${names.join(', ')}.` : '';
}

/** Counts one group of journeys by outcome, as a table row ending with the total. */
function outcomeRow(label: string, journeys: Journey[]): string[] {
  const counts = countOutcomes(journeys);
  return [label, ...OUTCOMES.map((outcome) => String(counts[outcome])), String(journeys.length)];
}

/** Counts the run's outcomes for each kind of test citizen, then for everyone. */
function originTable(project: Project, run: Run): ReportTable {
  const originOf = new Map(project.suite.map((citizen) => [citizen.id, citizen.origin]));
  const groups = ORIGINS.map((origin) => ({ origin, journeys: run.journeys.filter((j) => originOf.get(j.citizenId) === origin) }));
  const rows = groups.filter((group) => group.journeys.length > 0).map((group) => outcomeRow(ORIGIN_WORDS[group.origin], group.journeys));
  const columns = ['Test citizens', ...OUTCOMES.map((outcome) => OUTCOME_WORDS[outcome]), 'Total'];
  return { columns, rows: [...rows, outcomeRow('Everyone', run.journeys)] };
}

/** Formats a signed household or percentage-point delta with an explicit + or - sign. */
function formatSigned(value: number, suffix = ''): string {
  const formatted = Math.abs(value).toLocaleString('en-US');
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${formatted}${suffix}`;
}

/** Summarizes OpenDOSM-weighted projected Malaysian household outcomes and top vulnerable-group impacts. */
function populationImpactLines(impact: PopulationImpact): string[] {
  const { overall, totalHouseholds, dataYear, vulnerableGroups } = impact;
  const sampleNote = impact.method === 'statistical_microsimulation'
    ? `, modelled from ${impact.sampleSize.toLocaleString('en-US')} synthetic profiles`
    : '';
  const overallLine =
    `Projected Malaysian households (${totalHouseholds.toLocaleString('en-US')} total, DOSM ${dataYear}${sampleNote}): ` +
    `${overall.eligible.households.toLocaleString('en-US')} (${overall.eligible.pct}%) ${OUTCOME_WORDS.route_open}, ` +
    `${overall.blocked.households.toLocaleString('en-US')} (${overall.blocked.pct}%) ${OUTCOME_WORDS.blocked}, ` +
    `${overall.notCovered.households.toLocaleString('en-US')} (${overall.notCovered.pct}%) ${OUTCOME_WORDS.excluded}, ` +
    `${overall.unclear.households.toLocaleString('en-US')} (${overall.unclear.pct}%) ${OUTCOME_WORDS.unknown}.`;
  const groupLines = vulnerableGroups
    .filter((group) => group.sampleSize > 0)
    .slice(0, 5)
    .map(
      (group) =>
        `${group.label.includes(group.labelBm) ? group.label : `${group.label} (${group.labelBm})`}: ` +
        `${group.outcomes.eligible.households.toLocaleString('en-US')} (${group.outcomes.eligible.pct}%) ${OUTCOME_WORDS.route_open}, ` +
        `${group.outcomes.blocked.households.toLocaleString('en-US')} (${group.outcomes.blocked.pct}%) ${OUTCOME_WORDS.blocked} ` +
        `out of ${group.projectedHouseholds.toLocaleString('en-US')} households.`,
    );
  const caveatLine = impact.caveat
    ? [impact.caveat]
    : impact.method === 'statistical_microsimulation'
      ? [MICROSIM_CAVEAT]
      : [];
  return [overallLine, ...assumedCoverageLines(impact), ...groupLines, ...caveatLine];
}

/** Summarizes Before vs. After projected Malaysian household changes between two policy versions; when either side
 * assumed who qualifies, says the Blocked changes are upper bounds. */
function impactDeltaLines(delta: ImpactDelta): string[] {
  const assumed = delta.assumedCoverage ? [ASSUMED_DELTA] : [];
  return [
    `Projected household delta (V${delta.fromVersion} to V${delta.toVersion}): ` +
    `${formatSigned(delta.eligibleHouseholdsDelta)} (${formatSigned(delta.eligiblePctDelta, ' pp')}) ${OUTCOME_WORDS.route_open}, ` +
    `${formatSigned(delta.blockedHouseholdsDelta)} (${formatSigned(delta.blockedPctDelta, ' pp')}) ${OUTCOME_WORDS.blocked}, ` +
    `${formatSigned(delta.notCoveredHouseholdsDelta)} (${formatSigned(delta.notCoveredPctDelta, ' pp')}) ${OUTCOME_WORDS.excluded}, ` +
    `${formatSigned(delta.unclearHouseholdsDelta)} (${formatSigned(delta.unclearPctDelta, ' pp')}) ${OUTCOME_WORDS.unknown}.`,
    ...assumed,
  ];
}

/** Who was tested: the latest run's citizens by where they came from and their outcome, and the data behind them. */
function testedSection(project: Project, context: ReportContext): ReportSection {
  const title = 'Who was tested';
  const sourceLines = context.dataSources.map((source) => `Data source: ${source}`);
  const run = project.runs.at(-1);
  if (!run) return { title, aiWritten: false, body: NOT_TESTED, ...listOf(sourceLines) };
  const unfinished = run.status === 'done' ? '' : ' This run did not finish.';
  const body = `We tested ${plural(run.journeys.length, 'citizen')} on version ${run.version}.${populationSentence(project, context)}${unfinished}`;
  const impactLines = context.populationImpact ? populationImpactLines(context.populationImpact) : [];
  return { title, aiWritten: false, body, ...listOf([...sourceLines, ...impactLines]), table: originTable(project, run) };
}

/** Describes one issue as a table row; a judgement issue says it needs the officer's judgement. */
function issueRow(issue: Issue, currentVersion: number | undefined): string[] {
  const judgement = issue.type === 'judgement' ? ' (Needs your judgement)' : '';
  const clause = issue.clauseId ? `Clause ${issue.clauseId}` : NONE;
  return [issue.id, SEVERITY_WORDS[issue.severity], clause, `${issue.title}${judgement}`, statusFact(issue, currentVersion), String(issue.witnessIds.length)];
}

/** Issues by severity: how many of each severity and how many are fixed, then every issue, most severe first. */
function issuesSection(project: Project): ReportSection {
  const title = 'Issues by severity';
  const { issues } = project;
  if (issues.length === 0) return { title, aiWritten: false, body: project.runs.length > 0 ? 'No issues found.' : NOT_TESTED };
  const bySeverity = SEVERITIES.map((severity) => `${issues.filter((issue) => issue.severity === severity).length} ${severity}`);
  const fixed = issues.filter((issue) => issue.status === 'fixed').length;
  const body = `${plural(issues.length, 'issue')}: ${bySeverity.join(', ')}. ${fixed} ${fixed === 1 ? 'is' : 'are'} fixed.`;
  const columns = ['Issue', 'Severity', 'Clause', 'What happens', 'Status', 'People affected'];
  const current = latestConfirmed(project)?.number;
  return { title, aiWritten: false, body, table: { columns, rows: sortIssues(issues).map((issue) => issueRow(issue, current)) } };
}

/** Pairs each open issue, most severe first, with its first witness still in the suite; at most 3. */
function pickExamples(project: Project): { issue: Issue; citizen: Citizen }[] {
  const open = sortIssues(project.issues.filter((issue) => issue.status !== 'fixed'));
  return open.flatMap((issue) => {
    const citizen = issue.witnessIds.map((id) => project.suite.find((candidate) => candidate.id === id)).find((found) => found !== undefined);
    return citizen ? [{ issue, citizen }] : [];
  }).slice(0, EXAMPLE_LIMIT);
}

/** Describes one witness by code labels and the outcome runJourney gives on the version, never by name or raw value. */
function exampleRow(issue: Issue, citizen: Citizen, version: PolicyVersion): string[] {
  const journey = runJourney(version.model, version.number, citizen);
  const clauseId = journey.blockedBy?.clauseId ?? journey.unknownCause?.clauseId;
  const about = describeCitizen(citizen).join('; ') || 'No notable facts';
  return [issue.id, citizen.id, about, OUTCOME_WORDS[journey.outcome], clauseId ? `Clause ${clauseId}` : NONE];
}

/** Examples: one test person for each of up to 3 open issues, most severe first, on the latest confirmed version. */
function examplesSection(project: Project): ReportSection {
  const title = 'Examples';
  const version = latestConfirmed(project);
  if (project.runs.length === 0 || !version) return { title, aiWritten: false, body: NOT_TESTED };
  const rows = pickExamples(project).map(({ issue, citizen }) => exampleRow(issue, citizen, version));
  if (rows.length === 0) return { title, aiWritten: false, body: 'No open issue has a test person to show.' };
  const body = `One test person for each of the most severe open issues, described by code from their facts. The rules engine gave each outcome on version ${version.number}.`;
  return { title, aiWritten: false, body, table: { columns: ['Issue', 'Test person', 'About them', 'Outcome', 'Clause'], rows } };
}

/** Says how the officer decided a retest's side effects and intended changes; nothing when it had none. */
function decisionLines(result: RetestResult): string[] {
  const needed = result.counts.side_effect + result.counts.intended_change;
  if (needed === 0) return [];
  const decisions = result.decisions ?? [];
  const kept = decisions.filter((decision) => decision.decision === 'approve').length;
  const waiting = needed - decisions.length;
  return [`${changeName(result)}: ${kept} marked as intended, ${decisions.length - kept} asked to undo, ${waiting} waiting for your decision.`];
}

/** Says what one retest made worse, in the words the Results screen uses, or that nothing did; more Blocked households
 * read as "up to" when the estimate assumed who qualifies. */
function worseLine(project: Project, result: RetestResult, delta?: ImpactDelta): string {
  const worse = retestWorse(project, result, delta);
  const blocked = worse.moreBlockedHouseholds.toLocaleString('en-US');
  const moreBlocked = withDelta(result, delta).impactDelta?.assumedCoverage
    ? `up to an estimated ${blocked} more households now face a barrier, if they qualify`
    : `an estimated ${blocked} more households now face a barrier`;
  const parts = [
    worse.issues.length > 0 ? `${worse.issues.join(', ')} got worse` : '',
    worse.citizensWhoLostTheirClaim > 0 ? `${plural(worse.citizensWhoLostTheirClaim, 'test citizen')} lost their claim` : '',
    worse.moreBlockedHouseholds > 0 ? moreBlocked : '',
    worse.fewerEligibleHouseholds > 0 ? `${worse.fewerEligibleHouseholds.toLocaleString('en-US')} fewer households can claim` : '',
  ].filter(Boolean);
  return `${changeName(result)}: ${parts.length > 0 ? parts.join('; ') : 'nothing got worse'}.`;
}

/** Counts one retest's moves in the UI words, as a table row ending with its new issues. */
function retestRow(result: RetestResult): string[] {
  const moves = countMoves(result);
  return [changeName(result), ...MOVES.map((move) => String(moves[move])), String(result.newIssueKeys.length)];
}

/** Changes and retest results: each retest's counts in the UI words, and the decisions still to make. */
function retestsSection(project: Project, context: ReportContext): ReportSection {
  const title = 'Changes and retest results';
  const deltaLines = context.impactDelta ? impactDeltaLines(context.impactDelta) : [];
  if (project.retests.length === 0) {
    return deltaLines.length > 0
      ? { title, aiWritten: false, body: 'Projected household comparison across tested versions.', list: deltaLines }
      : { title, aiWritten: false, body: 'No changes retested yet.' };
  }
  const body = 'Each change was retested by replaying every test citizen on the old and the new version, with no AI.';
  const columns = ['Change', ...MOVES.map((move) => MOVE_WORDS[move]), 'New issues'];
  const rows = project.retests.map(retestRow);
  return { title, aiWritten: false, body, ...listOf([...project.retests.map((result) => worseLine(project, result, context.impactDelta)), ...project.retests.flatMap(decisionLines), ...deltaLines]), table: { columns, rows } };
}

/** Describes one level of a factor as it follows "Someone who". */
function levelWords(factor: FactorKey, level: string, context: ReportContext): string {
  if (factor === 'state') return `lives in ${context.stateNames[level] ?? level}`;
  return LEVEL_WORDS[factor][level] ?? `${factor} ${level}`;
}

/** Describes a situation no test person reached, as in "Someone who earns exactly the limit and can't reach a counter." */
function describeSituation({ a, b }: Situation, context: ReportContext): string {
  return `Someone who ${levelWords(a.factor, a.level, context)} and ${levelWords(b.factor, b.level, context)}.`;
}

/** What we did not test: the latest run's situations with no test person, and the clauses the reading couldn't test. */
function untestedSection(project: Project, context: ReportContext): ReportSection {
  const title = 'What we did not test';
  const clauses = untestedClauses(project);
  const run = project.runs.at(-1);
  if (!run) return { title, aiWritten: false, body: NOT_TESTED, ...listOf(clauses) };
  const { total, covered, noData, uncovered } = run.coverage;
  const unmeasured = noData > 0
    ? ` ${plural(noData, 'more situation')} could not be measured, because nobody knows whether those people can use the app.` : '';
  const body = `Test citizens reached ${covered} of ${plural(total, 'situation')}.${unmeasured}`;
  return { title, aiWritten: false, body, ...listOf([...uncovered.map((s) => describeSituation(s, context)), ...clauses]) };
}

/** Sign-off record: every confirmation and decision with its date and time, oldest first. */
function signOffSection(project: Project): ReportSection {
  const title = 'Sign-off record';
  const records = signOffs(project);
  if (records.length === 0) return { title, aiWritten: false, body: 'Nothing signed off yet.' };
  const rows = records.map((record) => [formatWhen(record.at), record.what]);
  return { title, aiWritten: false, body: 'Every confirmation and decision you made, oldest first.', table: { columns: ['When', 'What'], rows } };
}

/** Builds the report's 9 sections, in order, from the project as it is now. The Summary shows the saved summary it is
 * given: the English one unless the caller picks the Bahasa Malaysia one (project.reportMs). */
export function buildSections(project: Project, context: ReportContext, saved: SavedReport | undefined = project.report): ReportSection[] {
  return [
    summarySection(saved), versionsSection(project), testedSection(project, context), issuesSection(project),
    examplesSection(project), retestsSection(project, context), untestedSection(project, context),
    { title: 'Limits of the evidence', aiWritten: false, body: 'Read the results with these limits in mind.', list: buildLimits(project, context) },
    signOffSection(project),
  ];
}
