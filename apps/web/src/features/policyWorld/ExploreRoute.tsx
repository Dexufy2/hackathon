import { useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { shellWords, stepLockedHint, stepNames, stepUnlockLines } from '@constants/copy';
import { UnlockStepAction } from '@components/UnlockStepAction/UnlockStepAction';
import { Banner } from '@components/Banner/Banner';
import { Button } from '@components/ui/button';
import { playStateOf } from '@hooks/usePlayAsCitizen';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { buildWorldData } from './data';
import { ExploreScreen } from './ExploreScreen';
import { GameBoundary } from './GameBoundary';
import { strings } from './story';
import type { WorldCitizen } from './types';

// Step 8, Explore: the Policy World town for the open project. It opens with Report (both need a finished test) and
// builds the world from the project the shell already loaded, so it asks the API for nothing new and calls no AI.
// Everything game-related sits inside GameBoundary, and Phaser itself loads only when the screen mounts the engine.
// A project with no tested residents (a re-run can leave the suite empty) gets a plain line, never another policy's town.
// A "Play as this citizen" link passes a citizen id in router state; the town opens playing them when they are among
// the people it shows, and on the usual picker otherwise. The id is part of the screen's key, so a later visit with
// no state (or another citizen's) starts fresh instead of keeping the last walk.

/** Draws Explore for the open project, its locked line before a test has run, or its empty line with no residents. */
export function ExploreRoute() {
  const { project, steps } = useProjectOutlet();
  const location = useLocation();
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
  const initialPlayerId = shownCitizenId(world.citizens, playStateOf(location.state));
  return (
    <GameBoundary onBack={back}>
      <ExploreScreen key={`${project.id}:${initialPlayerId ?? ''}`} world={world} onBack={back} initialPlayerId={initialPlayerId} />
    </GameBoundary>
  );
}

/** Returns the linked citizen id when the town shows that citizen, or undefined so Explore opens on the picker. */
function shownCitizenId(citizens: readonly WorldCitizen[], citizenId: string | undefined): string | undefined {
  return citizenId && citizens.some((citizen) => citizen.id === citizenId) ? citizenId : undefined;
}
