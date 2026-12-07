import { Outlet } from 'react-router';
import { AppShell } from '@components/AppShell/AppShell';
import { StepNav } from '@components/StepNav/StepNav';
import { shellWords } from '@constants/copy';
import { useSpend } from '@hooks/useSpend';
import { deriveStepStates } from '@utils/stepStates';
import { railAccount } from './railAccount';
import { spendPillOf } from './topBarFacts';

// The frame of Home: the shell with no policy check open. Home is not a step, so its top bar has its own title and no
// "Step 1 of 7" line, and the rail previews the seven steps with none marked "You are here". Home's own screen
// (Task 17) renders inside it through the router's Outlet.

/** Renders the shell with no policy check open, the spend pill and "No policy yet", with Home's screen inside it. */
export function HomeLayout() {
  const spend = useSpend();
  return (
    <AppShell
      projectName={null}
      title={shellWords.homeTitle}
      policy={null}
      spend={spendPillOf(spend)}
      account={railAccount()}
      rail={<StepNav projectId={null} current="prepare" states={deriveStepStates(null, 'prepare')} preview />}
    >
      <Outlet />
    </AppShell>
  );
}
