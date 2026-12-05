import { AppShell } from '@components/AppShell/AppShell';
import { StepNav } from '@components/StepNav/StepNav';
import { shellWords } from '@constants/copy';
import { useSpend } from '@hooks/useSpend';
import { deriveStepStates } from '@utils/stepStates';
import { ComingNext } from './StepPlaceholder';
import { spendPillOf } from './topBarFacts';

// A stand-in for Home (Task 17): the shell with no project open, so the rail shows Prepare ready and the rest locked.

/** Renders the shell with no project open, the spend pill, and a placeholder where Home will go. */
export function HomePlaceholder() {
  const spend = useSpend();
  return (
    <AppShell
      projectName={null}
      title={shellWords.homeTitle}
      policy={null}
      spend={spendPillOf(spend)}
      rail={<StepNav projectId={null} states={deriveStepStates(null, 'prepare')} />}
    >
      <ComingNext name={shellWords.home} />
    </AppShell>
  );
}
