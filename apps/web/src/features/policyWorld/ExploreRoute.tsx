import '../../shell/compactStepRail.css';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { stepLockedHint, stepNames, stepUnlockLines } from '@constants/copy';
import { UnlockStepAction } from '@components/UnlockStepAction/UnlockStepAction';
import { Banner } from '@components/Banner/Banner';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { buildWorldData } from './data';
import { skasWorldData } from './data/skasWorldFixture';
import { ExploreScreen } from './ExploreScreen';
import { GameBoundary } from './GameBoundary';

// Step 8, Explore: the Policy World town for the open project. It opens with Report (both need a finished test) and
// builds the world from the project the shell already loaded, so it asks the API for nothing new and calls no AI.
// Everything game-related sits inside GameBoundary, and Phaser itself loads only when the screen mounts the engine.

/** Draws Explore for the open project, or its locked line before a test has run. */
export function ExploreRoute() {
  const { project, steps } = useProjectOutlet();
  const navigate = useNavigate();
  const world = useMemo(() => {
    const built = buildWorldData(project);
    // A project whose saved tests give no residents still gets a town to walk, from the SKAS example.
    return built.citizens.length > 0 ? built : { ...skasWorldData, projectId: project.id };
  }, [project]);
  const back = () => void navigate(`/projects/${encodeURIComponent(project.id)}/report`);

  if (steps.report === 'locked') {
    return <Banner tone="info" title={`${stepNames.explore}. ${stepLockedHint(stepUnlockLines.explore)}`} actions={<UnlockStepAction project={project} />} />;
  }
  return (
    <GameBoundary onBack={back}>
      <ExploreScreen key={project.id} world={world} onBack={back} />
    </GameBoundary>
  );
}
