import { Navigate, useOutletContext } from 'react-router';
import type { ProjectOutletContext } from '@domain/projects';
import { firstOpenStep } from '@utils/stepStates';

// /projects/:id on its own: opens the project where the officer left off.

/** Sends an opened project to its first step that is neither done nor locked, replacing the bare URL in history. */
export function FirstStepRedirect() {
  const { project } = useOutletContext<ProjectOutletContext>();
  return <Navigate to={firstOpenStep(project)} replace />;
}
