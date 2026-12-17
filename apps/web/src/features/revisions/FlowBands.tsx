import type { Outcome } from '@civic/core';
import { colors, outcomeTones, statusColors } from '@constants/theme';
import { figureClass } from '@utils/figure';
import { FLOW_BADGE_HEIGHT, pillWidth } from './outcomeFlowBadges';
import { isKeptBand, type FlowBand } from './outcomeFlowGeometry';
import type { BandSelection } from './useBandSelection';

// The bands of the "who moved" chart on Results and their count badges. A band that moved takes its destination box's
// ink, so a move into Unclear never reads as Can claim. A band whose test citizens kept their outcome is plain light
// grey with no badge, so the eye goes to the moves; it is painted first, so its solid grey never covers a move where
// bands cross. The badges sit in a layer above every band, so no band tints them.

/** How the reader is pointing at one band: chosen, hovered, keyboard-focused, or dimmed because another band is. */
interface BandState {
  selected: boolean;
  hovered: boolean;
  focused: boolean;
  dimmed: boolean;
}

/** Fill opacity of a moved band. Green rests a little lighter so it weighs the same as the other inks. */
const MOVED_FILL = { rest: 0.5, restCan: 0.42, hoverLift: 0.12, selectedLift: 0.2, dimmed: 0.12 } as const;
/** Fill opacity of a kept band: solid grey, faded when another band holds the reader's attention. */
const KEPT_FILL = { rest: 1, dimmed: 0.45 } as const;

interface BandHandlers {
  onSelect: () => void;
  onHoverChange: (hovered: boolean) => void;
}

/** Works out how the reader is pointing at one band from the chart's selection. */
function bandState(key: string, selection: BandSelection): BandState {
  return {
    selected: selection.activeBand?.key === key,
    hovered: selection.hoveredKey === key,
    focused: selection.focusedKey === key,
    dimmed: selection.focusKey !== null && selection.focusKey !== key,
  };
}

/** Returns the ink of the box a band ends in. */
function destinationInk(after: Outcome): string {
  return statusColors[outcomeTones[after]].ink;
}

/** Fill opacity of a band for its state: a kept band stays solid unless dimmed; a moved band strengthens when pointed at. */
function bandOpacity(band: FlowBand, state: BandState): number {
  if (isKeptBand(band)) return state.dimmed ? KEPT_FILL.dimmed : KEPT_FILL.rest;
  const rest = band.after === 'route_open' ? MOVED_FILL.restCan : MOVED_FILL.rest;
  if (state.selected) return rest + MOVED_FILL.selectedLift;
  if (state.hovered || state.focused) return rest + MOVED_FILL.hoverLift;
  if (state.dimmed) return MOVED_FILL.dimmed;
  return rest;
}

/** Outline of a band: signboard when chosen or focused, its ink on hover; at rest white for a move, none for a kept band. */
function bandStroke(band: FlowBand, state: BandState): string {
  if (state.selected || state.focused) return colors.signboard;
  const kept = isKeptBand(band);
  if (state.hovered) return kept ? colors.control : destinationInk(band.after);
  return kept ? 'none' : colors.panel;
}

/** Draws one band's ribbon, with a wide invisible hit line so thin bands stay easy to point at. */
function FlowBandShape({ band, state, onSelect, onHoverChange }: { band: FlowBand; state: BandState } & BandHandlers) {
  const color = isKeptBand(band) ? colors.flowKept : destinationInk(band.after);
  const active = state.selected || state.focused;
  return (
    <g
      data-band={band.key}
      data-band-color={color}
      onClick={onSelect}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      className="cursor-pointer"
    >
      <path
        d={band.path}
        fill={color}
        fillOpacity={bandOpacity(band, state)}
        stroke={bandStroke(band, state)}
        strokeWidth={active ? 2 : 1}
        className="transition-[fill-opacity] duration-150"
      />
      {state.focused && <path d={band.path} fill="none" stroke={colors.signboard} strokeWidth={2.5} pointerEvents="none" />}
      <path d={band.centerPath} fill="none" stroke="transparent" strokeWidth={Math.max(band.thickness, 24)} />
    </g>
  );
}

/** Draws a moved band's count badge: white in a soft frame of the band's ink, signboard blue while the band is chosen. */
function FlowBandBadge({ band, state, onSelect, onHoverChange }: { band: FlowBand; state: BandState } & BandHandlers) {
  if (!band.label) return null;
  const active = state.selected || state.focused;
  const width = pillWidth(band.count);
  return (
    <g
      data-band-badge={band.key}
      onClick={onSelect}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      className="cursor-pointer"
    >
      <rect
        x={band.label.x - width / 2}
        y={band.label.y - FLOW_BADGE_HEIGHT / 2}
        width={width}
        height={FLOW_BADGE_HEIGHT}
        rx={FLOW_BADGE_HEIGHT / 2}
        fill={state.selected ? colors.signboard : colors.panel}
        stroke={active ? colors.signboard : destinationInk(band.after)}
        strokeOpacity={active ? 1 : 0.5}
        strokeWidth={state.focused ? 2 : 1}
      />
      <text
        x={band.label.x}
        y={band.label.y + 5.5}
        textAnchor="middle"
        fontSize={16}
        fill={state.selected ? colors.panel : colors.ink}
        className={figureClass}
      >
        {band.count.toLocaleString('en-GB')}
      </text>
    </g>
  );
}

/** Orders bands for painting: kept bands first, then the moves on top. */
function keptFirst(bands: readonly FlowBand[]): FlowBand[] {
  return [...bands.filter(isKeptBand), ...bands.filter((band) => !isKeptBand(band))];
}

/** Paints every band of the chart, kept bands underneath, then the moved bands' count badges above them all. */
export function FlowBands({ bands, selection }: { bands: readonly FlowBand[]; selection: BandSelection }) {
  const handlers = (key: string): BandHandlers => ({
    onSelect: () => selection.toggleBand(key),
    onHoverChange: (on) => selection.setHovered(key, on),
  });
  return (
    <>
      <g>
        {keptFirst(bands).map((band) => (
          <FlowBandShape key={band.key} band={band} state={bandState(band.key, selection)} {...handlers(band.key)} />
        ))}
      </g>
      <g>
        {bands.map((band) => (
          <FlowBandBadge key={band.key} band={band} state={bandState(band.key, selection)} {...handlers(band.key)} />
        ))}
      </g>
    </>
  );
}
