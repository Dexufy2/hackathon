import { useEffect, type ReactNode } from 'react';
import { Navigate, Outlet, useNavigate, useParams } from 'react-router';
import { issuesWords } from '@constants/copy';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { IssuesScreen } from './IssuesScreen';
import { latestConfirmedVersion, openIssueCount } from './issueProjectFacts';
import { useIssueList } from './useIssueData';

// The Issues step at /projects/:id/issues: loads the issue list and hands it to IssuesScreen, with the open issue
// (issues/:issueId, IssueDetailRoute) drawn in this route's <Outlet> beside it. The Outlet hands the project shell's
// context on, so the detail can reach the project. Opening an issue keeps this list mounted, with its filters, scroll
// and focus. With no issue in the address, the first (most severe) one opens, so the address can always be shared.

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

  useEffect(() => {
    if (issues && version !== undefined) setStatusLine(issuesWords.statusLine(openIssueCount(issues), version));
  }, [issues, version, setStatusLine]);

  let detail: ReactNode = null;
  if (issueId) detail = <Outlet context={outlet} />;
  else if (issues?.[0]) detail = <Navigate to={encodeURIComponent(issues[0].id)} replace />;

  return (
    <IssuesScreen
      issues={issues}
      error={loaded && !loaded.ok ? loaded.error : undefined}
      locked={locked}
      selectedId={issueId}
      onOpenUntested={() => navigate(`/projects/${encodeURIComponent(project.id)}/report`)}
      onReload={() => window.location.reload()}
    >
      {detail}
    </IssuesScreen>
  );
}
