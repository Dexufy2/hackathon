import { useCallback, useMemo } from 'react';
import { Outlet, useParams } from 'react-router';
import type { Project, Result } from '@civic/core';
import { AppShell } from '@components/AppShell/AppShell';
import { StepNav } from '@components/StepNav/StepNav';
import { BackToWorkspaceLink, OpenCheckName } from '@components/WorkspaceNav/WorkspaceNav';
import {
  issuesWords, populationWords, prepareWords, refineWords, retestWords, shellWords, stepNames, stepOrder, type StepKey,
} from '@constants/copy';
import type { ProjectOutletContext } from '@domain/projects';
import { useProject } from '@hooks/useProject';
import { useSpend } from '@hooks/useSpend';
import { deriveStepStates } from '@utils/stepStates';
import { ProjectMessage } from './ProjectMessage';
import { railAccount } from './railAccount';
import { policyPillOf, spendPillOf } from './topBarFacts';
import { useCurrentStep } from './useCurrentStep';
import { useTopBarSlots } from './useTopBarSlots';

// The frame of an open project (assessment mode): loads it, works out the rail (Back to Workspace, the policy check's
// name and its seven steps), and hands the screen the project, the step states and
// the top bar's two settable parts through the router's Outlet. A reload keeps the screen mounted, so text the officer
// typed survives it.

/** The steps whose page title says their job instead of the step name. */
const PAGE_TITLES: Partial<Record<StepKey, string>> = {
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
  const spend = useSpend();
  const reloadSpend = spend.reload;
  const { statusLine, runCost, setStatusLine, setRunCostUsd, title: screenTitle, setScreenTitle } = useTopBarSlots(`${projectId ?? ''}/${current}`);
  const steps = useMemo(() => deriveStepStates(project, current), [project, current]);

  const reloadAll = useCallback(async (): Promise<Result<Project>> => {
    const [answer] = await Promise.all([reload(), reloadSpend()]);
    return answer;
  }, [reload, reloadSpend]);
  const context = useMemo<ProjectOutletContext | null>(
    () => (project ? { project, reload: reloadAll, steps, setStatusLine, setRunCostUsd, setScreenTitle } : null),
    [project, reloadAll, steps, setStatusLine, setRunCostUsd, setScreenTitle],
  );

  return (
    <AppShell
      projectName={null}
      eyebrow={shellWords.stepOf(stepOrder.indexOf(current) + 1, stepOrder.length)}
      // Steps 1 and 2 are titled by their job, and Step 3 by what its simulation is doing; the rail keeps the step names.
      title={screenTitle ?? PAGE_TITLES[current] ?? stepNames[current]}
      status={statusLine ?? project?.name}
      policy={policyPillOf(project)}
      spend={spendPillOf(spend)}
      account={railAccount()}
      runCost={runCost}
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
