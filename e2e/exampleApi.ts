import {
  describeCitizen, runJourney,
  type ChangeIntent, type Issue, type IssueStatus, type Journey, type Outcome, type PolicyVersion, type Project,
  type RetestResult, type Severity,
} from '@civic/core';

// Serves the SKAS 2026 example's read routes in e2e tests: trims the fixture to an earlier version when a test asks,
// replays witnesses with @civic/core's runJourney, and builds the 9 report sections in the API's ReportSection shape.

export interface MockReportTable { columns: string[]; rows: string[][] }
export interface MockReportSection { title: string; aiWritten: boolean; body: string; list?: string[]; table?: MockReportTable }
export interface MockReport { sections: MockReportSection[]; writtenAt?: string; stale: boolean }

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, medium: 1, low: 2 };
const OUTCOMES: Outcome[] = ['route_open', 'blocked', 'excluded', 'unknown'];
const OUTCOME_WORDS: Record<Outcome, string> = {
  route_open: 'Can claim', blocked: 'Blocked', excluded: 'Not covered by this policy', unknown: 'Unknown',
};
const SEVERITY_WORDS: Record<Severity, string> = { critical: 'Critical', medium: 'Medium', low: 'Low' };
const STATUS_WORDS: Record<IssueStatus, string> = { new: 'New', open: 'Open', fixed: 'Fixed', reopened: 'Reopened' };
const INTENT_WORDS: Record<ChangeIntent, string> = {
  add_route: 'Add another way to complete a step', change_eligibility: 'Change who qualifies', clarify_wording: 'Make the wording clearer',
};

const EVIDENCE_LIMITS = [
  'Every test citizen is synthetic, with a made-up name. None of them is a real person.',
  'DOSM income figures come in percentile bins, so every share of households is approximate.',
  'A fact nobody knows is marked Unknown and counted. It is never guessed.',
  'Every outcome comes from the rules engine, using the confirmed reading of the policy only. Anything that reading missed was not tested.',
];

/** Returns the example project trimmed to how it stood once version `upTo` was retested, or unchanged when unset. */
export function trimExample(project: Project, upTo?: number): Project {
  if (upTo === undefined) return project;
  const versions = project.versions.filter((version) => version.number <= upTo);
  const retests = project.retests.filter((retest) => retest.toVersion <= upTo);
  const latestConfirmedAt = versions.filter((version) => version.confirmedAt).at(-1)?.confirmedAt;
  const approvals = project.approvals.filter((approval) => keepApproval(approval, upTo, latestConfirmedAt));
  const issues = project.issues.filter((issue) => issue.firstSeenVersion <= upTo).map((issue) => trimIssue(issue, upTo));
  return { ...project, versions, retests, approvals, issues };
}

/** Keeps an approval matching a version <= upTo, or any other approval at or before the latest kept confirmation. */
function keepApproval(approval: Project['approvals'][number], upTo: number, latestConfirmedAt?: string): boolean {
  const versionMatch = /version (\d+)/i.exec(approval.what);
  if (versionMatch) return Number(versionMatch[1]) <= upTo;
  return latestConfirmedAt === undefined || approval.at <= latestConfirmedAt;
}

/** Trims an issue's history to versions <= upTo and sets its status from the latest kept history entry. */
function trimIssue(issue: Issue, upTo: number): Issue {
  const history = issue.history.filter((entry) => entry.version <= upTo);
  return { ...issue, history, status: history.at(-1)?.status ?? issue.status };
}

/** Sorts issues by severity (critical first), then by numeric id, matching the API's issue list order. */
export function sortExampleIssues(issues: Issue[]): Issue[] {
  const byId = (a: Issue, b: Issue): number => a.id.localeCompare(b.id, 'en', { numeric: true });
  return [...issues].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || byId(a, b));
}

/** Finds the latest confirmed policy version on a project, if one exists. */
function latestConfirmed(project: Project): PolicyVersion | undefined {
  return project.versions.filter((version) => version.confirmedAt).at(-1);
}

/** Builds the GET /issues/:issueId response by replaying each kept witness on the latest confirmed version. */
export function buildExampleIssueDetail(project: Project, issueId: string): { status: number; body: unknown } {
  const issue = project.issues.find((candidate) => candidate.id === issueId);
  if (!issue) return { status: 404, body: { error: 'This issue no longer exists.' } };
  const version = latestConfirmed(project);
  if (!version) return { status: 409, body: { error: 'Confirm the policy reading first.' } };
  const clause = version.model.clauses.find((candidate) => candidate.id === issue.clauseId) ?? null;
  const witnesses = issue.witnessIds.flatMap((id) => {
    const citizen = project.suite.find((candidate) => candidate.id === id);
    return citizen ? [{ citizen, journey: runJourney(version.model, version.number, citizen) }] : [];
  });
  const suggestion = project.fixSuggestions?.find((candidate) => candidate.issueId === issueId);
  return { status: 200, body: suggestion ? { issue, clause, witnesses, suggestion } : { issue, clause, witnesses } };
}

/** Counts journeys by outcome, with a zero for every outcome. */
function countOutcomes(journeys: Journey[]): Record<Outcome, number> {
  const counts: Record<Outcome, number> = { route_open: 0, blocked: 0, excluded: 0, unknown: 0 };
  for (const journey of journeys) counts[journey.outcome] += 1;
  return counts;
}

/** Formats one policy version row for the Policy and versions table. */
function versionRow(version: PolicyVersion): string[] {
  const changes = (version.intent ?? []).map((intent) => INTENT_WORDS[intent]).join('; ');
  const edited = version.editedClauseIds.length > 0;
  const wording = version.aiSuggested ? 'Suggested by AI' : edited ? 'Written by you' : 'From the PDF';
  return [
    `Version ${version.number}`, version.confirmedAt ?? 'Not confirmed',
    changes || (edited ? '—' : 'The uploaded policy'), version.editedClauseIds.join(', ') || '—',
    wording, version.intentNote ?? '—',
  ];
}

/** Formats one retest row for the Changes and retest results table. */
function retestRow(retest: RetestResult): string[] {
  const other = retest.transitions.filter((t) => t.kind === 'unchanged_other' && t.before !== t.after).length;
  const noChange = retest.counts.unchanged_other - other;
  return [
    `V${retest.fromVersion} to V${retest.toVersion}`, String(retest.counts.fixed), String(retest.counts.still_broken),
    String(retest.counts.side_effect), String(retest.counts.intended_change), String(retest.counts.still_works),
    String(noChange), String(other), String(retest.newIssueKeys.length),
  ];
}

/** Builds the Examples section from up to 3 open issues, replaying their first witnesses on the latest confirmed version. */
function examplesSection(project: Project, version?: PolicyVersion): MockReportSection {
  const title = 'Examples';
  if (project.runs.length === 0 || !version) return { title, aiWritten: false, body: 'Not tested yet.' };
  const rows = sortExampleIssues(project.issues)
    .filter((issue) => issue.status !== 'fixed')
    .flatMap((issue) => {
      const citizen = issue.witnessIds.map((id) => project.suite.find((c) => c.id === id)).find((c) => c !== undefined);
      if (!citizen) return [];
      const journey = runJourney(version.model, version.number, citizen);
      const clauseId = journey.blockedBy?.clauseId ?? journey.unknownCause?.clauseId;
      return [[issue.id, citizen.id, describeCitizen(citizen).join('; ') || 'No notable facts', OUTCOME_WORDS[journey.outcome], clauseId ? `Clause ${clauseId}` : '—']];
    })
    .slice(0, 3);
  if (rows.length === 0) return { title, aiWritten: false, body: 'No open issue has a test person to show.' };
  const body = `One test person for each of the most severe open issues, described by code from their facts. The rules engine gave each outcome on version ${version.number}.`;
  return { title, aiWritten: false, body, table: { columns: ['Issue', 'Test person', 'About them', 'Outcome', 'Clause'], rows } };
}

/** Builds the Who was tested section from the latest test run. */
function testedSection(project: Project): MockReportSection {
  const title = 'Who was tested';
  const run = project.runs.at(-1);
  if (!run) return { title, aiWritten: false, body: 'Not tested yet.' };
  const counts = countOutcomes(run.journeys);
  const row = ['Everyone', ...OUTCOMES.map((outcome) => String(counts[outcome])), String(run.journeys.length)];
  return {
    title, aiWritten: false,
    body: `We tested ${run.journeys.length} citizens on version ${run.version}.`,
    table: { columns: ['Test citizens', ...OUTCOMES.map((outcome) => OUTCOME_WORDS[outcome]), 'Total'], rows: [row] },
  };
}

/** Builds the Issues by severity section from the project's sorted issues. */
function issuesSection(project: Project): MockReportSection {
  const title = 'Issues by severity';
  const sorted = sortExampleIssues(project.issues);
  if (sorted.length === 0) return { title, aiWritten: false, body: 'No issues found.' };
  const rows = sorted.map((issue) => [
    issue.id, SEVERITY_WORDS[issue.severity], issue.clauseId ? `Clause ${issue.clauseId}` : '—',
    issue.title, STATUS_WORDS[issue.status], String(issue.witnessIds.length),
  ]);
  return {
    title, aiWritten: false,
    body: `${sorted.length} ${sorted.length === 1 ? 'issue' : 'issues'}.`,
    table: { columns: ['Issue', 'Severity', 'Clause', 'What happens', 'Status', 'People affected'], rows },
  };
}

/** Builds the Policy and versions section from the project's saved versions. */
function versionsSection(project: Project, version?: PolicyVersion): MockReportSection {
  return {
    title: 'Policy and versions', aiWritten: false,
    body: `${project.pdfName ?? 'The policy'} has ${project.versions.length} versions. Version ${version?.number ?? 1} is the latest confirmed reading.`,
    table: { columns: ['Version', 'Confirmed', 'What the change does', 'Clauses changed', 'Wording', 'Your note'], rows: project.versions.map(versionRow) },
  };
}

/** Builds the Changes and retest results section from the project's retests. */
function retestsSection(project: Project): MockReportSection {
  const title = 'Changes and retest results';
  if (project.retests.length === 0) return { title, aiWritten: false, body: 'No changes retested yet.' };
  return {
    title, aiWritten: false,
    body: 'Each change was retested by replaying every test citizen on the old and the new version, with no AI.',
    table: {
      columns: ['Change', 'Fixed', 'Still blocked', 'Side effect of your change', 'Intended change', 'Can still claim', 'No change', 'Other change', 'New issues'],
      rows: project.retests.map(retestRow),
    },
  };
}

/** Builds the 9 report sections matching the API's GET /report shape, with the summary saved in the asked language:
 * the English one, or the Bahasa Malaysia one (reportMs), never one in place of the other. */
export function buildExampleReport(project: Project, language: 'en' | 'ms' = 'en'): MockReport {
  const version = latestConfirmed(project);
  const run = project.runs.at(-1);
  const saved = language === 'ms' ? project.reportMs : project.report;
  const recommendations = saved?.recommendations ?? [];
  const summary: MockReportSection = {
    title: 'Summary', aiWritten: true, body: saved?.summary ?? '',
    ...(recommendations.length > 0 ? { list: recommendations } : {}),
  };
  const untested: MockReportSection = {
    title: 'What we did not test', aiWritten: false,
    body: run ? `Test citizens reached ${run.coverage.covered} of ${run.coverage.total} situations.` : 'Not tested yet.',
  };
  const limits: MockReportSection = {
    title: 'Limits of the evidence', aiWritten: false,
    body: 'Read the results with these limits in mind.', list: EVIDENCE_LIMITS,
  };
  const signOff: MockReportSection = {
    title: 'Sign-off record', aiWritten: false,
    body: project.approvals.length > 0 ? 'Every confirmation and decision you made, oldest first.' : 'Nothing signed off yet.',
    ...(project.approvals.length > 0 ? { table: { columns: ['When', 'What'], rows: project.approvals.map((a) => [a.at, a.what]) } } : {}),
  };
  const sections = [
    summary, versionsSection(project, version), testedSection(project), issuesSection(project),
    examplesSection(project, version), retestsSection(project), untested, limits, signOff,
  ];
  return { sections, ...(saved?.at ? { writtenAt: saved.at } : {}), stale: false };
}
