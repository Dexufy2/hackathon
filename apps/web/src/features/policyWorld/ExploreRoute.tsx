import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { shellWords, stepLockedHint, stepNames, stepUnlockLines } from '@constants/copy';
import { UnlockStepAction } from '@components/UnlockStepAction/UnlockStepAction';
import { Banner } from '@components/Banner/Banner';
import { Button } from '@components/ui/button';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { buildWorldData } from './data';
import { ExploreScreen } from './ExploreScreen';
import { GameBoundary } from './GameBoundary';
import { strings } from './story';

// Step 8, Explore: the Policy World town for the open project. It opens with Report (both need a finished test) and
// builds the world from the project the shell already loaded, so it asks the API for nothing new and calls no AI.
// Everything game-related sits inside GameBoundary, and Phaser itself loads only when the screen mounts the engine.
// A project with no tested residents (a re-run can leave the suite empty) gets a plain line, never another policy's town.

/** Draws Explore for the open project, its locked line before a test has run, or its empty line with no residents. */
export function ExploreRoute() {
  const { project, steps } = useProjectOutlet();
  const navigate = useNavigate();
  const world = useMemo(() => buildWorldData(project), [project]);
  const projectPath = `/projects/${encodeURIComponent(project.id)}`;
  const back = () => void navigate(`${projectPath}/report`);

  if (steps.report === 'locked') {
    return <Banner tone="info" title={`${stepNames.explore}. ${stepLockedHint(stepUnlockLines.explore)}`} actions={<UnlockStepAction project={project} />} />;
  }
  if (world.citizens.length === 0) {
    const goToTest = (
      <Button asChild>
        <Link to={`${projectPath}/test`}>
          {shellWords.goToStep(stepNames.test)}
          <ArrowRight aria-hidden="true" data-icon="inline-end" />
        </Link>
      </Button>
    );
    return <Banner tone="info" title={strings('en')['empty.title']} actions={goToTest} />;
  }
  return (
    <GameBoundary onBack={back}>
      <ExploreScreen key={project.id} world={world} onBack={back} />
    </GameBoundary>
  );
}
