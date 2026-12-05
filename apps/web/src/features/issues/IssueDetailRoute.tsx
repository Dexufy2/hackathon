import { useParams } from 'react-router';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { shellWords, words } from '@constants/copy';
import { useProjectOutlet } from '@hooks/useProjectOutlet';

// Stand-in for the chosen issue on the Issues screen (Task 20), /projects/:id/issues/:issueId: a link that can be
// shared. It is the child of IssuesRoute and draws in the list's Outlet, so moving between issues keeps it mounted.
// It reads the project through useProjectOutlet, which throws if the list stops handing the shell's context on.
// Replace this file, keeping the export name.

/** Fills the chosen issue's panel until its screen is built, naming the issue from the URL. */
export function IssueDetailRoute() {
  const { issueId = '' } = useParams();
  useProjectOutlet();
  return (
    <Pane header={<h2 className="text-title text-ink">{`${words.issue} ${issueId}`}</h2>}>
      <EmptyState title={shellWords.comingNext} />
    </Pane>
  );
}
