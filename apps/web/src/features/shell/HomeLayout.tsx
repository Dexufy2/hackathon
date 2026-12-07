import { Outlet, useLocation } from 'react-router';
import { AppShell } from '@components/AppShell/AppShell';
import { WorkspaceNav, type WorkspacePage } from '@components/WorkspaceNav/WorkspaceNav';
import { homeWords, newCheckWords } from '@constants/copy';
import { useSpend } from '@hooks/useSpend';
import { railAccount } from './railAccount';
import { spendPillOf } from './topBarFacts';

// The frame of the global workspace: the Dashboard at "/" and Policy Selection at "/new". No policy check is open
// here, so the rail holds the workspace's own navigation instead of the seven steps, and the top bar carries only the
// page title and the spend; there is no policy version to show. Each page renders inside it through the Outlet.

/** Picks the workspace page from the address: "/new" is Policy Selection, everything else the Dashboard. */
function pageOf(pathname: string): WorkspacePage {
  return pathname.replace(/\/+$/, '') === '/new' ? 'new' : 'dashboard';
}

/** Renders the shell in global workspace mode, with the Dashboard or Policy Selection inside it. */
export function HomeLayout() {
  const spend = useSpend();
  const page = pageOf(useLocation().pathname);
  return (
    <AppShell
      projectName={null}
      title={page === 'new' ? newCheckWords.title : homeWords.title}
      spend={spendPillOf(spend)}
      account={railAccount()}
      revealKey={page}
      rail={<WorkspaceNav current={page} />}
    >
      <Outlet />
    </AppShell>
  );
}
