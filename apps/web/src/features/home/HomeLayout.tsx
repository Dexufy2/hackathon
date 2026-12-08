import { Outlet, useLocation } from 'react-router';
import { AppShell } from '@components/AppShell/AppShell';
import { WorkspaceNav, type WorkspacePage } from '@components/WorkspaceNav/WorkspaceNav';
import { NewCheckButton } from './NewCheckButton';
import { useTestList } from './useTestList';
import { ShowcaseHeader, ShowcasePosition } from './showcase/ShowcaseNavigation';
import { railAccount } from '@hooks/railAccount';

// The frame of the global workspace: the Dashboard at "/" and Policy Selection at "/new". No policy check is open
// here, so the rail holds the workspace's own navigation instead of the seven steps, and the top bar carries only the
// page title. Each page renders inside it through the Outlet.

function pageOf(pathname: string): WorkspacePage {
  const path = pathname.replace(/\/+$/, '');
  if (path === '/how-it-works') return 'showcase';
  if (path === '/new') return 'new';
  return path === '/policies' ? 'policies' : 'dashboard';
}

/** Renders the shell in global workspace mode, with the Dashboard or Policy Selection inside it. */
export function HomeLayout() {
  const { pathname } = useLocation();
  const page = pageOf(pathname);
  const dashboard = page === 'dashboard';
  const list = useTestList(dashboard || page === 'policies');
  return (
    <AppShell
      projectName={null}
      title={page === 'showcase' ? 'How it works' : page === 'new' ? 'New policy' : dashboard ? 'Workspace' : 'All policies'}
      headerCenter={page === "showcase" ? <ShowcaseHeader /> : undefined}
      headerAction={page === "showcase" ? <ShowcasePosition /> : dashboard && <NewCheckButton dashboard secondary={list.tests.some((row) => row.facts && !row.facts.hasReport)} />}
      account={railAccount()}
      revealKey={page}
      rail={<WorkspaceNav current={page} />}
    >
      <Outlet context={list} />
    </AppShell>
  );
}
