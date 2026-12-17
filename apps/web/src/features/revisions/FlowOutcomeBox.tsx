import type { Outcome } from '@civic/core';
import { outcomeIcons } from '@components/OutcomeTag/outcomeIcons';
import { outcomeWords } from '@constants/copy';
import { colors, outcomeTones, statusClassNames, statusColors } from '@constants/theme';
import { figureClass } from '@utils/figure';
import { round1, type FlowBox } from './outcomeFlowGeometry';

// One outcome box of the "who moved" chart on Results: a white box in a hairline frame with a 4 px edge in the
// outcome's ink down its left side, holding OutcomeTag's sign shape, the outcome's words and its count in ink.

const BOX_RADIUS = 6;
const EDGE_WIDTH = 4;

/** Derives two tidy lines for "Not covered by this policy" directly from outcomeWords.excluded so wording stays in sync. */
function labelLines(outcome: Outcome): readonly string[] {
  const full = outcomeWords[outcome];
  if (outcome !== 'excluded') return [full];
  const splitAt = full.indexOf('by this policy');
  if (splitAt > 0) return [full.slice(0, splitAt), full.slice(splitAt)];
  return [full];
}

/** Traces the 4 px coloured edge inside a box's left side, its two corners rounded to follow the box's own. */
function leftEdgePath({ x, y, height }: FlowBox): string {
  const r = BOX_RADIUS;
  // How far below the box's top the corner arc meets the edge's inner side.
  const rise = r - Math.sqrt(r * r - (r - EDGE_WIDTH) ** 2);
  const inner = x + EDGE_WIDTH;
  return [
    `M ${inner} ${round1(y + rise)}`,
    `A ${r} ${r} 0 0 0 ${x} ${round1(y + r)}`,
    `V ${round1(y + height - r)}`,
    `A ${r} ${r} 0 0 0 ${inner} ${round1(y + height - rise)}`,
    'Z',
  ].join(' ');
}

/** Writes the outcome's words beside its icon, on one line or, for Not covered by this policy, on two. */
function BoxLabel({ outcome, x, cy }: { outcome: Outcome; x: number; cy: number }) {
  const lines = labelLines(outcome);
  if (lines.length === 1) {
    return <text x={x} y={cy + 4.5} fontSize={13} fontWeight={600} fill={colors.ink}>{lines[0]}</text>;
  }
  return (
    <text x={x} y={cy - 2} fontSize={12.5} fontWeight={600} fill={colors.ink}>
      <tspan x={x} dy="0">{lines[0]}</tspan>
      <tspan x={x} dy="14">{lines[1]}</tspan>
    </text>
  );
}

/** Renders one outcome box inside the SVG; a highlighted box (an end of the chosen band) wears a 2 px frame in its ink. */
export function FlowOutcomeBox({ box, highlighted }: { box: FlowBox; highlighted: boolean }) {
  const tone = outcomeTones[box.outcome];
  const ink = statusColors[tone].ink;
  const Icon = outcomeIcons[box.outcome];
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
        rx={BOX_RADIUS}
        fill={colors.panel}
        stroke={highlighted ? ink : colors.hairline}
        strokeWidth={highlighted ? 2 : 1}
      />
      <path d={leftEdgePath(box)} fill={ink} />
      <line x1={dividerX} y1={box.y + 6} x2={dividerX} y2={box.y + box.height - 6} stroke={colors.hairline} strokeWidth={1} />
      <Icon x={textLeft} y={cy - 8} width={16} height={16} className={statusClassNames[tone].ink} aria-hidden="true" />
      <BoxLabel outcome={box.outcome} x={textLeft + 22} cy={cy} />
      <text x={textRight} y={cy + 6} textAnchor="end" fontSize={18} fill={colors.ink} className={figureClass}>
        {box.count.toLocaleString('en-GB')}
      </text>
    </g>
  );
}
