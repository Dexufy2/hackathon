import { useEffect, useMemo, type ReactNode } from 'react';
import { fixRetested, issueTally } from '@civic/core';
import { Navigate, Outlet, useNavigate, useParams } from 'react-router';
import { issuesWords } from '@constants/copy';
import type { ListedIssue } from '@domain/issues';
import { REPORT_UNTESTED_SECTION } from '@constants/reportSections';
import { UnlockStepAction } from '@components/UnlockStepAction/UnlockStepAction';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { IssuesScreen } from './IssuesScreen';
import { IssueListContext } from './issueListContext';
import { citizensInTestOf, latestConfirmedVersion } from './issueProjectFacts';
import { useIssueList } from './useIssueData';

// The Issues step at /projects/:id/issues: loads the issue list and hands it to IssuesScreen, with the open issue
// (issues/:issueId, IssueDetailRoute) drawn in this route's <Outlet> beside it. The Outlet hands the project shell's
// context on, so the detail can reach the project, and the list goes down beside it through IssueListContext, so it is
// fetched once. Opening an issue keeps this list mounted, with its filters, scroll and focus. With no issue in the
// address, the first (most severe) one the list shows opens, never a fixed one the list hides, so the address can
// always be shared; a new view or filter that hides the open issue opens the first one left. The batch fix opens Refine
// with the open issue ids in the location state ({ amend }); once a fix has been retested the pinned bar says so instead
// and leads on to Results and the Report (A1).

/** Loads the issues, fills the top bar's status line, and draws the list beside the open issue. */
export function IssuesRoute() {
  const outlet = useProjectOutlet();
  const { project, steps, setStatusLine } = outlet;
  const { issueId } = useParams();
  const navigate = useNavigate();
  const locked = steps.issues === 'locked';
  const loaded = useIssueList(project.id, !locked);
  const issues = loaded?.ok ? loaded.data.issues : undefined;
  const version = latestConfirmedVersion(project)?.number;
  const citizensInTest = useMemo(() => citizensInTestOf(project), [project]);
  const projectPath = `/projects/${encodeURIComponent(project.id)}`;
  const retested = fixRetested(project);

  useEffect(() => {
    if (issues && version !== undefined) setStatusLine(issuesWords.statusLine(issueTally(issues).open, version));
  }, [issues, version, setStatusLine]);

  let detail: ReactNode = null;
  if (issueId) {
    detail = (
      <IssueListContext value={issues}>
        <Outlet context={outlet} />
      </IssueListContext>
    );
  } else {
    const first = issues && firstShownIssue(issues);
    if (first) detail = <Navigate to={encodeURIComponent(first.id)} replace />;
  }

  return (
    <IssuesScreen
      issues={issues}
      error={loaded && !loaded.ok ? loaded.error : undefined}
      locked={locked}
      unlockAction={<UnlockStepAction project={project} />}
      selectedId={issueId}
      citizensInTest={citizensInTest}
      onOpenUntested={() => navigate(`${projectPath}/report?section=${REPORT_UNTESTED_SECTION}`)}
      onReload={() => window.location.reload()}
      onFix={retested ? undefined : (issueIds) => void navigate(`${projectPath}/refine`, { state: { amend: issueIds } })}
      fixRound={retested && version !== undefined ? {
        version,
        onOpenResults: () => void navigate(`${projectPath}/retest`),
        onOpenReport: () => void navigate(`${projectPath}/report`),
      } : undefined}
      onOpenIssue={(id) => void navigate(`${projectPath}/issues/${encodeURIComponent(id)}`, { replace: true })}
    >
      {detail}
    </IssuesScreen>
  );
}

/** The issue to open when none is asked for: the first one the list shows (fixed ones sit out); none when every issue
 * is fixed, so the list's empty state shows on its own. */
function firstShownIssue(issues: readonly ListedIssue[]): ListedIssue | undefined {
  return issues.find((issue) => issue.status !== 'fixed');
}
