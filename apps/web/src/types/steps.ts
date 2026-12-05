// The seven steps and their rail states, as the shell hands them to a screen. They restate StepKey and StepState from
// constants/copy.ts because the types layer may not import constants; utils/stepStates.ts stops the build if the two
// ever disagree.

/** One of the seven steps, in rail order: prepare, population, test, issues, refine, retest, report. */
export type ShellStepKey = 'prepare' | 'population' | 'test' | 'issues' | 'refine' | 'retest' | 'report';

/** What the rail says about a step. */
export type ShellStepState = 'done' | 'current' | 'ready' | 'locked';

/** Every step's state, as the rail shows it. */
export type ShellStepStates = Record<ShellStepKey, ShellStepState>;
