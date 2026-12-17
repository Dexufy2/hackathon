import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import type { ImpactDelta, RetestImpacts } from '@civic/core';
import { assumedCoverageWords, populationImpactWords } from '@constants/copy';
import { assumedCanClaimChange, canClaimMinimumNote, canClaimOf } from '@utils/assumedCoverage';
import { cn } from '@utils/cn';
import { figureTextClass } from '@utils/figure';
import { useRevealMotion } from './useRefineMotion';

// Projects how a policy revision changes Malaysian household outcomes between two versions, from the 10,000-profile
// OpenDOSM statistical microsimulation. Renders inside RetestScreen only when RetestResult.impactDelta is present.

interface RetestImpactDeltaCardProps {
  delta: ImpactDelta;
  /** Both versions' estimates, so a Can claim minimum can be shown beside the other version's count. */
  impacts?: RetestImpacts;
  /** Play a subtle entrance when the officer just ran this retest. */
  fresh?: boolean;
  className?: string;
}

/** Displays projected Malaysian household eligibility and blocked deltas between two versions. */
export function RetestImpactDeltaCard({ delta, impacts, fresh = false, className }: RetestImpactDeltaCardProps) {
  const cardRef = useRef<HTMLElement>(null);
  const [showStates, setShowStates] = useState(false);
  useRevealMotion(cardRef, `${delta.fromVersion}-${delta.toVersion}`, {
    fromY: 8,
    duration: 0.22,
    skipInitial: !fresh,
  });

  const movedStates = delta.byStateDelta
    .filter((row) => Math.round(row.eligibleHouseholdsDelta) !== 0 || Math.round(row.blockedHouseholdsDelta) !== 0)
    .sort((a, b) => Math.abs(b.eligibleHouseholdsDelta) + Math.abs(b.blockedHouseholdsDelta) - (Math.abs(a.eligibleHouseholdsDelta) + Math.abs(a.blockedHouseholdsDelta)));
  const stateRows = movedStates.length > 0 ? movedStates : delta.byStateDelta;
  // Households assumed to qualify are never Can claim, so a Can claim count is a minimum and Blocked is an upper bound.
  const assumed = delta.assumedCoverage === true;
  const blockedChange = populationImpactWords.blockedDelta(delta.blockedHouseholdsDelta, delta.blockedPctDelta);
  const canClaim = assumedCanClaim(delta, impacts);
  const note = canClaim.minimumNote ? `${canClaim.minimumNote} ${assumedCoverageWords.changeNote}` : assumedCoverageWords.changeNote;

  return (
    <section
      ref={cardRef}
      aria-label={populationImpactWords.heading}
      className={cn('rounded-panel border border-hairline bg-subtle/50 p-4', className)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-table font-semibold text-ink">
            {populationImpactWords.beforeAfterTitle(delta.fromVersion, delta.toVersion)}
          </h3>
          <p className="mt-0.5 text-meta text-ink-muted">{populationImpactWords.subtitle(delta.byStateDelta.map((row) => row.state))}</p>
        </div>
        {stateRows.length > 0 && (
          <button
            type="button"
            aria-expanded={showStates}
            onClick={() => setShowStates((open) => !open)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-control border border-hairline bg-panel px-2.5 text-meta font-semibold text-ink transition-colors hover:border-control hover:bg-panel-hover"
          >
            <span>{populationImpactWords.byState}</span>
            {showStates ? (
              <ChevronUp aria-hidden="true" className="size-3.5" />
            ) : (
              <ChevronDown aria-hidden="true" className="size-3.5" />
            )}
          </button>
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {assumed ? (
          <DeltaTile label={populationImpactWords.eligible} value={canClaim.value} direction={0} favorable="neutral" />
        ) : (
          <DeltaTile
            label={populationImpactWords.eligible}
            value={populationImpactWords.eligibleDelta(delta.eligibleHouseholdsDelta, delta.eligiblePctDelta)}
            direction={signOf(delta.eligibleHouseholdsDelta)}
            favorable={delta.eligibleHouseholdsDelta > 0 ? 'good' : delta.eligibleHouseholdsDelta < 0 ? 'warn' : 'neutral'}
          />
        )}
        <DeltaTile
          label={populationImpactWords.blocked}
          value={assumed ? assumedCoverageWords.upperBoundOf(blockedChange) : blockedChange}
          direction={signOf(delta.blockedHouseholdsDelta)}
          favorable={delta.blockedHouseholdsDelta < 0 ? 'good' : delta.blockedHouseholdsDelta > 0 ? 'warn' : 'neutral'}
        />
      </div>
      {assumed && <p className="mt-2 text-meta text-ink-muted">{note}</p>}

      {showStates && stateRows.length > 0 && <StateDeltaTable rows={stateRows} showEligible={!assumed} />}
    </section>
  );
}

/** The Can claim tile's words when some version assumed who qualifies: both versions' counts, each minimum marked
 * "at least", when both estimates are at hand and both have households that surely can claim; else "can't be compared". */
function assumedCanClaim(delta: ImpactDelta, impacts?: RetestImpacts): { value: string; minimumNote?: string } {
  if (!impacts) return { value: assumedCoverageWords.changeCanClaim };
  const before = canClaimOf(impacts.before.impact, delta.fromVersion);
  const after = canClaimOf(impacts.after.impact, delta.toVersion);
  // The tile value stands alone, so "at least …" starts in sentence case.
  const value = assumedCanClaimChange(before, after);
  return { value: value.charAt(0).toUpperCase() + value.slice(1), minimumNote: canClaimMinimumNote(before, after) };
}

interface DeltaTileProps {
  label: string;
  value: string;
  direction: -1 | 0 | 1;
  favorable: 'good' | 'warn' | 'neutral';
}

/** Shows one signed household impact metric with direction icon and semantic surface. */
function DeltaTile({ label, value, direction, favorable }: DeltaTileProps) {
  const Icon = direction > 0 ? TrendingUp : direction < 0 ? TrendingDown : Minus;
  const surface =
    favorable === 'good'
      ? 'border-can/30 bg-can-tint/50 text-can'
      : favorable === 'warn'
        ? 'border-blocked/30 bg-blocked-tint/50 text-blocked'
        : 'border-hairline bg-panel text-ink-muted';

  return (
    <div className={cn('min-w-0 rounded-control border px-3.5 py-3', surface)}>
      <div className="flex items-center gap-1.5 text-meta font-semibold">
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        <span>{label}</span>
      </div>
      <p className={cn(figureTextClass, 'mt-1 text-table font-semibold text-ink')}>{value}</p>
    </div>
  );
}

/** Shows state-by-state eligible and blocked household deltas in a horizontally-safe table; without the eligible
 * column when Can claim can't be compared. */
function StateDeltaTable({ rows, showEligible }: { rows: ImpactDelta['byStateDelta']; showEligible: boolean }) {
  const tableRef = useRef<HTMLDivElement>(null);
  useRevealMotion(tableRef, true, { fromY: -6, duration: 0.18 });

  return (
    <div ref={tableRef} className="mt-3 overflow-x-auto rounded-control border border-hairline bg-panel">
      <table className="w-full min-w-[360px] border-collapse text-left text-meta">
        <thead>
          <tr className="border-b border-hairline bg-subtle text-ink-muted">
            <th scope="col" className="px-3 py-2 font-semibold">{populationImpactWords.stateColumn}</th>
            {showEligible && <th scope="col" className="px-3 py-2 text-right font-semibold">{populationImpactWords.eligible}</th>}
            <th scope="col" className="px-3 py-2 text-right font-semibold">{populationImpactWords.blocked}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {rows.map((row) => (
            <tr key={row.state}>
              <td className="px-3 py-2 font-semibold text-ink">{row.stateName}</td>
              {showEligible && (
                <td className={cn(figureTextClass, 'px-3 py-2 text-right text-ink')}>
                  {formatSignedCount(row.eligibleHouseholdsDelta)}
                </td>
              )}
              <td className={cn(figureTextClass, 'px-3 py-2 text-right text-ink')}>
                {formatSignedCount(row.blockedHouseholdsDelta)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Returns -1, 0, or 1 for a household delta after rounding. */
function signOf(delta: number): -1 | 0 | 1 {
  const rounded = Math.round(delta);
  return rounded > 0 ? 1 : rounded < 0 ? -1 : 0;
}

/** Formats a signed household count such as "+4,200", "-1,100", or "0". */
function formatSignedCount(delta: number): string {
  const rounded = Math.round(delta);
  const abs = Math.abs(rounded).toLocaleString('en-GB');
  if (rounded > 0) return `+${abs}`;
  if (rounded < 0) return `-${abs}`;
  return '0';
}
