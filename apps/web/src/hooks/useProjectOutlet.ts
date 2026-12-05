import { useOutletContext } from 'react-router';
import type { ProjectOutletContext } from '@domain/projects';

// How a step screen reaches the open project: the shell's ProjectLayout hands the project, reload, the step states and
// the top bar setters down through its <Outlet context>. This saves every screen the cast, and fails loudly when a
// screen renders outside the project shell.

/** Reads what the project shell hands its step screens; throws when there is no project shell above. */
export function useProjectOutlet(): ProjectOutletContext {
  const context = useOutletContext<ProjectOutletContext | undefined>();
  if (!context?.project) throw new Error('useProjectOutlet needs the project shell: render this screen under /projects/:id.');
  return context;
}
