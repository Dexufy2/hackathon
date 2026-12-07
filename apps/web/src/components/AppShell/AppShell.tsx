import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { LogOut } from 'lucide-react';
import { BrandMark, RING_CENTRE_X, RING_CENTRE_Y, RING_INNER_RATIO } from '@components/BrandMark/BrandMark';
import { useScreenReveal } from '@components/Motion/useScreenReveal';
import { shellWords } from '@constants/copy';

// The frame every screen sits in: a sticky blue step rail on desktop (or compact top band on narrower viewports),
// a sticky context bar with the screen title and status/spend pills, and a natural-scrolling workspace container.
// Pure presentation: everything it shows arrives as props.

export interface PolicyPill { number: number; confirmed: boolean }
export interface SpendPill { spentUsd: number; limitUsd: number }
/** The current job's cost, shown beside the spend; label defaults to "This run", and Retest passes "This retest". */
export interface RunCostPill { usd: number; label?: string }
/** Who is signed in on the hosted site; the local app has none and shows its privacy note instead. */
export interface RailAccount { email: string | null; onSignOut: () => void }

export interface AppShellProps {
  projectName: string | null;
  title: string;
  status?: string;
  policy: PolicyPill | null;
  spend: SpendPill | null;
  runCost?: RunCostPill | null;
  /** Optional key that plays a subtle workspace reveal when switching steps. */
  revealKey?: string;
  rail: ReactNode;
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
export function AppShell({ projectName, title, status, policy, spend, runCost, revealKey, rail, account = null, children }: AppShellProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  useScreenReveal(contentRef, revealKey ?? title);

  return (
    <div className="flex min-h-dvh flex-col bg-paper rail:flex-row">
      <aside
        data-surface="rail"
        className="relative isolate flex flex-col gap-4 bg-signboard px-4 py-4 text-white sm:px-6 rail:sticky rail:top-0 rail:h-dvh rail:w-[var(--rail-width)] rail:shrink-0 rail:gap-6 rail:overflow-y-auto rail:px-5 rail:py-6"
      >
        <RailBands />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-rail-line/70 pb-4 rail:block">
          <Link to="/" className="inline-flex items-center gap-2.5 text-section leading-[30px] tracking-[-0.015em] text-white no-underline underline-offset-4 hover:underline">
            <BrandMark size={MARK_SIZE} className="shrink-0" />
            {shellWords.appName}
          </Link>
          <p className="min-w-0 truncate text-meta text-rail-soft rail:mt-2 rail:pl-10" title={projectName ?? shellWords.noProjectOpen}>
            {projectName ?? shellWords.noProjectOpen}
          </p>
        </div>
        {rail}
        <div className="rail:mt-auto">
          {account ? (
            <AccountCard account={account} />
          ) : (
            <p className="hidden border-t border-rail-line/60 pt-4 text-meta leading-5 text-rail-soft rail:block">{shellWords.railNote}</p>
          )}
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex min-h-topbar flex-none flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-b border-hairline bg-panel/95 px-4 py-3 backdrop-blur-xs sm:px-6 design:px-8">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3.5 gap-y-0.5">
            <h1 className="text-screen tracking-[-0.015em] text-ink">{title}</h1>
            {status && <p className="min-w-0 text-table text-ink-muted">{status}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Pill>{policyText(policy)}</Pill>
            {runCost && <Pill><RunCostText runCost={runCost} /></Pill>}
            <Pill>{spend ? <SpendText spend={spend} /> : shellWords.spendNotKnown}</Pill>
          </div>
        </header>

        <main className="relative flex-1 px-4 py-5 sm:px-6 sm:py-6 design:px-8 design:py-8">
          <div ref={contentRef} className="mx-auto w-full max-w-[var(--workspace-max-width)]">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

/** Draws the faint C bands spreading from the rail's mark; desktop rail only, purely decorative. */
function RailBands() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 hidden overflow-hidden rail:block">
      <div className="absolute" style={{ left: `calc(1.25rem + ${MARK_SIZE * RING_CENTRE_X}px)`, top: `calc(1.5rem + ${MARK_SIZE * RING_CENTRE_Y}px)` }}>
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

/** Shows who is signed in, with the way out beside it. */
function AccountCard({ account }: { account: RailAccount }) {
  const name = account.email ?? shellWords.yourAccount;
  return (
    <div className="flex items-center gap-3 rounded-panel border border-rail-line/70 bg-white/[0.06] py-2 pr-2 pl-2.5">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-table font-semibold text-signboard uppercase">
        {name.charAt(0)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-caption text-rail-soft">{shellWords.signedIn}</p>
        <p className="truncate text-meta text-white" title={name}>{name}</p>
      </div>
      <button
        type="button"
        onClick={account.onSignOut}
        aria-label={shellWords.signOut}
        title={shellWords.signOut}
        className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-control text-rail-soft transition-colors hover:bg-rail-hover hover:text-white"
      >
        <LogOut className="size-4" strokeWidth={2.25} />
      </button>
    </div>
  );
}

/** Frames one always-on fact of the top bar as a calm, scannable metadata pill. */
function Pill({ children }: { children: ReactNode }) {
  return (
    <p className="inline-flex min-h-8 items-center gap-1.5 rounded-control border border-hairline bg-subtle px-3 py-1 text-meta text-ink whitespace-nowrap">
      {children}
    </p>
  );
}

/** Names the policy version the project is on, as in "Policy version 2" or "Policy version 1, not confirmed". */
function policyText(policy: PolicyPill | null): ReactNode {
  if (!policy) return shellWords.noPolicyYet;
  return (
    <span>
      {shellWords.policyVersion} <strong className="font-semibold text-ink">{policy.number}</strong>
      {!policy.confirmed && `, ${shellWords.notConfirmed}`}
    </span>
  );
}

/** Writes the current job's cost in dollars, as in "This run USD 0.12". */
function RunCostText({ runCost }: { runCost: RunCostPill }) {
  return (
    <span>
      {runCost.label ?? shellWords.thisRun}{' '}
      <strong className="font-num font-semibold text-ink tabular-nums">{shellWords.usd} {runCost.usd.toFixed(2)}</strong>
    </span>
  );
}

/** Writes the spend so far against the limit in dollars, as in "Spent so far USD 0.35 of USD 10.00". */
function SpendText({ spend }: { spend: SpendPill }) {
  return (
    <span>
      {shellWords.spentSoFar}{' '}
      <strong className="font-num font-semibold text-ink tabular-nums">{shellWords.usd} {spend.spentUsd.toFixed(2)}</strong>{' '}
      {shellWords.of} <span className="font-num tabular-nums">{shellWords.usd} {spend.limitUsd.toFixed(2)}</span>
    </span>
  );
}
