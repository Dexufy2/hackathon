import { useId } from 'react';
import type { ImpactDelta, OutcomeBreakdown, OutcomeCount, PopulationImpact } from '@civic/core';
import { FactTag } from '@components/FactTag/FactTag';
import { populationImpactWords } from '@constants/copy';
import { statusClassNames } from '@constants/theme';
import { cn } from '@utils/cn';
import { figureClass, figureTextClass } from '@utils/figure';

// OpenDOSM-weighted population impact summary: overall household projections, optional Before/After delta,
// vulnerable-group breakdown, and per-state summary. Uses h4 and p elements (never an h3) so ReportSheet's
// nine numbered h3 section headings stay intact. Figures use the shared figure faces (utils/figure), never the mono,
// so no zero is slashed.

export interface PopulationImpactCardProps {
  impact: PopulationImpact;
  delta?: ImpactDelta;
  className?: string;
}

interface TileConfig {
  key: keyof OutcomeBreakdown;
  label: string;
  inkClass: string;
  tintClass: string;
}

const TILES: TileConfig[] = [
  { key: 'eligible', label: populationImpactWords.eligible, inkClass: statusClassNames.can.ink, tintClass: statusClassNames.can.tint },
  { key: 'blocked', label: populationImpactWords.blocked, inkClass: statusClassNames.blocked.ink, tintClass: statusClassNames.blocked.tint },
  { key: 'notCovered', label: populationImpactWords.notCovered, inkClass: statusClassNames.notCovered.ink, tintClass: statusClassNames.notCovered.tint },
  { key: 'unclear', label: populationImpactWords.unclear, inkClass: statusClassNames.unknown.ink, tintClass: statusClassNames.unknown.tint },
];

/** Formats a percentage to one decimal place (e.g. "42.5%"). */
function formatPct(pct: number): string {
  return `${pct.toFixed(1)}%`;
}

/** Shows weighted Malaysian household impact projections, vulnerable groups, and optional version-to-version deltas. */
export function PopulationImpactCard({ impact, delta, className }: PopulationImpactCardProps) {
  const headingId = useId();
  const visibleGroups = impact.vulnerableGroups.filter((group) => group.sampleSize > 0);
  const showStates = impact.byState.length > 1;
  const isMicrosim = impact.method === 'statistical_microsimulation';
  const states = impact.statesIncluded;
  const subtitle = isMicrosim ? populationImpactWords.microsimSubtitle(states) : populationImpactWords.subtitle(states);
  const sampleBadge = isMicrosim
    ? populationImpactWords.microsimSampleBadge(impact.sampleSize, impact.totalHouseholds, impact.dataYear, states)
    : populationImpactWords.sampleBadge(impact.sampleSize, impact.totalHouseholds, impact.dataYear, states);
  const caveat = impact.caveat ?? (isMicrosim ? populationImpactWords.microsimCaveat(impact.sampleSize) : undefined);

  return (
    <section
      aria-labelledby={headingId}
      className={cn('rounded-panel border border-hairline bg-panel p-5 shadow-xs', className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 id={headingId} className="text-title text-ink">
            {isMicrosim ? populationImpactWords.microsimHeading(impact.sampleSize) : populationImpactWords.heading}
          </h4>
          <p className="text-meta text-ink-muted">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FactTag source="data" />
          <span className={cn(figureTextClass, 'text-caption text-ink-muted')}>
            {sampleBadge}
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TILES.map((tile) => {
          const metric: OutcomeCount = impact.overall[tile.key];
          return (
            <div
              key={tile.key}
              className={cn('rounded-control border border-hairline px-3 py-2.5', tile.tintClass)}
            >
              <p className="text-meta font-semibold text-ink">{tile.label}</p>
              <p className={cn(figureClass, 'mt-1 text-title', tile.inkClass)}>
                {formatPct(metric.pct)}
              </p>
              <p className={cn(figureTextClass, 'text-meta text-ink-muted')}>
                {populationImpactWords.households(metric.households)}
              </p>
            </div>
          );
        })}
      </div>

      {delta && (
        <div className="mt-3 rounded-control border border-hairline bg-subtle px-3 py-2.5">
          <p className="text-meta font-semibold text-ink">
            {populationImpactWords.beforeAfterTitle(delta.fromVersion, delta.toVersion)}
          </p>
          <div className={cn(figureTextClass, 'mt-1 flex flex-wrap gap-x-5 gap-y-1 text-table')}>
            <span className={statusClassNames.can.ink}>
              {populationImpactWords.eligibleDelta(delta.eligibleHouseholdsDelta, delta.eligiblePctDelta)}
            </span>
            <span className={statusClassNames.blocked.ink}>
              {populationImpactWords.blockedDelta(delta.blockedHouseholdsDelta, delta.blockedPctDelta)}
            </span>
          </div>
        </div>
      )}

      {visibleGroups.length > 0 && (
        <div className="mt-4 border-t border-hairline pt-3">
          <p className="text-meta font-semibold text-ink">{populationImpactWords.vulnerableGroups}</p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-left text-table">
              <thead>
                <tr className="border-b border-hairline text-meta text-ink-muted">
                  <th className="py-1.5 pr-3 font-normal">{populationImpactWords.groupColumn}</th>
                  <th className="py-1.5 pr-3 text-right font-normal">{populationImpactWords.projectedHouseholds}</th>
                  <th className="py-1.5 pr-3 text-right font-normal">{populationImpactWords.eligible}</th>
                  <th className="py-1.5 text-right font-normal">{populationImpactWords.blocked}</th>
                </tr>
              </thead>
              <tbody>
                {visibleGroups.map((group) => (
                  <tr key={group.key} className="border-b border-hairline/60 last:border-b-0">
                    <td className="py-1.5 pr-3 text-ink">{group.label}</td>
                    <td className={cn(figureTextClass, 'py-1.5 pr-3 text-right text-ink-muted')}>
                      {Math.round(group.projectedHouseholds).toLocaleString('en-GB')}
                    </td>
                    <td className={cn(figureTextClass, 'py-1.5 pr-3 text-right font-semibold', statusClassNames.can.ink)}>
                      {formatPct(group.outcomes.eligible.pct)}
                    </td>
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
          <p className="text-meta font-semibold text-ink">{populationImpactWords.byState}</p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-left text-table">
              <thead>
                <tr className="border-b border-hairline text-meta text-ink-muted">
                  <th className="py-1.5 pr-3 font-normal">{populationImpactWords.stateColumn}</th>
                  <th className="py-1.5 pr-3 text-right font-normal">{populationImpactWords.projectedHouseholds}</th>
                  <th className="py-1.5 pr-3 text-right font-normal">{populationImpactWords.eligible}</th>
                  <th className="py-1.5 text-right font-normal">{populationImpactWords.blocked}</th>
                </tr>
              </thead>
              <tbody>
                {impact.byState.map((st) => (
                  <tr key={st.state} className="border-b border-hairline/60 last:border-b-0">
                    <td className="py-1.5 pr-3 text-ink">{st.stateName}</td>
                    <td className={cn(figureTextClass, 'py-1.5 pr-3 text-right text-ink-muted')}>
                      {Math.round(st.totalHouseholds).toLocaleString('en-GB')}
                    </td>
                    <td className={cn(figureTextClass, 'py-1.5 pr-3 text-right font-semibold', statusClassNames.can.ink)}>
                      {formatPct(st.outcomes.eligible.pct)}
                    </td>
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
