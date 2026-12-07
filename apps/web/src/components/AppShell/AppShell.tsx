import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { FileText, LogOut, Receipt, Wallet, type LucideIcon } from 'lucide-react';
import { BrandMark, RING_CENTRE_X, RING_CENTRE_Y, RING_INNER_RATIO } from '@components/BrandMark/BrandMark';
import { useScreenReveal } from '@components/Motion/useScreenReveal';
import { shellWords } from '@constants/copy';
import { cn } from '@utils/cn';

// The frame every screen sits in: a sticky blue rail (workspace navigation or the seven steps) on desktop (or compact top band on narrower viewports),
// a sticky context bar with the screen title and status/spend pills, and a natural-scrolling workspace container.
// Pure presentation: everything it shows arrives as props.

export interface PolicyPill { number: number; confirmed: boolean }
export interface SpendPill { spentUsd: number; limitUsd: number }
/** The current job's cost, shown beside the spend; label defaults to "This run", and Retest passes "This retest". */
export interface RunCostPill { usd: number; label?: string }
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
export function AppShell({ projectName, eyebrow, title, status, policy, spend, runCost, revealKey, rail, account = null, children }: AppShellProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  useScreenReveal(contentRef, revealKey ?? title);

  return (
    <div className="flex min-h-dvh flex-col bg-paper rail:flex-row">
      <aside
        data-surface="rail"
        className="relative isolate flex flex-col gap-4 bg-signboard px-4 py-4 text-white sm:px-6 rail:sticky rail:top-0 rail:h-dvh rail:w-[var(--rail-width)] rail:shrink-0 rail:gap-6 rail:overflow-y-auto rail:px-5 rail:pt-5 rail:pb-6"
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
        {account && <div className="rail:mt-auto"><AccountCard account={account} /></div>}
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
          <div className="flex flex-wrap items-center gap-2 rail:shrink-0 rail:flex-nowrap">
            {policy !== undefined && (
              <Pill icon={FileText}>
                {policy && <StatusDot ok={policy.confirmed} />}
                {policyText(policy)}
              </Pill>
            )}
            {runCost && <Pill icon={Receipt}><RunCostText runCost={runCost} /></Pill>}
            <Pill icon={Wallet}>
              {spend ? <SpendText spend={spend} /> : shellWords.spendNotKnown}
              {spend && <SpendMeter spend={spend} />}
            </Pill>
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
        className="inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-control border border-white/35 px-3 text-table font-semibold text-white transition-colors hover:border-white hover:bg-white hover:text-signboard rail:mt-3 rail:w-full"
      >
        <LogOut aria-hidden="true" className="size-4" strokeWidth={2.25} />
        {shellWords.signOut}
      </button>
    </div>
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

/** A thin meter of the spend against the limit; it turns amber from 80% and red at the limit. The text says the same. */
function SpendMeter({ spend }: { spend: SpendPill }) {
  const share = spend.limitUsd > 0 ? Math.min(spend.spentUsd / spend.limitUsd, 1) : 1;
  const tone = share >= 1 ? 'bg-blocked' : share >= 0.8 ? 'bg-side-effect' : 'bg-signboard';
  return (
    <span aria-hidden="true" className="ml-0.5 h-1.5 w-10 shrink-0 overflow-hidden rounded-full bg-hairline max-sm:hidden">
      <span className={cn('block h-full rounded-full', tone)} style={{ width: `${Math.max(share * 100, share > 0 ? 6 : 0)}%` }} />
    </span>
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
      <span className="max-sm:sr-only">{shellWords.spentSoFar} </span>
      <strong className="font-num font-semibold text-ink tabular-nums">{shellWords.usd} {spend.spentUsd.toFixed(2)}</strong>{' '}
      {shellWords.of} <span className="font-num tabular-nums">{shellWords.usd} {spend.limitUsd.toFixed(2)}</span>
    </span>
  );
}
