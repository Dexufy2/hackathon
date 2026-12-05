import { useCallback, useMemo } from 'react';
import { Outlet, useParams } from 'react-router';
import { AppShell } from '@components/AppShell/AppShell';
import { StepNav } from '@components/StepNav/StepNav';
import { stepNames } from '@constants/copy';
import type { ProjectOutletContext } from '@domain/projects';
import { useProject } from '@hooks/useProject';
import { useSpend } from '@hooks/useSpend';
import { deriveStepStates } from '@utils/stepStates';
import { ProjectMessage } from './ProjectMessage';
import { policyPillOf, spendPillOf } from './topBarFacts';
import { useCurrentStep } from './useCurrentStep';

// The frame of an open project: loads it, works out the rail, and hands the project to the step screen through the
// router's Outlet. A reload keeps the screen mounted, so text the officer typed survives it.

/** Loads the project in the URL and renders the shell with the current step's screen inside it. */
export function ProjectLayout() {
  const projectId = useParams().id ?? null;
  const current = useCurrentStep();
  const { project, error, reload } = useProject(projectId);
  const spend = useSpend();
  const reloadSpend = spend.reload;

  const reloadAll = useCallback(async () => {
    await Promise.all([reload(), reloadSpend()]);
  }, [reload, reloadSpend]);
  const context = useMemo<ProjectOutletContext | null>(() => (project ? { project, reload: reloadAll } : null), [project, reloadAll]);

  return (
    <AppShell
      projectName={project?.name ?? null}
      title={stepNames[current]}
      status={project?.name}
      policy={policyPillOf(project)}
      spend={spendPillOf(spend)}
      // Nothing links until the project has loaded. A new key once it arrives, so the steps it unlocks on load don't
      // play the unlock motion.
      rail={
        <StepNav key={project?.id ?? 'loading'} projectId={project?.id ?? null} current={current} states={deriveStepStates(project, current)} />
      }
    >
      {context ? <Outlet context={context} /> : <ProjectMessage error={error} onRetry={() => void reload()} />}
    </AppShell>
  );
}
