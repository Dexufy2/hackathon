import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, Play, RotateCcw } from 'lucide-react';
import type { Citizen, Outcome, RetestResult } from '@civic/core';
import { OutcomeTag } from '@components/OutcomeTag/OutcomeTag';
import { outcomeIcons } from '@components/OutcomeTag/outcomeIcons';
import { Button } from '@components/ui/button';
import { outcomeWords } from '@constants/copy';
import { colors, outcomeTones, statusClassNames, statusColors } from '@constants/theme';
import { cn } from '@utils/cn';
import { buildOutcomeFlow, type FlowBand, type FlowBox } from './outcomeFlow';
import { assumedIn } from './resultsFacts';
import { flowChartWords } from './revisionsCopy';
import { useOutcomeFlowMotion } from './useOutcomeFlowMotion';

// The "who moved" chart on Results (step 6): an interactive SVG flow diagram showing how test citizens moved between
// two policy versions. Every band takes the colour of its destination box so a move into Unclear never reads as Can
// claim, every box uses OutcomeTag's shapes and words, and selecting a band reveals its test citizens with an optional
// "Play as this citizen" jump into Explore.

const MAX_VISIBLE_CITIZENS = 12;
const FIGURE_FONT = 'system-ui, sans-serif';

interface OutcomeFlowChartProps {
  result: RetestResult;
  citizens: readonly Citizen[];
  /** True when Explore (step 8) is unlocked and "Play as this citizen" actions may appear. */
  canExplore?: boolean;
  /** Opens Explore as the chosen test citizen. */
  onPlayCitizen?: (citizenId: string) => void;
  className?: string;
}

/** Splits the long "Not covered by this policy" label onto two tidy lines while preserving full text spacing. */
function labelLines(outcome: Outcome): readonly string[] {
  const full = outcomeWords[outcome];
  if (outcome === 'excluded') return ['Not covered ', 'by this policy'];
  return [full];
}

/** Measures pill width for a count badge so 1- to 4-digit numbers sit comfortably inside. */
function pillWidth(count: number): number {
  const digits = count.toLocaleString('en-GB').length;
  if (digits <= 2) return 34;
  if (digits === 3) return 42;
  return 52;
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
      <text
        x={textRight}
        y={cy + 6}
        textAnchor="end"
        fontSize={18}
        fontWeight={700}
        fill={palette.ink}
        style={{ fontFamily: FIGURE_FONT, fontVariantNumeric: 'tabular-nums lining-nums' }}
      >
        {box.count.toLocaleString('en-GB')}
      </text>
    </g>
  );
}

interface FlowBandShapeProps {
  band: FlowBand;
  selected: boolean;
  hovered: boolean;
  dimmed: boolean;
  onRef: (el: SVGGElement | null) => void;
  onSelect: () => void;
  onKeyDown: (event: KeyboardEvent<SVGGElement>) => void;
  onHoverChange: (hovered: boolean) => void;
}

/** Draws one interactive Sankey band coloured by its destination box (band.after), with a high-contrast count badge. */
function FlowBandShape({ band, selected, hovered, dimmed, onRef, onSelect, onKeyDown, onHoverChange }: FlowBandShapeProps) {
  const palette = statusColors[outcomeTones[band.after]];
  const fillOpacity = selected ? 0.5 : hovered ? 0.36 : dimmed ? 0.1 : 0.24;
  const strokeOpacity = selected ? 1 : hovered ? 0.8 : dimmed ? 0.22 : 0.55;
  const badgeW = pillWidth(band.count);
  const badgeH = 24;
  const labelText = flowChartWords.bandLabel(band.count, outcomeWords[band.before], outcomeWords[band.after]);

  return (
    <g
      ref={onRef}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={labelText}
      data-band={band.key}
      data-band-color={palette.ink}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      className="group cursor-pointer outline-none focus-visible:outline-none"
    >
      <path
        d={band.path}
        fill={palette.ink}
        fillOpacity={fillOpacity}
        stroke={selected ? colors.signboard : palette.ink}
        strokeWidth={selected ? 2 : 1}
        strokeOpacity={strokeOpacity}
        strokeDasharray={band.after === 'unknown' ? '4 3' : undefined}
        className="transition-[fill-opacity,stroke-opacity] duration-150"
      />
      <path
        d={band.path}
        fill="none"
        stroke={colors.signboard}
        strokeWidth={2.5}
        pointerEvents="none"
        className="opacity-0 group-focus-visible:opacity-100"
      />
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
        stroke={selected ? colors.signboard : palette.ink}
        strokeWidth={1.4}
        strokeDasharray={band.after === 'unknown' && !selected ? '3 2' : undefined}
      />
      <text
        x={band.label.x}
        y={band.label.y + 5.5}
        textAnchor="middle"
        fontSize={16}
        fontWeight={700}
        fill={selected ? colors.panel : palette.ink}
        style={{ fontFamily: FIGURE_FONT, fontVariantNumeric: 'tabular-nums lining-nums' }}
      >
        {band.count.toLocaleString('en-GB')}
      </text>
    </g>
  );
}

interface BandDrawerProps {
  band: FlowBand;
  citizenNames: ReadonlyMap<string, string>;
  canPlay: boolean;
  onPlayCitizen?: (citizenId: string) => void;
  onClear: () => void;
  drawerRef: React.RefObject<HTMLDivElement | null>;
}

/** Lists up to 12 test citizens in the selected band with optional "Play as this citizen" buttons. */
function BandCitizenDrawer({ band, citizenNames, canPlay, onPlayCitizen, onClear, drawerRef }: BandDrawerProps) {
  const beforeWord = outcomeWords[band.before];
  const afterWord = outcomeWords[band.after];
  const heading = flowChartWords.bandHeading(band.count, beforeWord, afterWord);
  const visible = band.citizenIds.slice(0, MAX_VISIBLE_CITIZENS);
  const remaining = band.citizenIds.length - visible.length;

  return (
    <div
      ref={drawerRef}
      tabIndex={-1}
      role="region"
      aria-label={heading}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClear();
        }
      }}
      className="mt-3 rounded-control border border-hairline bg-panel p-3.5 focus:outline-none focus-visible:outline-2 focus-visible:outline-signboard"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-table font-semibold text-ink">{heading}</p>
          <span className="inline-flex items-center gap-1.5" aria-hidden="true">
            <OutcomeTag outcome={band.before} />
            <ArrowRight className="size-3.5 text-ink-muted" />
            <OutcomeTag outcome={band.after} />
          </span>
        </div>
        <Button variant="outline" size="xs" onClick={onClear}>
          {flowChartWords.clear}
        </Button>
      </div>

      <ul className="mt-2.5 divide-y divide-hairline">
        {visible.map((citizenId) => {
          const name = citizenNames.get(citizenId);
          const displayName = name ?? citizenId;
          return (
            <li key={citizenId} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-1 last:pb-0">
              <div className="min-w-0 text-table">
                <span className="font-semibold text-ink">{displayName}</span>
                {name && <span className="font-num text-meta text-ink-muted tabular-nums">{` · ${citizenId}`}</span>}
              </div>
              {canPlay && onPlayCitizen && (
                <Button
                  variant="outline"
                  size="xs"
                  aria-label={flowChartWords.playAsCitizenFor(displayName)}
                  onClick={() => onPlayCitizen(citizenId)}
                >
                  <Play aria-hidden="true" className="size-3" />
                  <span>{flowChartWords.playAsCitizen}</span>
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      {remaining > 0 && (
        <p className="mt-2 text-meta text-ink-muted">{flowChartWords.andMore(remaining)}</p>
      )}
    </div>
  );
}

/** Shows how every test citizen's outcome moved between two versions, with band selection and moving dots. */
export function OutcomeFlowChart({ result, citizens, canExplore = false, onPlayCitizen, className }: OutcomeFlowChartProps) {
  const headingId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const bandRefs = useRef(new Map<string, SVGGElement>());
  const restoreBandKey = useRef<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const flow = useMemo(() => buildOutcomeFlow(result), [result]);
  const signature = `${result.fromVersion}-${result.toVersion}-${result.transitions.length}-${flow.bands.map((b) => `${b.key}:${b.count}`).join(',')}`;
  const replay = useOutcomeFlowMotion(rootRef, flow.dots, signature);
  const citizenNames = useMemo(() => new Map(citizens.map((citizen) => [citizen.id, citizen.name])), [citizens]);

  const activeBand = selectedKey ? flow.bands.find((band) => band.key === selectedKey) ?? null : null;
  const focusKey = activeBand?.key ?? hoveredKey;
  const assumed = assumedIn(result);
  const canPlay = canExplore && typeof onPlayCitizen === 'function';

  // Move focus into the opened citizen list when a band is chosen, and restore focus to the band when cleared.
  useEffect(() => {
    if (activeBand) {
      drawerRef.current?.focus();
    } else if (restoreBandKey.current) {
      bandRefs.current.get(restoreBandKey.current)?.focus();
      restoreBandKey.current = null;
    }
  }, [activeBand]);

  const clearSelection = () => {
    restoreBandKey.current = activeBand?.key ?? null;
    setSelectedKey(null);
  };

  const toggleBand = (key: string) => {
    if (selectedKey === key) {
      clearSelection();
    } else {
      restoreBandKey.current = null;
      setSelectedKey(key);
    }
  };

  const onBandKeyDown = (event: KeyboardEvent<SVGGElement>, key: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleBand(key);
    } else if (event.key === 'Escape' && selectedKey !== null) {
      event.preventDefault();
      clearSelection();
    }
  };

  if (flow.total === 0) {
    return (
      <section aria-labelledby={headingId} className={cn('rounded-panel border border-hairline bg-subtle/40 p-4', className)}>
        <h3 id={headingId} className="text-table font-semibold text-ink">{flowChartWords.title}</h3>
        <p className="mt-2 text-table text-ink-muted">{flowChartWords.empty}</p>
      </section>
    );
  }

  return (
    <section
      ref={rootRef}
      aria-labelledby={headingId}
      className={cn('rounded-panel border border-hairline bg-subtle/40 p-4', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 id={headingId} className="text-table font-semibold text-ink">{flowChartWords.title}</h3>
          <p className="mt-0.5 text-meta text-ink-muted">{flowChartWords.selectHint}</p>
        </div>
        {flow.dots.length > 0 && (
          <Button variant="outline" size="xs" onClick={replay} aria-label={flowChartWords.replayLabel}>
            <RotateCcw aria-hidden="true" className="size-3.5" />
            {flowChartWords.replay}
          </Button>
        )}
      </div>

      <div className="mt-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${flow.width} ${flow.height}`}
          role="img"
          aria-label={flowChartWords.svgLabel(flow.total, flow.fromVersion, flow.toVersion)}
          className="block h-auto w-full min-w-[480px] select-none"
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
                dimmed={focusKey !== null && focusKey !== band.key}
                onRef={(el) => {
                  if (el) bandRefs.current.set(band.key, el);
                  else bandRefs.current.delete(band.key);
                }}
                onSelect={() => toggleBand(band.key)}
                onKeyDown={(event) => onBandKeyDown(event, band.key)}
                onHoverChange={(on) => setHoveredKey((cur) => (on ? band.key : cur === band.key ? null : cur))}
              />
            ))}
          </g>

          {/* Left and right outcome boxes. */}
          <g>
            {flow.beforeBoxes.map((box) => (
              <OutcomeBox
                key={`before-${box.outcome}`}
                box={box}
                highlighted={activeBand?.before === box.outcome || hoveredKey?.startsWith(`${box.outcome}->`) === true}
              />
            ))}
            {flow.afterBoxes.map((box) => (
              <OutcomeBox
                key={`after-${box.outcome}`}
                box={box}
                highlighted={activeBand?.after === box.outcome || hoveredKey?.endsWith(`->${box.outcome}`) === true}
              />
            ))}
          </g>

          {/* Moving citizen dots: static settled position in after box, animated only via transform & opacity. */}
          <g data-slot="flow-dots" aria-hidden="true" pointerEvents="none" style={{ willChange: 'transform' }}>
            {flow.dots.map((dot) => {
              const palette = statusColors[outcomeTones[dot.after]];
              const dotOpacity = focusKey !== null && focusKey !== dot.bandKey ? 0.2 : 0.88;
              return (
                <circle
                  key={dot.id}
                  data-dot-id={dot.id}
                  cx={dot.endX}
                  cy={dot.endY}
                  r={2.2}
                  fill={palette.ink}
                  fillOpacity={dotOpacity}
                />
              );
            })}
          </g>
        </svg>
      </div>

      {/* Screen-reader-only summary of every band, e.g. "33 test citizens: Blocked to Unclear". */}
      <ul className="sr-only">
        {flow.bands.map((band) => (
          <li key={band.key}>
            {flowChartWords.bandLabel(band.count, outcomeWords[band.before], outcomeWords[band.after])}
          </li>
        ))}
      </ul>

      {activeBand && (
        <BandCitizenDrawer
          band={activeBand}
          citizenNames={citizenNames}
          canPlay={canPlay}
          onPlayCitizen={onPlayCitizen}
          onClear={clearSelection}
          drawerRef={drawerRef}
        />
      )}

      <p className="mt-3 text-meta text-ink-muted">
        {flowChartWords.caption}
        {flow.sampled ? ` ${flowChartWords.sampledNote(flow.dots.length, flow.total)}` : ''}
      </p>
      {assumed && <p className="mt-1.5 text-meta text-ink-muted">{flowChartWords.assumedNote}</p>}
    </section>
  );
}
