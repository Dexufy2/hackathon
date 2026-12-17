import '../../shell/compactStepRail.css';
import { useEffect, useMemo } from 'react';
import { Outlet, useParams } from 'react-router';
import { AppShell } from '@components/AppShell/AppShell';
import { StepNav } from '@components/StepNav/StepNav';
import { BackToWorkspaceLink, OpenCheckName } from '@components/WorkspaceNav/WorkspaceNav';
import {
  issuesWords, populationWords, prepareWords, railStepOrder, refineWords, retestWords, shellWords, stepNames, type RailStepKey,
} from '@constants/copy';
import type { ProjectOutletContext } from '@domain/projects';
import { useProject } from '@hooks/useProject';
import { useScrollToTop } from '@hooks/useScrollToTop';
import { accountEmail } from '@services/auth';
import { recordProjectAccess } from '@utils/projectAccess';
import { deriveStepStates } from '@utils/stepStates';
import { ProjectMessage } from './ProjectMessage';
import { railAccount } from '@hooks/railAccount';
import { policyPillOf } from './topBarFacts';
import { useCurrentStep } from './useCurrentStep';
import { useTopBarSlots } from './useTopBarSlots';
import { readableName } from '@utils/readableName';

// The frame of an open project (assessment mode): loads it, works out the rail (Back to Workspace, the policy check's
// name, its seven steps and Explore, step 8), and hands the screen the project, the step states and
// the top bar's two settable parts through the router's Outlet. A reload keeps the screen mounted, so text the officer
// typed survives it.

/** The steps whose page title says their job instead of the step name. */
const PAGE_TITLES: Partial<Record<RailStepKey, string>> = {
  prepare: prepareWords.pageTitle,
  population: populationWords.pageTitle,
  issues: issuesWords.pageTitle,
  refine: refineWords.pageTitle,
  retest: retestWords.pageTitle,
};

/** Loads the project in the URL and renders the shell with the current step's screen inside it. */
export function ProjectLayout() {
  const projectId = useParams().id ?? null;
  const current = useCurrentStep();
  const { project, error, reload } = useProject(projectId);
  // A new step opens at its top; moving inside a step (an issue in the Issues list) keeps the same key, so no jump.
  useScrollToTop(`${projectId ?? ''}/${current}`);
  const loadedId = project?.id;
  useEffect(() => {
    if (loadedId && loadedId === projectId) recordProjectAccess(accountEmail(), loadedId);
  }, [loadedId, projectId]);
  const { statusLine, setStatusLine, title: screenTitle, setScreenTitle } = useTopBarSlots(`${projectId ?? ''}/${current}`);
  const steps = useMemo(() => deriveStepStates(project, current), [project, current]);
  const checkName = project ? readableName(project.name) : null;
  // The browser tab names the step and the policy check, so several open tabs (and screen readers) tell them apart.
  useEffect(() => {
    document.title = shellWords.tabTitle(stepNames[current], checkName);
    return () => {
      document.title = shellWords.appName;
    };
  }, [current, checkName]);

  const context = useMemo<ProjectOutletContext | null>(
    () => (project ? { project, reload, steps, setStatusLine, setScreenTitle } : null),
    [project, reload, steps, setStatusLine, setScreenTitle],
  );

  return (
    <AppShell
      projectName={null}
      eyebrow={shellWords.stepOf(railStepOrder.indexOf(current) + 1, railStepOrder.length)}
      // Steps 1 and 2 are titled by their job, and Step 3 by what its simulation is doing; the rail keeps the step names.
      title={screenTitle ?? PAGE_TITLES[current] ?? stepNames[current]}
      status={statusLine ?? checkName ?? undefined}
      policy={policyPillOf(project)}
      account={railAccount()}
      revealKey={`${projectId ?? ''}/${current}`}
      // Until the project arrives the rail shows plain names, not six "Locked" lines. A new key once it arrives, so
      // the steps it unlocks on load don't play the unlock motion.
      rail={
        <>
          <BackToWorkspaceLink />
          <OpenCheckName name={project?.name ?? null} />
          <StepNav key={project?.id ?? 'loading'} projectId={project?.id ?? null} current={current} states={steps} loading={!project} />
        </>
      }
    >
      {context ? <Outlet context={context} /> : <ProjectMessage error={error} onRetry={() => void reload()} />}
    </AppShell>
  );
}
