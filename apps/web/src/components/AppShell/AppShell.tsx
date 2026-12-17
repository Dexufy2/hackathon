import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { FileText, Info, LogOut, type LucideIcon } from 'lucide-react';
import { BrandMark, RING_CENTRE_X, RING_CENTRE_Y, RING_INNER_RATIO } from '@components/BrandMark/BrandMark';
import { useScreenReveal } from '@components/Motion/useScreenReveal';
import { shellWords } from '@constants/copy';
import { cn } from '@utils/cn';

// The frame every screen sits in: a sticky blue rail (workspace navigation or the seven steps) on desktop (or compact top band on narrower viewports),
// a sticky context bar with the screen title and policy status, and a natural-scrolling workspace container.
// Pure presentation: everything it shows arrives as props. On a window under 60rem tall the policy check's rail (the one
// holding the step rail) closes its gaps a little, and under 54rem a little more, so the AI notice and Sign out stay in
// view at 1366 x 768 and 1440 x 900; the Dashboard and How it works rails never change. Every screen carries the AI
// notice: at the foot of the desktop rail, or under the screen on narrower viewports where the rail is a top band.

export interface PolicyPill { number: number; confirmed: boolean }
/** Who is signed in on the hosted site; the local app has no sign-in, so its rail has no account card. */
export interface RailAccount { email: string | null; onSignOut: () => void }

export interface AppShellProps {
  /** A line under the brand in the rail header; null shows none. The open policy check names itself in the rail. */
  projectName: string | null;
  /** A short line above the title placing the screen, as in "Step 4 of 7". */
  eyebrow?: string;
  title: string;
  status?: string;
  /** The policy version pill inside a policy check; null says "No policy yet", and left out there is no pill at all,
   * as on the global workspace screens. */
  policy?: PolicyPill | null;
  /** Optional key that plays a subtle workspace reveal when switching steps. */
  revealKey?: string;
  rail: ReactNode;
  headerAction?: ReactNode;
  headerCenter?: ReactNode;
  account?: RailAccount | null;
  children?: ReactNode;
}

// The rail's mark, and the C bands that spread from it as on the sign-in page, fainter here so the steps stay first.
const MARK_SIZE = 30;
const BANDS = [0.09, 0.07, 0.055, 0.045, 0.035, 0.028, 0.022].map((opacity, index) => ({
  size: Math.round(MARK_SIZE / RING_INNER_RATIO ** (index + 2)),
  opacity,
}));

/** Lays out the sticky step rail, sticky context top bar, and naturally scrolling workspace container. */
export function AppShell({ projectName, eyebrow, title, status, policy, revealKey, rail, headerAction, headerCenter, account = null, children }: AppShellProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  useScreenReveal(contentRef, revealKey ?? title);

  return (
    <div className="flex min-h-dvh flex-col bg-paper rail:flex-row">
      <aside
        data-surface="rail"
        className="relative isolate flex flex-col gap-4 bg-signboard px-4 py-4 text-white sm:px-6 rail:sticky rail:top-0 rail:h-dvh rail:w-[var(--rail-width)] rail:shrink-0 rail:gap-6 rail:overflow-y-auto rail:px-5 rail:pt-5 rail:pb-6 rail:[@media(54rem<height<=60rem)]:has-[[data-step-rail]]:gap-4 rail:[@media(height<=54rem)]:has-[[data-step-rail]]:gap-2.5 rail:[@media(48rem<height<=54rem)]:has-[[data-step-rail]]:pb-4 rail:[@media(height<=48rem)]:has-[[data-step-rail]]:pb-2"
      >
        <RailBands />
        {/* On the desktop rail the header ends exactly where the top bar does, so their two dividers run as one line. */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-rail-line/70 pb-4 rail:block rail:h-[calc(var(--spacing-topbar)-1.25rem)] rail:shrink-0 rail:pb-0">
          <Link to="/" className="inline-flex items-center gap-2.5 text-section leading-[30px] tracking-[-0.015em] text-white no-underline underline-offset-4 hover:underline">
            <BrandMark size={MARK_SIZE} className="shrink-0" />
            {shellWords.appName}
          </Link>
          {projectName !== null && (
            <p className="min-w-0 truncate text-meta text-rail-soft rail:mt-1.5 rail:pl-10" title={projectName}>
              {projectName}
            </p>
          )}
        </div>
        {rail}
        {/* The rail's foot: the AI notice (desktop rail only) directly above the account card. */}
        <div className={cn('flex-col gap-2 rail:mt-auto rail:flex rail:[@media(height<=48rem)]:gap-1', account ? 'flex' : 'hidden')}>
          <ReviewNotice onRail className="hidden rail:block" />
          {account && <AccountCard account={account} />}
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex min-h-topbar flex-none flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-hairline bg-panel/95 px-4 py-3 backdrop-blur-xs sm:px-6 rail:h-topbar rail:flex-nowrap rail:py-0 design:px-8">
          <div className="min-w-0">
            {eyebrow && <p className="text-caption font-semibold tracking-[0.06em] text-signboard uppercase">{eyebrow}</p>}
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h1 className="text-screen tracking-[-0.015em] text-ink">{title}</h1>
              {status && <p className="min-w-0 truncate text-table text-ink-muted" title={status}>{status}</p>}
            </div>
          </div>
          {headerCenter && <div className="absolute left-1/2 -translate-x-1/2">{headerCenter}</div>}
          {headerAction}
          {policy !== undefined && (
            <div className="rail:shrink-0">
              <Pill icon={FileText}>
                {policy && <StatusDot ok={policy.confirmed} />}
                {policyText(policy)}
              </Pill>
            </div>
          )}
        </header>

        {/* A column down to the window's foot, so a screen (or a loading stage) can fill the height that is left. */}
        <main className="relative flex flex-1 flex-col px-4 py-5 sm:px-6 sm:py-6 design:px-8 design:py-8">
          <div ref={contentRef} className="mx-auto flex w-full max-w-[var(--workspace-max-width)] flex-1 flex-col">
            {children}
          </div>
          {/* Below the rail breakpoint the rail is a top band, so the notice closes the screen instead. */}
          <ReviewNotice className="mx-auto mt-6 w-full max-w-[var(--workspace-max-width)] rail:hidden" />
        </main>
      </div>
    </div>
  );
}

/** Draws the faint C bands spreading from the rail's mark; desktop rail only, purely decorative. */
function RailBands() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 hidden overflow-hidden rail:block">
      <div className="absolute" style={{ left: `calc(1.25rem + ${MARK_SIZE * RING_CENTRE_X}px)`, top: `calc(1.25rem + ${MARK_SIZE * RING_CENTRE_Y}px)` }}>
        {BANDS.map((band) => (
          <BrandMark
            key={band.size}
            part="ring"
            size={band.size}
            className="absolute"
            style={{ left: -band.size * RING_CENTRE_X, top: -band.size * RING_CENTRE_Y, opacity: band.opacity }}
          />
        ))}
      </div>
    </div>
  );
}

/** Shows who is signed in and a clear way out: one row on the top band, stacked at the foot of the desktop rail. */
function AccountCard({ account }: { account: RailAccount }) {
  const name = account.email ?? shellWords.yourAccount;
  return (
    <div className="flex items-center gap-3 rounded-panel border border-rail-line/70 bg-white/[0.06] p-2.5 rail:block rail:p-3">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-table font-semibold text-signboard uppercase">
          {name.charAt(0)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-caption text-rail-soft">{shellWords.signedIn}</p>
          <p className="truncate text-meta text-white" title={name}>{name}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={account.onSignOut}
        className="inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-control border border-white/35 px-3 text-table font-semibold text-white transition-[color,background-color,border-color] hover:border-white hover:bg-white hover:text-signboard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rail-focus rail:mt-3 rail:w-full"
      >
        <LogOut aria-hidden="true" className="size-4" strokeWidth={2.25} />
        {shellWords.signOut}
      </button>
    </div>
  );
}

/** Says, as plain text, that results are AI-assisted estimates a person checks: soft blue on the rail, muted ink on paper. */
function ReviewNotice({ onRail = false, className }: { onRail?: boolean; className?: string }) {
  return (
    <p className={cn('text-caption', onRail ? 'text-rail-soft' : 'text-ink-muted', className)}>
      <Info aria-hidden="true" className="mr-1 inline-block size-3.5 align-[-3px]" strokeWidth={2.25} />
      <strong className={cn('font-semibold', onRail ? 'text-white' : 'text-ink')}>{shellWords.reviewLead}</strong>{' '}
      {shellWords.reviewNote}
    </p>
  );
}

/** Frames one always-on fact of the top bar as a calm, scannable metadata pill with a leading icon. */
function Pill({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <p className="inline-flex min-h-8 items-center gap-2 rounded-control border border-hairline bg-subtle py-1 pr-3 pl-3 sm:pl-2.5 text-meta whitespace-nowrap text-ink">
      <Icon aria-hidden="true" className="size-3.5 shrink-0 text-control max-sm:hidden" strokeWidth={2.25} />
      {children}
    </p>
  );
}

/** A small dot beside the policy version: green once confirmed, amber while it still needs confirming. */
function StatusDot({ ok }: { ok: boolean }) {
  return <span aria-hidden="true" className={cn('-mr-0.5 size-2 shrink-0 rounded-full', ok ? 'bg-can' : 'bg-side-effect')} />;
}

/** Names the newest policy version, as in "Latest version 2" or "Latest version 1, not confirmed", and says on hover
 * that a step may be showing an earlier one. */
function policyText(policy: PolicyPill | null): ReactNode {
  if (!policy) return shellWords.noPolicyYet;
  return (
    <span title={shellWords.policyVersionHint}>
      {shellWords.policyVersion} <strong className="font-semibold text-ink">{policy.number}</strong>
      {!policy.confirmed && `, ${shellWords.notConfirmed}`}
    </span>
  );
}
