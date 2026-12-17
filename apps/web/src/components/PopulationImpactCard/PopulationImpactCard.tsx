import { useId } from 'react';
import type { ImpactDelta, OutcomeBreakdown, OutcomeCount, PopulationImpact } from '@civic/core';
import { FactTag } from '@components/FactTag/FactTag';
import {
  assumedCoverageWords, populationImpactCardWords, type AssumedCoverageWords, type PopulationImpactWords,
} from '@constants/copy';
import { statusClassNames } from '@constants/theme';
import { assumedBarriersSentence, assumedReason, assumedTableNote, canClaimUnknown, isUpperBound } from '@utils/assumedCoverage';
import { cn } from '@utils/cn';
import { figureClass, figureTextClass } from '@utils/figure';

// OpenDOSM-weighted population impact summary: overall household projections, optional Before/After delta,
// vulnerable-group breakdown, and per-state summary. Uses h4 and p elements (never an h3) so ReportSheet's
// nine numbered h3 section headings stay intact. Figures use the shared figure faces (utils/figure), never the mono,
// so no zero is slashed. Its words come in as props (English unless the Bahasa Malaysia report passes its own); every
// figure is formatted the same way in both languages.

export interface PopulationImpactCardProps {
  impact: PopulationImpact;
  delta?: ImpactDelta;
  className?: string;
  /** The card's words; English when left out. */
  words?: PopulationImpactWords;
  /** The words for an estimate that assumed who qualifies; English when left out. */
  assumedWords?: AssumedCoverageWords;
}

interface TileConfig {
  key: keyof OutcomeBreakdown;
  label: string;
  inkClass: string;
  tintClass: string;
}

/** The four outcome tiles, labelled in the card's words. */
function tilesOf(w: PopulationImpactWords): TileConfig[] {
  return [
    { key: 'eligible', label: w.eligible, inkClass: statusClassNames.can.ink, tintClass: statusClassNames.can.tint },
    { key: 'blocked', label: w.blocked, inkClass: statusClassNames.blocked.ink, tintClass: statusClassNames.blocked.tint },
    { key: 'notCovered', label: w.notCovered, inkClass: statusClassNames.notCovered.ink, tintClass: statusClassNames.notCovered.tint },
    { key: 'unclear', label: w.unclear, inkClass: statusClassNames.unknown.ink, tintClass: statusClassNames.unknown.tint },
  ];
}

/** Formats a percentage to one decimal place (e.g. "42.5%"). */
function formatPct(pct: number): string {
  return `${pct.toFixed(1)}%`;
}

/** One outcome's share and households; Can claim's qualifier in their place when households were only assumed to
 * qualify, and "Up to" before a Blocked share that is an upper bound. */
function OutcomeTile({ tile, impact, w, aw }: { tile: TileConfig; impact: PopulationImpact; w: PopulationImpactWords; aw: AssumedCoverageWords }) {
  const metric: OutcomeCount = impact.overall[tile.key];
  const unknown = tile.key === 'eligible' && canClaimUnknown(impact);
  const upTo = tile.key === 'blocked' && isUpperBound(impact);
  return (
    <div className={cn('rounded-control border border-hairline px-3 py-2.5', tile.tintClass)}>
      <p className="text-meta font-semibold text-ink">{tile.label}</p>
      {unknown ? (
        <p className="mt-1 text-meta text-ink">{aw.canClaim}</p>
      ) : (
        <>
          <p className={cn(figureClass, 'mt-1 text-title', tile.inkClass)}>
            {upTo && <span className="mr-1 font-sans text-meta font-semibold tracking-normal">{aw.upTo}</span>}
            {formatPct(metric.pct)}
          </p>
          <p className={cn(figureTextClass, 'text-meta text-ink-muted')}>
            {w.households(metric.households)}
          </p>
        </>
      )}
    </div>
  );
}

/** The change from one version to the next. When either side assumed who qualifies, Can claim can't be compared and
 * the Blocked change is a change in an upper bound, said in words beside it. */
function DeltaBanner({ delta, w, aw }: { delta: ImpactDelta; w: PopulationImpactWords; aw: AssumedCoverageWords }) {
  const assumed = delta.assumedCoverage === true;
  const blocked = w.blockedDelta(delta.blockedHouseholdsDelta, delta.blockedPctDelta);
  return (
    <div className="mt-3 rounded-control border border-hairline bg-subtle px-3 py-2.5">
      <p className="text-meta font-semibold text-ink">
        {w.beforeAfterTitle(delta.fromVersion, delta.toVersion)}
      </p>
      <div className={cn(figureTextClass, 'mt-1 flex flex-wrap gap-x-5 gap-y-1 text-table')}>
        <span className={assumed ? 'text-ink' : statusClassNames.can.ink}>
          {assumed
            ? `${w.eligible}: ${aw.changeCanClaim}`
            : w.eligibleDelta(delta.eligibleHouseholdsDelta, delta.eligiblePctDelta)}
        </span>
        <span className={statusClassNames.blocked.ink}>{assumed ? aw.upperBoundOf(blocked) : blocked}</span>
      </div>
      {assumed && <p className="mt-1 text-meta text-ink-muted">{aw.changeNote}</p>}
    </div>
  );
}

/** One Can claim cell in the group and state tables: a dash when Can claim can't be estimated, never a 0.0% finding. */
function CanClaimCell({ count, unknown, aw }: { count: OutcomeCount; unknown: boolean; aw: AssumedCoverageWords }) {
  if (unknown) {
    return (
      <td className={cn(figureTextClass, 'py-1.5 pr-3 text-right text-ink-muted')}>
        <span aria-hidden="true">{aw.canClaimCell}</span>
        <span className="sr-only">{aw.canClaimCellLabel}</span>
      </td>
    );
  }
  return (
    <td className={cn(figureTextClass, 'py-1.5 pr-3 text-right font-semibold', statusClassNames.can.ink)}>
      {formatPct(count.pct)}
    </td>
  );
}

/** Shows weighted Malaysian household impact projections, vulnerable groups, and optional version-to-version deltas. */
export function PopulationImpactCard({
  impact, delta, className, words: w = populationImpactCardWords, assumedWords: aw = assumedCoverageWords,
}: PopulationImpactCardProps) {
  const headingId = useId();
  const visibleGroups = impact.vulnerableGroups.filter((group) => group.sampleSize > 0);
  const showStates = impact.byState.length > 1;
  const isMicrosim = impact.method === 'statistical_microsimulation';
  const states = impact.statesIncluded;
  const subtitle = isMicrosim ? w.microsimSubtitle(states) : w.subtitle(states);
  const sampleBadge = isMicrosim
    ? w.microsimSampleBadge(impact.sampleSize, impact.totalHouseholds, impact.dataYear, states)
    : w.sampleBadge(impact.sampleSize, impact.totalHouseholds, impact.dataYear, states);
  const caveat = impact.caveat ?? (isMicrosim ? w.microsimCaveat(impact.sampleSize) : undefined);
  const barriers = assumedBarriersSentence(impact, aw);
  const reason = assumedReason(impact, aw);
  const tableNote = assumedTableNote(impact, aw);
  const canClaimNotEstimated = canClaimUnknown(impact);

  return (
    <section
      aria-labelledby={headingId}
      className={cn('rounded-panel border border-hairline bg-panel p-5 shadow-xs', className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 id={headingId} className="text-title text-ink">
            {isMicrosim ? w.microsimHeading(impact.sampleSize) : w.heading}
          </h4>
          <p className="text-meta text-ink-muted">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FactTag source="data" label={w.fromData} />
          <span className={cn(figureTextClass, 'text-caption text-ink-muted')}>
            {sampleBadge}
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tilesOf(w).map((tile) => <OutcomeTile key={tile.key} tile={tile} impact={impact} w={w} aw={aw} />)}
      </div>
      {barriers && <p className="mt-3 text-table text-ink">{barriers}</p>}
      {reason && <p className="mt-1 text-meta text-ink-muted">{reason}</p>}

      {delta && <DeltaBanner delta={delta} w={w} aw={aw} />}

      {visibleGroups.length > 0 && (
        <div className="mt-4 border-t border-hairline pt-3">
          <p className="text-meta font-semibold text-ink">{w.vulnerableGroups}</p>
          {tableNote && <p className="mt-1 text-meta text-ink">{tableNote}</p>}
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-left text-table">
              <thead>
                <tr className="border-b border-hairline text-meta text-ink-muted">
                  <th className="py-1.5 pr-3 font-normal">{w.groupColumn}</th>
                  <th className="py-1.5 pr-3 text-right font-normal">{w.projectedHouseholds}</th>
                  <th className="py-1.5 pr-3 text-right font-normal">{w.eligible}</th>
                  <th className="py-1.5 text-right font-normal">{w.blocked}</th>
                </tr>
              </thead>
              <tbody>
                {visibleGroups.map((group) => (
                  <tr key={group.key} className="border-b border-hairline/60 last:border-b-0">
                    <td className="py-1.5 pr-3 text-ink">{w.groupLabel(group)}</td>
                    <td className={cn(figureTextClass, 'py-1.5 pr-3 text-right text-ink-muted')}>
                      {Math.round(group.projectedHouseholds).toLocaleString('en-GB')}
                    </td>
                    <CanClaimCell count={group.outcomes.eligible} unknown={canClaimNotEstimated} aw={aw} />
                    <td className={cn(figureTextClass, 'py-1.5 text-right font-semibold', statusClassNames.blocked.ink)}>
                      {formatPct(group.outcomes.blocked.pct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showStates && (
        <div className="mt-4 border-t border-hairline pt-3">
          <p className="text-meta font-semibold text-ink">{w.byState}</p>
          {tableNote && <p className="mt-1 text-meta text-ink">{tableNote}</p>}
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-left text-table">
              <thead>
                <tr className="border-b border-hairline text-meta text-ink-muted">
                  <th className="py-1.5 pr-3 font-normal">{w.stateColumn}</th>
                  <th className="py-1.5 pr-3 text-right font-normal">{w.projectedHouseholds}</th>
                  <th className="py-1.5 pr-3 text-right font-normal">{w.eligible}</th>
                  <th className="py-1.5 text-right font-normal">{w.blocked}</th>
                </tr>
              </thead>
              <tbody>
                {impact.byState.map((st) => (
                  <tr key={st.state} className="border-b border-hairline/60 last:border-b-0">
                    <td className="py-1.5 pr-3 text-ink">{st.stateName}</td>
                    <td className={cn(figureTextClass, 'py-1.5 pr-3 text-right text-ink-muted')}>
                      {Math.round(st.totalHouseholds).toLocaleString('en-GB')}
                    </td>
                    <CanClaimCell count={st.outcomes.eligible} unknown={canClaimNotEstimated} aw={aw} />
                    <td className={cn(figureTextClass, 'py-1.5 text-right font-semibold', statusClassNames.blocked.ink)}>
                      {formatPct(st.outcomes.blocked.pct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {caveat && (
        <p className="mt-3 border-t border-hairline pt-2.5 text-meta text-ink-muted">
          {caveat}
        </p>
      )}
    </section>
  );
}
