import type { Project, Result } from '@civic/core';
import type { ShellStepStates } from './steps';

// Project shapes the web shares between its layers. ProjectSummary mirrors the API's listing
// (apps/api/src/services/projectStore.ts).

/** One row of GET /api/projects. */
export type ProjectSummary = Pick<Project, 'id' | 'name' | 'createdAt' | 'isExample'>;

/** What the project shell hands every step screen through its <Outlet>. */
export interface ProjectOutletContext {
  project: Project;
  /** Fetches the project and the spend again. Resolves with the project's answer, so a screen can tell a failed
   * refresh; on failure the shell keeps showing the project it had. */
  reload: () => Promise<Result<Project>>;
  /** Every step's state, as the rail shows it. A screen opened by URL on a locked step reads steps[step] === 'locked'
   * and shows its Locked state. */
  steps: ShellStepStates;
  /** Sets the top bar's one-line status for this screen, such as "Testing version 1"; null puts the project name back.
   * Cleared when the step or the project changes. */
  setStatusLine: (text: string | null) => void;
  /** Shows the current job's cost beside the spend, as in "This run USD 0.12"; label replaces "This run", such as
   * "This retest". null hides it. Cleared when the step or the project changes. */
  setRunCostUsd: (usd: number | null, label?: string) => void;
  /** Replaces the top bar's title for this screen, as Step 3 does with "Testing your policy" while a simulation runs;
   * null puts the step's own title back. Cleared when the step or the project changes. */
  setScreenTitle?: (text: string | null) => void;
}
