import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { testRunUiWords } from './testRunCopy';

gsap.registerPlugin(useGSAP);

// Calm, smooth running progress strip with a round-based progress fill and gentle shimmer sweep.

interface LiveRunBarProps {
  round: number;
  totalRounds: number;
}

/** Shows the active round's animated progress bar and simulation engine note while a test runs. */
export function LiveRunBar({ round, totalRounds }: LiveRunBarProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const clamped = Math.max(1, Math.min(round, totalRounds));
  const targetScale = Math.min(0.92, clamped / totalRounds);

  useGSAP(
    () => {
      const fill = fillRef.current;
      const sheen = sheenRef.current;
      if (!fill || !sheen) return;

      gsap.to(fill, { scaleX: targetScale, duration: 0.45, ease: 'power2.out' });
      gsap.fromTo(
        sheen,
        { xPercent: -100, opacity: 0.55 },
        { xPercent: 260, opacity: 0.55, duration: 1.8, ease: 'sine.inOut', repeat: -1 },
      );
    },
    { scope: containerRef, dependencies: [targetScale] },
  );

  return (
    <div ref={containerRef} className="mb-4 rounded-control border border-signboard/20 bg-selected-soft px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-meta">
        <p className="font-semibold text-ink">{testRunUiWords.liveStageNote}</p>
        <span className="font-num tabular-nums text-signboard">{testRunUiWords.liveRoundLabel(clamped, totalRounds)}</span>
      </div>
      <div
        role="progressbar"
        aria-label={testRunUiWords.liveRoundLabel(clamped, totalRounds)}
        aria-valuemin={0}
        aria-valuemax={totalRounds}
        aria-valuenow={clamped}
        className="relative mt-2.5 h-1.5 w-full overflow-hidden rounded-tag bg-signboard/15"
      >
        <div
          ref={fillRef}
          style={{ transform: `scaleX(${targetScale})` }}
          className="relative h-full w-full origin-left overflow-hidden rounded-tag bg-signboard"
        >
          <div
            ref={sheenRef}
            aria-hidden="true"
            className="h-full w-1/3 bg-gradient-to-r from-transparent via-panel/70 to-transparent"
          />
        </div>
      </div>
    </div>
  );
}
