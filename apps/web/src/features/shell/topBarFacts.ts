import type { ProjectResponse as Project } from '@civic/core';
import type { PolicyPill } from '@components/AppShell/AppShell';

// Policy version shown in the top bar.

/** Names the project's newest version and whether it is confirmed; null before any reading exists. */
export function policyPillOf(project: Project | null): PolicyPill | null {
  if (!project || project.versions.length === 0) return null;
  const newest = project.versions.reduce((latest, version) => (version.number > latest.number ? version : latest));
  return { number: newest.number, confirmed: Boolean(newest.confirmedAt) };
}
