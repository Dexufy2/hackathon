import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { retestWords, stepNames } from '@constants/copy';
import type { ProjectOutletContext } from '@domain/projects';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { decideChange, retestVersion } from '@services/revisionApi';
import { claimFinish, releaseFinish } from './jobMemory';
import { MessagePane } from './MessagePane';
import { RetestPending } from './RetestPending';
import { ResultsScreen } from './ResultsScreen';
import { arrivedFresh, latestConfirmed, needsRetest, retestChangeOf } from './retestFacts';
import type { DecideHandler } from './SideEffectBanner';
import { useDiscovery } from './useDiscovery';

// The Results step's route element (step 6, "Policy improvement results", still at /retest so links keep working). It
// reads the open project from the shell and shows the latest retest as an executive scorecard (ResultsScreen): what
// improved against version 1, each issue's evidence-based status (no Mark fixed: the retest decides), regressions with
// the officer's call on each, and the two ways on, Fix remaining issues and Generate report. When the
// latest confirmed version has no retest yet, it offers the one press that runs it; a retest is never run by itself,
// since each run adds a record, and never twice at once, even when Refine's retest of it is still on its way. The top
// bar says which clauses changed and that a retest costs nothing.

/** Shows the Retest screen for the open project, or its locked line before any clause has changed. */
export function RetestRoute() {
  const outlet = useProjectOutlet();
  // Checked before anything reads a version, so a locked project is never read further.
  if (outlet.steps.retest === 'locked' || (latestConfirmed(outlet.project)?.number ?? 0) < 2) {
    return <MessagePane heading={stepNames.retest} title={retestWords.locked} />;
  }
  return <RetestFlow outlet={outlet} />;
}

/** What the top bar shows beside the spend: this retest's cost (nothing) or the last search's. */
interface ShownCost { usd: number; label: string }

const RETEST_COST: ShownCost = { usd: 0, label: retestWords.thisRetest };

/** Runs the Retest step once the project has a version to retest. */
function RetestFlow({ outlet }: { outlet: ProjectOutletContext }) {
  const { project, reload, setStatusLine, setRunCostUsd } = outlet;
  const navigate = useNavigate();
  const location = useLocation();
  const [fresh, setFresh] = useState(() => arrivedFresh(location.state));
  const [cost, setCost] = useState<ShownCost>(RETEST_COST);
  const [retesting, setRetesting] = useState(false);
  const [retestError, setRetestError] = useState<string>();
  const latest = latestConfirmed(project)?.number ?? 0;
  const pending = needsRetest(project);
  const result = pending ? undefined : project.retests.at(-1);
  const toVersion = result?.toVersion ?? latest;
  const editedKey = (project.versions.find((version) => version.number === toVersion)?.editedClauseIds ?? []).join('|');
  // Shows what the last search cost in the top bar, labelled as this search.
  const onCost = useCallback((usd: number) => setCost({ usd, label: retestWords.thisSearch }), []);
  const discovery = useDiscovery({ project, version: latest, reload, onCost });

  // Arriving from Refine's retest: play the motion once, and drop the note so a page reload doesn't play it again.
  useEffect(() => {
    if (arrivedFresh(location.state)) void navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    setStatusLine(editedKey ? retestWords.statusLine(editedKey.split('|')) : null);
  }, [editedKey, setStatusLine]);

  useEffect(() => {
    setRunCostUsd(pending ? null : cost.usd, cost.label);
  }, [pending, cost, setRunCostUsd]);

  /** Replays the suite on the latest confirmed version, once per press, then shows the new retest with its motion. */
  const runRetest = async () => {
    if (!claimFinish(project.id)) return;
    setRetesting(true);
    setRetestError(undefined);
    const answer = await retestVersion(project.id, latest);
    if (answer.ok) {
      // Set before the reload draws the table, so it plays its motion once instead of drawing and then replaying.
      setFresh(true);
      await reload();
    } else setRetestError(answer.error);
    setRetesting(false);
    releaseFinish(project.id);
  };

  /** Records the officer's call on a side effect against the latest retest, then reloads to show it. */
  const onDecide: DecideHandler = async (citizenId, decision) => {
    const answer = await decideChange(project.id, project.retests.length - 1, { citizenId, decision });
    if (answer.ok) await reload();
    return answer;
  };

  const projectPath = `/projects/${encodeURIComponent(project.id)}`;
  /** Opens Issues with the remaining issues selected, for the next version. */
  const fixRemaining = (issueIds: string[]) => void navigate(`${projectPath}/issues`, { state: { select: issueIds } });
  /** Leaves the fix loop for the Report. */
  const openReport = () => void navigate(`${projectPath}/report`);

  if (!result) {
    return (
      <RetestPending
        version={latest}
        suiteSize={project.suite.length}
        change={retestChangeOf(project, latest - 1, latest)}
        running={retesting}
        error={retestError}
        onRetest={() => void runRetest()}
      />
    );
  }

  return (
    <ResultsScreen
      project={project}
      result={result}
      change={retestChangeOf(project, result.fromVersion, result.toVersion)}
      fresh={fresh}
      onDecide={onDecide}
      discovery={discovery}
      onFixRemaining={fixRemaining}
      onOpenReport={openReport}
      issueHref={(issueId) => `${projectPath}/issues/${encodeURIComponent(issueId)}`}
    />
  );
}
