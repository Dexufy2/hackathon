import type { IssueStatus, ProjectResponse as Project } from '@civic/core';
import { homeWords, stateNames, stepNames, stepOrder, type StepKey, type StepState } from '@constants/copy';
import { deriveStepStates, firstOpenStep } from '@utils/stepStates';

// What the Dashboard says about one saved policy check, read from its saved work only: the step it opens at, a short
// honest status line, and the counts the workspace summary adds up. Nothing here is estimated or made up.

const OPEN_ISSUE_STATUSES: readonly IssueStatus[] = ['new', 'open', 'reopened'];

/** The facts of one opened policy check that the Dashboard shows. */
export interface PolicyCheckFacts {
  step: StepKey;
  dashboard?: {
    states: Record<StepKey, StepState>;
    action: string;
    step: StepKey;
    scope?: string;
    version: number;
    tested: boolean;
    critical: number;
    modified: string;
  };
  status: string;
  pdfName?: string;
  openIssues: number;
  hasReport: boolean;
  /** The status dot: attention while issues are open, settled once a test found none open or a report is written. */
  tone: 'attention' | 'settled' | 'neutral';
}

/** Finds the newest policy version number, or 0 before any reading exists. */
function newestVersion(project: Project): number {
  return project.versions.reduce((highest, version) => Math.max(highest, version.number), 0);
}

/** Writes a policy check's status from what it has saved, furthest stage first. */
function statusOf(project: Project, openIssues: number): string {
  const version = newestVersion(project);
  if (version === 0) return homeWords.status.notRead;
  if (!project.versions.some((each) => each.confirmedAt)) return homeWords.status.toConfirm;
  if (project.report?.summary) return homeWords.status.reportWritten(version);
  if (hasCompletedRun(project)) {
    if (openIssues > 0) return homeWords.status.openIssues(version, openIssues);
    return project.issues.length > 0 ? homeWords.status.allSettled(version) : homeWords.status.noIssues(version);
  }
  return project.population ? homeWords.status.readyToTest : homeWords.status.choosePopulation;
}

/** Says whether a project has a run that has stopped running with at least one journey in it. */
function hasCompletedRun(project: Project): boolean {
  return project.runs.some((run) => run.status !== 'running' && run.journeys.length > 0);
}

/** Reads the Dashboard's facts from a saved project. */
export function policyCheckFactsOf(project: Project): PolicyCheckFacts {
  const openIssues = project.issues.filter((issue) => OPEN_ISSUE_STATUSES.includes(issue.status)).length;
  const hasReport = Boolean(project.report?.summary);
  const tone = openIssues > 0 ? 'attention' : hasReport || hasCompletedRun(project) ? 'settled' : 'neutral';
  return { step: firstOpenStep(project), status: statusOf(project, openIssues), pdfName: project.pdfName, openIssues, hasReport, tone, dashboard: dashboardFacts(project) };
}

/** Writes a step as the table's badge does, as in "Step 4 · Issues". */
export function stepBadgeText(step: StepKey): string {
  return homeWords.stepBadge(stepOrder.indexOf(step) + 1, stepNames[step]);
}

function dashboardFacts(project: Project): NonNullable<PolicyCheckFacts['dashboard']> {
  const version = newestVersion(project);
  const latest = project.versions.find((entry) => entry.number === version);
  const tested = hasCompletedRun(project);
  const results = project.retests.some((retest) => retest.toVersion === version);
  let step = firstOpenStep(project);
  let action: string;
  if (project.report?.summary) {
    step = 'report';
    action = 'View report';
  } else if (tested && project.amendmentDraft) {
    step = 'refine';
    action = 'Review';
  } else if (tested && version > 1 && !results) {
    step = latest?.confirmedAt ? 'retest' : 'refine';
    action = latest?.confirmedAt ? 'Retest policy' : 'Review';
  } else if (tested && results) {
    step = 'retest';
    action = 'Compare results';
  } else {
    const actions: Record<StepKey, string> = {
      prepare: 'Prepare policy', population: 'Select population', test: 'Test policy',
      issues: 'Review findings', refine: 'Improve policy', retest: 'Compare results', report: 'Write report',
    };
    action = actions[step];
  }
  const population = project.population;
  const scope = population?.mode === 'private' ? population.fileName : publicScope(population?.states ?? []);
  const modified = [
    project.createdAt, project.report?.at, project.amendmentDraft?.at,
    ...project.versions.map((entry) => entry.confirmedAt),
    ...project.runs.map((run) => run.startedAt),
    ...project.approvals.map((approval) => approval.at),
    ...(project.fixSuggestions ?? []).map((suggestion) => suggestion.at),
    ...project.retests.flatMap((retest) => retest.decisions?.map((decision) => decision.at) ?? []),
  ].reduce<string>((latestDate, at) => at && Date.parse(at) > Date.parse(latestDate) ? at : latestDate, project.createdAt);
  return {
    action, step, scope, version, tested, modified,
    states: deriveStepStates(project, step),
    critical: project.issues.filter((issue) => issue.severity === 'critical' && OPEN_ISSUE_STATUSES.includes(issue.status)).length,
  };
}

const eastMalaysia = new Set(['SBH', 'SWK', 'LBN']);

function publicScope(states: Extract<NonNullable<Project['population']>, { mode: 'public' }>['states']) {
  const distinct = [...new Set(states)];
  const east = distinct.filter((state) => eastMalaysia.has(state)).length;
  if (distinct.length === Object.keys(stateNames).length || (distinct.length > 2 && east > 0 && east < distinct.length)) {
    return 'National · Whole Malaysia';
  }
  if (east === 3) return 'East Malaysia';
  if (distinct.length > 2) return 'Peninsular Malaysia';
  return distinct.map((state) => stateNames[state]).join(', ');
}
