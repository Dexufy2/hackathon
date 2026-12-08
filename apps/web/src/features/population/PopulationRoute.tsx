import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { StateCode } from '@civic/core';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { PopulationScreen } from './PopulationScreen';
import type { PopulationMode } from './populationTypes';
import { useOwnList } from './useOwnList';
import { usePlaceFigures } from './usePlaceFigures';
import { useStartTest } from './useStartTest';

// The Population step's route element: reads the open project from the shell, starts from its saved population, and
// wires the data pack, the own list and Start simulation into PopulationScreen. After a run starts it opens the Test step.

/** Fills the Population screen from the open project, and opens Test once a run has started. */
export function PopulationRoute() {
  const { project, reload, steps, setStatusLine } = useProjectOutlet();
  const navigate = useNavigate();
  const projectPath = `/projects/${encodeURIComponent(project.id)}`;
  const locked = steps.population === 'locked';
  const [mode, setMode] = useState<PopulationMode>(() => project.population?.mode ?? 'public');
  const [selected, setSelected] = useState<StateCode[]>(() => (project.population?.mode === 'public' ? project.population.states : []));
  const { figures, scope, retry } = usePlaceFigures(project.versions, !locked);
  const ownList = useOwnList(project.id, project.population, reload);
  const start = useStartTest({
    project, mode, selected, reload,
    onStarted: (jobId) => navigate(`${projectPath}/test`, { state: { jobId } }),
  });

  // The page title and lead say what the step is for, so the top bar keeps the policy check's name.
  useEffect(() => setStatusLine(null), [setStatusLine]);

  /** Switches mode: going to a custom list clears the chosen places; going to official data sets the list aside, loaded. */
  const changeMode = (next: PopulationMode) => {
    if (next === 'private') setSelected([]);
    else ownList.onSetAside();
    setMode(next);
  };

  return (
    <PopulationScreen
      locked={locked}
      onOpenPrepare={() => navigate(`${projectPath}/prepare`)}
      mode={mode}
      onModeChange={changeMode}
      places={{ selected, onChange: setSelected, figures, onRetryFigures: retry, scope }}
      ownList={ownList}
      start={start}
    />
  );
}
