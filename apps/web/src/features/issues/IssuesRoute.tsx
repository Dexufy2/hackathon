import { Outlet } from 'react-router';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { shellWords, stepNames } from '@constants/copy';
import { useProjectOutlet } from '@hooks/useProjectOutlet';

// Stand-in for the Issues screen (Task 20) at /projects/:id/issues: the list, with a chosen issue
// (issues/:issueId, IssueDetailRoute) drawn in its own <Outlet> beside it. Opening an issue keeps this list mounted, so
// its filters, scroll and focus stay. The Outlet must hand the project shell's context on, or useProjectOutlet throws
// in the detail. navigation/routes.tsx loads both lazily through this feature's door, so the screen's own work stays
// inside this folder: replace this file, keeping the export name, the Outlet and its context.

/** Fills the Issues step until its screen is built: the list's panel, and the chosen issue beside it. */
export function IssuesRoute() {
  const project = useProjectOutlet();
  return (
    <div className="grid h-full min-h-0 grid-cols-[var(--issue-list-width)_minmax(0,1fr)] gap-gutter">
      <Pane header={<h2 className="text-title text-ink">{stepNames.issues}</h2>}>
        <EmptyState title={shellWords.comingNext} />
      </Pane>
      <Outlet context={project} />
    </div>
  );
}
