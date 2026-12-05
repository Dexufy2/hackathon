import type { Project } from '@civic/core';
import type { PolicyPill, SpendPill } from '@components/AppShell/AppShell';
import type { SpendState } from '@hooks/useSpend';

// What the top bar's two pills say, read from the project and the spend.

/** Names the project's newest version and whether it is confirmed; null before any reading exists. */
export function policyPillOf(project: Project | null): PolicyPill | null {
  if (!project || project.versions.length === 0) return null;
  const newest = project.versions.reduce((latest, version) => (version.number > latest.number ? version : latest));
  return { number: newest.number, confirmed: Boolean(newest.confirmedAt) };
}

/** Gives the spend pill's figures once both are known. */
export function spendPillOf(spend: SpendState): SpendPill | null {
  return spend.spentUsd === null || spend.limitUsd === null ? null : { spentUsd: spend.spentUsd, limitUsd: spend.limitUsd };
}
