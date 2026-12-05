import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { shellWords } from '@constants/copy';

// Stand-in for the Home screen (Task 17). navigation/routes.tsx already loads it lazily through this feature's
// door, so the screen's own work stays inside this folder: replace this file, keeping the export name.

/** Fills the Home step until its screen is built: the step's name and "This screen is coming next." */
export function HomeRoute() {
  return (
    <Pane header={<h2 className="text-title text-ink">{shellWords.home}</h2>}>
      <EmptyState title={shellWords.comingNext} />
    </Pane>
  );
}
