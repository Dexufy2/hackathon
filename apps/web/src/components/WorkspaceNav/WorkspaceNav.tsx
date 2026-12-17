import { ArrowLeft, Files, FilePlus2, LayoutDashboard, Network, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { shellWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { readableName } from '@utils/readableName';

// The rail's two modes. In the global workspace (the Dashboard and Policy Selection) the rail holds the workspace's own
// navigation, never the seven steps: Dashboard, New policy and All policies, with the page on screen marked. Inside an open
// policy check the rail holds the seven steps, and BackToWorkspaceLink sits above them as the one way back out.
// Both run down the blue rail on desktop and as a wrapping row on the compact top band.

export type WorkspacePage = 'dashboard' | 'new' | 'policies' | 'showcase';

interface NavItem { page: WorkspacePage; to: string; label: string; icon: LucideIcon }

const ITEMS: readonly NavItem[] = [
  { page: 'dashboard', to: '/', label: shellWords.dashboard, icon: LayoutDashboard },
  { page: 'new', to: '/new', label: 'New policy', icon: FilePlus2 },
  { page: 'policies', to: '/policies', label: 'All policies', icon: Files },
  { page: 'showcase', to: '/how-it-works', label: 'How it works', icon: Network },
];

/** Shows the workspace's navigation, with the page on screen marked as current. */
export function WorkspaceNav({ current }: { current: WorkspacePage }) {
  return (
    <nav aria-label={shellWords.workspaceNav} data-surface="rail">
      <ul className="flex flex-wrap gap-2 rail:block rail:space-y-1">
        {ITEMS.map((item) => {
          const isCurrent = item.page === current;
          const Icon = item.icon;
          return (
            <li key={item.page}>
              <Link
                to={item.to}
                aria-current={isCurrent ? 'page' : undefined}
                className={cn(
                  'flex min-h-10 items-center gap-2.5 rounded-control px-3 text-body font-semibold text-white no-underline transition-colors rail:min-h-11',
                  isCurrent ? 'bg-white/[0.14] ring-1 ring-white/25 ring-inset hover:bg-white/[0.18]' : 'text-white/90 hover:bg-rail-hover',
                )}
              >
                <Icon aria-hidden="true" className={cn('size-[18px] shrink-0', isCurrent ? 'text-white' : 'text-rail-soft')} strokeWidth={2} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The way out of an open policy check, back to the Dashboard; it sits above the seven steps. */
export function BackToWorkspaceLink() {
  return (
    <Link
      to="/"
      className="inline-flex min-h-10 items-center gap-2 self-start rounded-control border border-white/35 px-3 text-table font-semibold text-white no-underline transition-[color,background-color,border-color] hover:border-white hover:bg-white hover:text-signboard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rail-focus rail:w-full rail:self-auto"
    >
      <ArrowLeft aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.25} />
      {shellWords.backToWorkspace}
    </Link>
  );
}

/** Names the policy check open in the rail, in full, above its seven steps; a quiet placeholder while it loads. */
export function OpenCheckName({ name }: { name: string | null }) {
  return (
    <div className="min-w-0 border-b border-rail-line/70 pb-4 rail:pb-5">
      <p className="text-caption text-rail-soft">{shellWords.openCheck}</p>
      {name === null ? (
        <span aria-hidden="true" className="mt-1.5 block h-4 w-4/5 rounded-tag bg-white/15" />
      ) : (
        <p className="mt-0.5 text-table leading-5 font-semibold text-pretty break-words text-white">{readableName(name)}</p>
      )}
    </div>
  );
}
