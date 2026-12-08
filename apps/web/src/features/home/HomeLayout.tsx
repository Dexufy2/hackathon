import { Outlet, useLocation } from 'react-router';
import { AppShell } from '@components/AppShell/AppShell';
import { WorkspaceNav, type WorkspacePage } from '@components/WorkspaceNav/WorkspaceNav';
import { NewCheckButton } from './NewCheckButton';
import { useTestList } from './useTestList';
import { newCheckWords } from '@constants/copy';
import { railAccount } from '@hooks/railAccount';

// The frame of the global workspace: the Dashboard at "/" and Policy Selection at "/new". No policy check is open
// here, so the rail holds the workspace's own navigation instead of the seven steps, and the top bar carries only the
// page title. Each page renders inside it through the Outlet.

/** Picks the workspace page from the address: "/new" is Policy Selection, everything else the Dashboard. */
function pageOf(pathname: string): WorkspacePage {
  return pathname.replace(/\/+$/, '') === '/new' ? 'new' : 'dashboard';
}

/** Renders the shell in global workspace mode, with the Dashboard or Policy Selection inside it. */
export function HomeLayout() {
  const { pathname } = useLocation();
  const page = pageOf(pathname);
  const dashboard = pathname === '/';
  const list = useTestList(page !== 'new');
  return (
    <AppShell
      projectName={null}
      title={page === 'new' ? newCheckWords.title : dashboard ? 'Workspace' : 'All policies'}
      headerAction={dashboard && <NewCheckButton dashboard secondary={list.tests.some((row) => row.facts && !row.facts.hasReport)} />}
      account={railAccount()}
      revealKey={page}
      rail={<WorkspaceNav current={page} />}
    >
      <Outlet context={list} />
    </AppShell>
  );
}
