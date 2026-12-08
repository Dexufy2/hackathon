import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router';
import { issuesWords } from '@constants/copy';
import { REPORT_UNTESTED_SECTION } from '@constants/reportSections';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { IssuesScreen } from './IssuesScreen';
import { IssueListContext } from './issueListContext';
import { citizensInTestOf, latestConfirmedVersion, openIssueCount } from './issueProjectFacts';
import { useIssueList } from './useIssueData';

// The Issues step at /projects/:id/issues: loads the issue list and hands it to IssuesScreen, with the open issue
// (issues/:issueId, IssueDetailRoute) drawn in this route's <Outlet> beside it. The Outlet hands the project shell's
// context on, so the detail can reach the project, and the list goes down beside it through IssueListContext, so it is
// fetched once. Opening an issue keeps this list mounted, with its filters, scroll and focus. With no issue in the
// address, the first (most severe) one opens, so the address can always be shared. A batch fix opens Refine with the
// chosen issue ids in the location state ({ amend }), and Results' "Fix remaining issues" arrives with { select }.

/** Loads the issues, fills the top bar's status line, and draws the list beside the open issue. */
export function IssuesRoute() {
  const outlet = useProjectOutlet();
  const { project, steps, setStatusLine } = outlet;
  const { issueId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [preselect] = useState(() => preselectOf(location.state));
  const locked = steps.issues === 'locked';
  const loaded = useIssueList(project.id, !locked);
  const issues = loaded?.ok ? loaded.data.issues : undefined;
  const version = latestConfirmedVersion(project)?.number;
  const citizensInTest = useMemo(() => citizensInTestOf(project), [project]);

  useEffect(() => {
    if (issues && version !== undefined) setStatusLine(issuesWords.statusLine(openIssueCount(issues), version));
  }, [issues, version, setStatusLine]);

  let detail: ReactNode = null;
  if (issueId) {
    detail = (
      <IssueListContext value={issues}>
        <Outlet context={outlet} />
      </IssueListContext>
    );
  } else if (issues?.[0]) {
    detail = <Navigate to={encodeURIComponent(issues[0].id)} replace />;
  }

  return (
    <IssuesScreen
      issues={issues}
      error={loaded && !loaded.ok ? loaded.error : undefined}
      locked={locked}
      selectedId={issueId}
      citizensInTest={citizensInTest}
      onOpenUntested={() => navigate(`/projects/${encodeURIComponent(project.id)}/report?section=${REPORT_UNTESTED_SECTION}`)}
      onReload={() => window.location.reload()}
      onFix={(issueIds) => void navigate(`/projects/${encodeURIComponent(project.id)}/refine`, { state: { amend: issueIds } })}
      preselect={preselect}
    >
      {detail}
    </IssuesScreen>
  );
}

/** Reads the issue ids Results asked to start selected, from the location state ({ select: [...] }). */
function preselectOf(state: unknown): string[] | undefined {
  const select = (state as { select?: unknown } | null)?.select;
  return Array.isArray(select) ? select.filter((id): id is string => typeof id === 'string') : undefined;
}
