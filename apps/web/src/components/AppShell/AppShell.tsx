import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { shellWords } from '@constants/copy';

// The frame every screen sits in: the blue step rail, a 56 px top bar and the panel area. The shell fills exactly one
// viewport; the page never scrolls, only the panel area does when a screen overflows it. It is pure presentation:
// everything it shows arrives as props.

export interface PolicyPill { number: number; confirmed: boolean }
export interface SpendPill { spentUsd: number; limitUsd: number }
/** The current job's cost, shown beside the spend; label defaults to "This run", and Retest passes "This retest". */
export interface RunCostPill { usd: number; label?: string }

export interface AppShellProps {
  projectName: string | null;
  title: string;
  status?: string;
  policy: PolicyPill | null;
  spend: SpendPill | null;
  runCost?: RunCostPill | null;
  rail: ReactNode;
  children?: ReactNode;
}

/** Lays out the rail, the top bar with the policy and spend pills, and the screen's panel area. */
export function AppShell({ projectName, title, status, policy, spend, runCost, rail, children }: AppShellProps) {
  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)] overflow-hidden bg-paper rail:grid-cols-[var(--rail-width)_minmax(0,1fr)] rail:grid-rows-1">
      <aside data-surface="rail" className="relative flex min-h-0 flex-col gap-3 overflow-y-auto bg-signboard px-4 py-3 text-white rail:gap-6 rail:py-5">
        <div>
          <Link to="/" className="text-title text-white no-underline underline-offset-3 hover:underline">{shellWords.appName}</Link>
          <p className="mt-1 text-meta text-rail-soft">{projectName ?? shellWords.noProjectOpen}</p>
        </div>
        {rail}
        <p className="mt-auto hidden text-meta text-rail-soft rail:block">{shellWords.railNote}</p>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex h-topbar flex-none items-center gap-4 border-b border-hairline bg-panel px-5">
          <h1 className="flex-none text-screen">{title}</h1>
          {status && <p className="min-w-0 truncate text-table text-ink-muted">{status}</p>}
          <div className="ml-auto flex flex-none items-center gap-2">
            <Pill>{policyText(policy)}</Pill>
            {runCost && <Pill><RunCostText runCost={runCost} /></Pill>}
            <Pill>{spend ? <SpendText spend={spend} /> : shellWords.spendNotKnown}</Pill>
          </div>
        </header>
        <main className="relative min-h-0 flex-1 overflow-auto p-gutter">{children}</main>
      </div>
    </div>
  );
}

/** Frames one always-on fact of the top bar as a 32 px pill. */
function Pill({ children }: { children: ReactNode }) {
  return (
    <p className="inline-flex h-8 items-center gap-1.5 rounded-control border border-control bg-panel px-2.5 text-table whitespace-nowrap">
      {children}
    </p>
  );
}

/** Names the policy version the project is on, as in "Policy version 2" or "Policy version 1, not confirmed". */
function policyText(policy: PolicyPill | null): ReactNode {
  if (!policy) return shellWords.noPolicyYet;
  return (
    <span>
      {shellWords.policyVersion} <strong className="font-semibold">{policy.number}</strong>
      {!policy.confirmed && `, ${shellWords.notConfirmed}`}
    </span>
  );
}

/** Writes the current job's cost in dollars, as in "This run USD 0.12". */
function RunCostText({ runCost }: { runCost: RunCostPill }) {
  return (
    <span>
      {runCost.label ?? shellWords.thisRun}{' '}
      <strong className="font-num font-semibold tabular-nums">{shellWords.usd} {runCost.usd.toFixed(2)}</strong>
    </span>
  );
}

/** Writes the spend so far against the limit in dollars, as in "Spent so far USD 0.35 of USD 10.00". */
function SpendText({ spend }: { spend: SpendPill }) {
  return (
    <span>
      {shellWords.spentSoFar}{' '}
      <strong className="font-num font-semibold tabular-nums">{shellWords.usd} {spend.spentUsd.toFixed(2)}</strong>{' '}
      {shellWords.of} <span className="font-num tabular-nums">{shellWords.usd} {spend.limitUsd.toFixed(2)}</span>
    </span>
  );
}
