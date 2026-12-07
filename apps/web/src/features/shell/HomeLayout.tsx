import { Outlet } from 'react-router';
import { AppShell } from '@components/AppShell/AppShell';
import { StepNav } from '@components/StepNav/StepNav';
import { shellWords, stepNames, stepOrder } from '@constants/copy';
import { useSpend } from '@hooks/useSpend';
import { deriveStepStates } from '@utils/stepStates';
import { railAccount } from './railAccount';
import { spendPillOf } from './topBarFacts';

// The frame of Home: the shell with no project open, so the rail shows Prepare ready and the rest locked. Home's own
// screen (Task 17) renders inside it through the router's Outlet.

/** Renders the shell with no project open, the spend pill and "No policy yet", with Home's screen inside it. */
export function HomeLayout() {
  const spend = useSpend();
  return (
    <AppShell
      projectName={null}
      eyebrow={shellWords.stepOf(1, stepOrder.length)}
      title={stepNames.prepare}
      policy={null}
      spend={spendPillOf(spend)}
      account={railAccount()}
      rail={<StepNav projectId={null} current="prepare" states={deriveStepStates(null, 'prepare')} />}
    >
      <Outlet />
    </AppShell>
  );
}
