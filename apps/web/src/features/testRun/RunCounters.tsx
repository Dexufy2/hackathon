import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { testRunWords } from '@constants/copy';
import type { RunFigures } from './runView';

gsap.registerPlugin(useGSAP);

// The run's summary counters displayed as a clean, scannable horizontal metric strip: situations tested (with no-data
// note), simulated citizens, issues by type, and what the run spent in US dollars, the top bar's currency.
// Gently settles updated counter values while a live run streams new rounds.

interface RunCountersProps {
  figures: RunFigures;
  /** Enables calm counter update motion while a run is live. */
  liveRunning?: boolean;
}

/** Lists the run's key counters in a responsive multi-column summary strip. */
export function RunCounters({ figures, liveRunning = false }: RunCountersProps) {
  const { coverage, citizensTested, issues, costUsd } = figures;
  const listRef = useRef<HTMLUListElement>(null);
  const pulseKey = `${coverage?.covered ?? 0}:${citizensTested}:${issues.confirmed}:${issues.judgement}`;
  const prevPulseKey = useRef(pulseKey);

  useGSAP(
    () => {
      if (!liveRunning || prevPulseKey.current === pulseKey) {
        prevPulseKey.current = pulseKey;
        return;
      }
      prevPulseKey.current = pulseKey;
      const root = listRef.current;
      if (!root) return;

      const items = root.querySelectorAll('[data-counter-value]');
      gsap.fromTo(
        items,
        { opacity: 0.65, y: 3 },
        { opacity: 1, y: 0, duration: 0.22, stagger: 0.03, ease: 'power2.out', clearProps: 'transform,opacity' },
      );
    },
    { scope: listRef, dependencies: [pulseKey, liveRunning] },
  );

  return (
    <ul ref={listRef} className="grid grid-cols-1 gap-3 sm:grid-cols-2 split:grid-cols-4">
      {coverage && (
        <li className="rounded-control border border-hairline bg-subtle px-4 py-3">
          <p data-counter-value className="text-body font-semibold tabular-nums text-ink">
            {testRunWords.situationsTested(coverage.covered, coverage.total)}
          </p>
          <p className="mt-1 text-meta tabular-nums text-ink-muted">{testRunWords.noData(coverage.noData)}</p>
        </li>
      )}
      <li className="rounded-control border border-hairline bg-subtle px-4 py-3">
        <p data-counter-value className="text-body font-semibold tabular-nums text-ink">
          {testRunWords.citizensLens(citizensTested)}
        </p>
      </li>
      <li className="rounded-control border border-hairline bg-subtle px-4 py-3">
        <p data-counter-value className="text-body font-semibold tabular-nums text-ink">
          {testRunWords.issues(issues.confirmed, issues.judgement)}
        </p>
      </li>
      <li className="rounded-control border border-hairline bg-subtle px-4 py-3">
        <p data-counter-value className="text-body font-semibold text-ink">
          {testRunWords.runCostLabel} <span className="font-num tabular-nums">{testRunWords.runCost(costUsd)}</span>
        </p>
        <p className="mt-1 text-meta text-ink-muted">{testRunWords.runCostNote}</p>
      </li>
    </ul>
  );
}
