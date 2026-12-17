import { fixRetested, type IssueStatus, type ProjectResponse as Project } from '@civic/core';
import { railStepOrder, stepOrder, type RailStepKey, type StepKey, type StepState } from '@constants/copy';
import type { ShellStepKey, ShellStepState } from '@domain/steps';

// The rail's step states, worked out from the saved project alone. A step is locked until the work before it exists,
// done once its own work exists, and otherwise ready; the step on screen shows as current unless it is locked. Issues
// is done when none is left open, or once the one fix round is retested, since fixing ends there. Explore (step 8, the
// Policy World town) opens with Report and is never done: it is a place to visit, not work to finish.

interface StepRule { locked: boolean; done: boolean }

/** True only when two types hold exactly the same values. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** Compiles only when T is true. */
type Assert<T extends true> = T;
/** Stops the build if types/steps.ts and constants/copy.ts ever list different steps or states. */
export type StepTypesAgree = Assert<Same<StepKey, ShellStepKey> extends true ? Same<StepState, ShellStepState> : false>;

const OPEN_ISSUE_STATUSES: readonly IssueStatus[] = ['new', 'open', 'reopened'];
const NO_PROJECT_STATES: Record<RailStepKey, StepState> = {
  prepare: 'ready', population: 'locked', test: 'locked', issues: 'locked', refine: 'locked', retest: 'locked', report: 'locked',
  explore: 'locked',
};

/** Says whether a project has a run that has stopped running with at least one journey in it. */
function hasCompletedRun(project: Project): boolean {
  return project.runs.some((run) => run.status !== 'running' && run.journeys.length > 0);
}

/** Finds the highest confirmed version number, or 0 when no version is confirmed. */
function highestConfirmedVersion(project: Project): number {
  return project.versions.reduce((highest, version) => (version.confirmedAt ? Math.max(highest, version.number) : highest), 0);
}

/** Applies the unlock and done rules to every rail stop of a project. */
function stepRules(project: Project): Record<RailStepKey, StepRule> {
  const highest = highestConfirmedVersion(project);
  const ran = hasCompletedRun(project);
  const hasPopulation = project.population !== undefined;
  const allSettled = !project.issues.some((issue) => OPEN_ISSUE_STATUSES.includes(issue.status));
  return {
    prepare: { locked: false, done: highest > 0 },
    population: { locked: highest === 0, done: hasPopulation },
    test: { locked: !hasPopulation, done: ran },
    issues: { locked: !ran, done: ran && (allSettled || fixRetested(project)) },
    refine: { locked: project.issues.length === 0, done: highest > 1 },
    retest: { locked: highest <= 1, done: project.retests.at(-1)?.toVersion === highest },
    report: { locked: !ran, done: Boolean(project.report?.summary) },
    explore: { locked: !ran, done: false },
  };
}

/** Picks one step's state: locked wins, then current, then done or ready. */
function stateOf(rule: StepRule, isCurrent: boolean): StepState {
  if (rule.locked) return 'locked';
  if (isCurrent) return 'current';
  return rule.done ? 'done' : 'ready';
}

/** Works out every rail stop's state; with no project open only Prepare is ready and the rest are locked. */
export function deriveStepStates(project: Project | null, current: RailStepKey): Record<RailStepKey, StepState> {
  if (!project) return { ...NO_PROJECT_STATES };
  const rules = stepRules(project);
  const entries = railStepOrder.map((step) => [step, stateOf(rules[step], step === current)]);
  return Object.fromEntries(entries) as Record<RailStepKey, StepState>;
}

/** Picks where an opened project starts: the first step neither done nor locked, else the furthest step it can open.
 * Only the seven steps count, so an opened project never starts in Explore. */
export function firstOpenStep(project: Project): StepKey {
  const rules = stepRules(project);
  const open = stepOrder.find((step) => !rules[step].locked && !rules[step].done);
  if (open) return open;
  return stepOrder.findLast((step) => !rules[step].locked) ?? 'prepare';
}
