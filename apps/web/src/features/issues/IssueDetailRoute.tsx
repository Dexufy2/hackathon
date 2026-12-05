import { useParams } from 'react-router';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { shellWords, stepNames, words } from '@constants/copy';

// Stand-in for the Issues screen (Task 20) at /projects/:id/issues/:issueId, a chosen issue that can be shared as a
// link. It is a sibling route of IssuesRoute, so moving between two issues keeps this element mounted, while moving
// from the bare list to an issue swaps IssuesRoute for it. Replace this file, keeping the export name.

/** Fills the Issues step for one chosen issue until its screen is built, naming the issue from the URL. */
export function IssueDetailRoute() {
  const { issueId } = useParams();
  return (
    <Pane header={<h2 className="text-title text-ink">{stepNames.issues}</h2>}>
      <EmptyState title={shellWords.comingNext} body={`${words.issue} ${issueId ?? ''}`} />
    </Pane>
  );
}
