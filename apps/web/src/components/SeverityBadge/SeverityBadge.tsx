import type { Severity } from '@civic/core';
import { severityWords } from '@constants/copy';
import { severityMeter, statusClassNames } from '@constants/theme';

// An issue's severity: a three-bar meter plus its word. The number of filled bars reads without colour.

// The three bars, shortest first, in a 24-unit box. An empty bar is drawn as an outline, inset by half its stroke.
const BARS = [
  { x: 3, y: 13, width: 5, height: 8 },
  { x: 9.5, y: 8.5, width: 5, height: 12.5 },
  { x: 16, y: 3, width: 5, height: 18 },
];

interface SeverityBadgeProps {
  severity: Severity;
  className?: string;
}

/** Shows a severity as its bar meter plus its word, such as three filled bars and "Critical". */
export function SeverityBadge({ severity, className }: SeverityBadgeProps) {
  const meter = severityMeter[severity];
  const tone = statusClassNames[meter.tone];
  return (
    <span className={['inline-flex items-center gap-1.5 text-meta font-semibold whitespace-nowrap', tone.ink, className].filter(Boolean).join(' ')}>
      <SeverityMeter filled={meter.bars} />
      {severityWords[severity]}
    </span>
  );
}

/** Draws the three bars with the first `filled` of them solid and the rest as outlines. */
function SeverityMeter({ filled }: { filled: number }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0">
      {BARS.map((bar, index) =>
        index < filled ? (
          <rect key={bar.x} data-filled="true" {...bar} rx={1} fill="currentColor" />
        ) : (
          <rect
            key={bar.x}
            data-filled="false"
            x={bar.x + 0.75}
            y={bar.y + 0.75}
            width={bar.width - 1.5}
            height={bar.height - 1.5}
            rx={0.75}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          />
        ),
      )}
    </svg>
  );
}
