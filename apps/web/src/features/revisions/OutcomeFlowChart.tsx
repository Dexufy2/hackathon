import { useId, useMemo, useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import type { Citizen, RetestResult } from '@civic/core';
import { Button } from '@components/ui/button';
import { outcomeWords } from '@constants/copy';
import { colors, outcomeTones, statusColors } from '@constants/theme';
import { cn } from '@utils/cn';
import { BandCitizenDrawer } from './BandCitizenDrawer';
import { FlowBandList } from './FlowBandList';
import { FlowBands } from './FlowBands';
import { FlowOutcomeBox } from './FlowOutcomeBox';
import { buildOutcomeFlow, type OutcomeFlowLayout } from './outcomeFlow';
import type { FlowBand } from './outcomeFlowGeometry';
import { assumedIn } from './resultsFacts';
import { flowChartWords } from './revisionsCopy';
import { useBandSelection, type BandSelection } from './useBandSelection';
import { useFlowChartWidth } from './useFlowChartWidth';
import { useOutcomeFlowMotion } from './useOutcomeFlowMotion';

// The "who moved" chart on Results (step 6): an interactive SVG flow diagram showing how test citizens moved between
// two policy versions. Every band that moved takes the colour of its destination box so a move into Unclear never reads
// as Can claim, while bands whose test citizens kept their outcome stay plain grey (FlowBands); every box uses
// OutcomeTag's shapes and words (FlowOutcomeBox), and selecting a band reveals its test citizens with an optional
// "Play as this citizen" jump into Explore. The chart fills its panel from the sm breakpoint up; on a phone the same
// bands show as a list of from → to rows (FlowBandList), which on wider screens stays for screen readers and the
// keyboard only.

interface OutcomeFlowChartProps {
  result: RetestResult;
  citizens: readonly Citizen[];
  /** True when Explore (step 8) is unlocked and "Play as this citizen" actions may appear. */
  canExplore?: boolean;
  /** Opens Explore as the chosen test citizen. */
  onPlayCitizen?: (citizenId: string) => void;
  className?: string;
}

/** Draws the SVG diagram: the two version headings, the bands and their badges, both columns of boxes and the moving dots. */
function FlowDiagram({ flow, selection }: { flow: OutcomeFlowLayout; selection: BandSelection }) {
  const { activeBand, focusKey } = selection;
  return (
    <svg
      viewBox={`0 0 ${flow.width} ${flow.height}`}
      role="img"
      aria-label={flowChartWords.svgLabel(flow.total, flow.fromVersion, flow.toVersion)}
      className="block h-auto w-full select-none"
    >
      <text x={4} y={17} fontSize={14} fontWeight={600} fill={colors.inkMuted}>
        {flowChartWords.versionColumn(flow.fromVersion)}
      </text>
      <text x={flow.width - 4} y={17} textAnchor="end" fontSize={14} fontWeight={600} fill={colors.inkMuted}>
        {flowChartWords.versionColumn(flow.toVersion)}
      </text>

      {/* Bands: kept bands grey and underneath, moved bands in their destination's ink, then the count badges. */}
      <FlowBands bands={flow.bands} selection={selection} />

      {/* Left and right outcome boxes. */}
      <g>
        {flow.beforeBoxes.map((box) => (
          <FlowOutcomeBox
            key={`before-${box.outcome}`}
            box={box}
            highlighted={activeBand?.before === box.outcome || focusKey?.startsWith(`${box.outcome}->`) === true}
          />
        ))}
        {flow.afterBoxes.map((box) => (
          <FlowOutcomeBox
            key={`after-${box.outcome}`}
            box={box}
            highlighted={activeBand?.after === box.outcome || focusKey?.endsWith(`->${box.outcome}`) === true}
          />
        ))}
      </g>

      {/* Moving citizen dots: static settled position in after box, animated only via transform & opacity. */}
      <g data-slot="flow-dots" aria-hidden="true" pointerEvents="none" style={{ willChange: 'transform' }}>
        {flow.dots.map((dot) => (
          <circle
            key={dot.id}
            data-dot-id={dot.id}
            cx={dot.endX}
            cy={dot.endY}
            r={2.2}
            fill={statusColors[outcomeTones[dot.after]].ink}
            fillOpacity={focusKey !== null && focusKey !== dot.bandKey ? 0.2 : 0.88}
          />
        ))}
      </g>
    </svg>
  );
}

/** Picks the notes under the chart: why a move out of Can claim differs from the cards above, shown only when the
 * chart has that band, then the sampling and assumed-coverage notes when they apply. */
function flowNotes(flow: OutcomeFlowLayout, assumed: boolean): string[] {
  const has = (after: FlowBand['after']) => flow.bands.some((band) => band.before === 'route_open' && band.after === after);
  const lost = (['blocked', 'excluded'] as const).filter(has).map((outcome) => outcomeWords[outcome]);
  return [
    lost.length > 0 ? flowChartWords.lostClaimNote(lost) : '',
    has('unknown') ? flowChartWords.unclearNote : '',
    flow.sampled ? flowChartWords.sampledNote(flow.dots.length, flow.total) : '',
    assumed ? flowChartWords.assumedNote : '',
  ].filter(Boolean);
}

/** Shows how every test citizen's outcome moved between two versions, with band selection and moving dots. */
export function OutcomeFlowChart({ result, citizens, canExplore = false, onPlayCitizen, className }: OutcomeFlowChartProps) {
  const headingId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const chartBoxRef = useRef<HTMLDivElement>(null);
  const chartWidth = useFlowChartWidth(chartBoxRef);
  const flow = useMemo(() => buildOutcomeFlow(result, chartWidth), [result, chartWidth]);
  const signature = `${result.fromVersion}-${result.toVersion}-${result.transitions.length}-${flow.bands.map((b) => `${b.key}:${b.count}`).join(',')}`;
  const replay = useOutcomeFlowMotion(rootRef, flow.dots, signature);
  const selection = useBandSelection(flow.bands);
  const citizenNames = useMemo(() => new Map(citizens.map((citizen) => [citizen.id, citizen.name])), [citizens]);
  const notes = flowNotes(flow, assumedIn(result));
  const panelClass = cn('rounded-panel border border-hairline bg-subtle/40 p-4', className);

  if (flow.total === 0) {
    return (
      <section aria-labelledby={headingId} className={panelClass}>
        <h3 id={headingId} className="text-table font-semibold text-ink">{flowChartWords.title}</h3>
        <p className="mt-2 text-table text-ink-muted">{flowChartWords.empty}</p>
      </section>
    );
  }

  return (
    <section ref={rootRef} aria-labelledby={headingId} className={panelClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 id={headingId} className="text-table font-semibold text-ink">{flowChartWords.title}</h3>
          <p className="mt-0.5 text-meta text-ink-muted">{flowChartWords.selectHint}</p>
        </div>
        {flow.dots.length > 0 && (
          <Button variant="outline" size="xs" onClick={replay} aria-label={flowChartWords.replayLabel} className="hidden sm:inline-flex">
            <RotateCcw aria-hidden="true" className="size-3.5" />
            {flowChartWords.replay}
          </Button>
        )}
      </div>

      <div ref={chartBoxRef} className="mt-3 hidden sm:block">
        <FlowDiagram flow={flow} selection={selection} />
      </div>

      <FlowBandList bands={flow.bands} selection={selection} />

      {selection.activeBand && (
        <BandCitizenDrawer
          band={selection.activeBand}
          citizenNames={citizenNames}
          canPlay={canExplore && typeof onPlayCitizen === 'function'}
          onPlayCitizen={onPlayCitizen}
          onClear={selection.clearSelection}
          drawerRef={selection.drawerRef}
        />
      )}

      {notes.length > 0 && (
        <div className="mt-3 grid gap-1.5 text-meta text-ink-muted">
          {notes.map((note) => <p key={note}>{note}</p>)}
        </div>
      )}
    </section>
  );
}
