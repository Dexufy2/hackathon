import { useId, useMemo, useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import type { Citizen, Outcome, RetestResult } from '@civic/core';
import { outcomeIcons } from '@components/OutcomeTag/outcomeIcons';
import { Button } from '@components/ui/button';
import { outcomeWords } from '@constants/copy';
import { colors, outcomeTones, statusClassNames, statusColors } from '@constants/theme';
import { cn } from '@utils/cn';
import { figureClass } from '@utils/figure';
import { BandCitizenDrawer } from './BandCitizenDrawer';
import { FlowBandList } from './FlowBandList';
import { buildOutcomeFlow, type OutcomeFlowLayout } from './outcomeFlow';
import { FLOW_BADGE_HEIGHT, pillWidth } from './outcomeFlowBadges';
import type { FlowBand, FlowBox } from './outcomeFlowGeometry';
import { assumedIn } from './resultsFacts';
import { flowChartWords } from './revisionsCopy';
import { useBandSelection, type BandSelection } from './useBandSelection';
import { useFlowChartWidth } from './useFlowChartWidth';
import { useOutcomeFlowMotion } from './useOutcomeFlowMotion';

// The "who moved" chart on Results (step 6): an interactive SVG flow diagram showing how test citizens moved between
// two policy versions. Every band takes the colour of its destination box so a move into Unclear never reads as Can
// claim, every box uses OutcomeTag's shapes and words, and selecting a band reveals its test citizens with an optional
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

/** Derives two tidy lines for "Not covered by this policy" directly from outcomeWords.excluded so wording stays in sync. */
function labelLines(outcome: Outcome): readonly string[] {
  const full = outcomeWords[outcome];
  if (outcome !== 'excluded') return [full];
  const splitAt = full.indexOf('by this policy');
  if (splitAt > 0) return [full.slice(0, splitAt), full.slice(splitAt)];
  return [full];
}

/** Renders one outcome box inside the SVG with its OutcomeTag sign shape, word, and tabular count. */
function OutcomeBox({ box, highlighted }: { box: FlowBox; highlighted: boolean }) {
  const tone = outcomeTones[box.outcome];
  const palette = statusColors[tone];
  const Icon = outcomeIcons[box.outcome];
  const lines = labelLines(box.outcome);
  const cy = box.y + box.height / 2;
  const isBefore = box.side === 'before';
  const textLeft = isBefore ? box.x + 10 : box.dockX + box.dockWidth + 8;
  const textRight = isBefore ? box.dockX - 8 : box.x + box.width - 10;
  const dividerX = isBefore ? box.dockX - 2 : box.dockX + box.dockWidth + 2;

  return (
    <g data-box-side={box.side} data-box-outcome={box.outcome}>
      <rect
        x={box.x}
        y={box.y}
        width={box.width}
        height={box.height}
        rx={6}
        fill={palette.tint}
        stroke={palette.ink}
        strokeWidth={highlighted ? 2 : 1.25}
        strokeOpacity={highlighted ? 0.95 : 0.55}
        strokeDasharray={box.outcome === 'unknown' ? '4 3' : undefined}
      />
      <line
        x1={dividerX}
        y1={box.y + 6}
        x2={dividerX}
        y2={box.y + box.height - 6}
        stroke={palette.ink}
        strokeOpacity={0.18}
        strokeWidth={1}
      />
      <Icon
        x={textLeft}
        y={cy - 8}
        width={16}
        height={16}
        className={statusClassNames[tone].ink}
        aria-hidden="true"
      />
      {lines.length === 1 ? (
        <text
          x={textLeft + 22}
          y={cy + 4.5}
          fontSize={13}
          fontWeight={600}
          fill={colors.ink}
        >
          {lines[0]}
        </text>
      ) : (
        <text x={textLeft + 22} y={cy - 2} fontSize={12.5} fontWeight={600} fill={colors.ink}>
          <tspan x={textLeft + 22} dy="0">{lines[0]}</tspan>
          <tspan x={textLeft + 22} dy="14">{lines[1]}</tspan>
        </text>
      )}
      <text x={textRight} y={cy + 6} textAnchor="end" fontSize={18} fill={palette.ink} className={figureClass}>
        {box.count.toLocaleString('en-GB')}
      </text>
    </g>
  );
}

interface FlowBandShapeProps {
  band: FlowBand;
  selected: boolean;
  hovered: boolean;
  focused: boolean;
  dimmed: boolean;
  onSelect: () => void;
  onHoverChange: (hovered: boolean) => void;
}

/** Draws one Sankey band coloured by its destination box (band.after), with a high-contrast count badge. */
function FlowBandShape({ band, selected, hovered, focused, dimmed, onSelect, onHoverChange }: FlowBandShapeProps) {
  const palette = statusColors[outcomeTones[band.after]];
  const active = selected || focused;
  const fillOpacity = selected ? 0.5 : hovered || focused ? 0.36 : dimmed ? 0.1 : 0.24;
  const strokeOpacity = active ? 1 : hovered ? 0.8 : dimmed ? 0.22 : 0.55;
  const badgeW = pillWidth(band.count);
  const badgeH = FLOW_BADGE_HEIGHT;

  return (
    <g
      data-band={band.key}
      data-band-color={palette.ink}
      onClick={onSelect}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      className="cursor-pointer"
    >
      <path
        d={band.path}
        fill={palette.ink}
        fillOpacity={fillOpacity}
        stroke={active ? colors.signboard : palette.ink}
        strokeWidth={active ? 2 : 1}
        strokeOpacity={strokeOpacity}
        strokeDasharray={band.after === 'unknown' ? '4 3' : undefined}
        className="transition-[fill-opacity,stroke-opacity] duration-150"
      />
      {focused && (
        <path
          d={band.path}
          fill="none"
          stroke={colors.signboard}
          strokeWidth={2.5}
          pointerEvents="none"
        />
      )}
      <path
        d={band.centerPath}
        fill="none"
        stroke="transparent"
        strokeWidth={Math.max(band.thickness, 24)}
      />
      <rect
        x={band.label.x - badgeW / 2}
        y={band.label.y - badgeH / 2}
        width={badgeW}
        height={badgeH}
        rx={12}
        fill={selected ? colors.signboard : colors.panel}
        stroke={active ? colors.signboard : palette.ink}
        strokeWidth={focused ? 2 : 1.4}
        strokeDasharray={band.after === 'unknown' && !selected ? '3 2' : undefined}
      />
      <text
        x={band.label.x}
        y={band.label.y + 5.5}
        textAnchor="middle"
        fontSize={16}
        fill={selected ? colors.panel : palette.ink}
        className={figureClass}
      >
        {band.count.toLocaleString('en-GB')}
      </text>
    </g>
  );
}


/** Draws the SVG diagram: the two version headings, the bands, both columns of boxes and the moving dots. */
function FlowDiagram({ flow, selection }: { flow: OutcomeFlowLayout; selection: BandSelection }) {
  const { activeBand, hoveredKey, focusedKey, focusKey, toggleBand, setHovered } = selection;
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

      {/* Bands: coloured by their destination box (band.after), never by the source box. */}
      <g>
        {flow.bands.map((band) => (
          <FlowBandShape
            key={band.key}
            band={band}
            selected={activeBand?.key === band.key}
            hovered={hoveredKey === band.key}
            focused={focusedKey === band.key}
            dimmed={focusKey !== null && focusKey !== band.key}
            onSelect={() => toggleBand(band.key)}
            onHoverChange={(on) => setHovered(band.key, on)}
          />
        ))}
      </g>

      {/* Left and right outcome boxes. */}
      <g>
        {flow.beforeBoxes.map((box) => (
          <OutcomeBox
            key={`before-${box.outcome}`}
            box={box}
            highlighted={activeBand?.before === box.outcome || focusKey?.startsWith(`${box.outcome}->`) === true}
          />
        ))}
        {flow.afterBoxes.map((box) => (
          <OutcomeBox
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
