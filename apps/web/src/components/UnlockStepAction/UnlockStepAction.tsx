import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import type { ProjectResponse as Project } from '@civic/core';
import { Button } from '@components/ui/button';
import { shellWords, stepNames } from '@constants/copy';
import { firstOpenStep } from '@utils/stepStates';

// The way out of a locked step opened by its link: a button to the step whose work unlocks it, the first step that is
// neither done nor locked, so "Run a test to unlock." always comes with somewhere to go and run it. It lives here, not
// in the shell, because every step's feature passes it to its locked message and a feature never imports another one.

/** Links to the step to do next, as in "Go to Population"; a locked step's screen passes it as its message's action. */
export function UnlockStepAction({ project }: { project: Project }) {
  const step = firstOpenStep(project);
  return (
    <Button asChild>
      <Link to={`/projects/${encodeURIComponent(project.id)}/${step}`}>
        {shellWords.goToStep(stepNames[step])}
        <ArrowRight aria-hidden="true" data-icon="inline-end" />
      </Link>
    </Button>
  );
}
