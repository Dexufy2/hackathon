import type { IssueStatus, ProjectResponse as Project } from '@civic/core';
import { homeWords, stepNames, stepOrder, type StepKey } from '@constants/copy';
import { firstOpenStep } from '@utils/stepStates';

// What the Dashboard says about one saved policy check, read from its saved work only: the step it opens at, a short
// honest status line, and the counts the workspace summary adds up. Nothing here is estimated or made up.

const OPEN_ISSUE_STATUSES: readonly IssueStatus[] = ['new', 'open', 'reopened'];

/** The facts of one opened policy check that the Dashboard shows. */
export interface PolicyCheckFacts {
  step: StepKey;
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
  return { step: firstOpenStep(project), status: statusOf(project, openIssues), pdfName: project.pdfName, openIssues, hasReport, tone };
}

/** Writes a step as the table's badge does, as in "Step 4 · Issues". */
export function stepBadgeText(step: StepKey): string {
  return homeWords.stepBadge(stepOrder.indexOf(step) + 1, stepNames[step]);
}
