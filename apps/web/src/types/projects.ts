import type { Project } from '@civic/core';

// Project shapes the web shares between its layers. ProjectSummary mirrors the API's listing
// (apps/api/src/services/projectStore.ts).

/** One row of GET /api/projects. */
export type ProjectSummary = Pick<Project, 'id' | 'name' | 'createdAt' | 'isExample'>;

/** What the project shell hands every step screen through its <Outlet>. reload fetches the project and the spend again. */
export interface ProjectOutletContext {
  project: Project;
  reload: () => Promise<void>;
}
