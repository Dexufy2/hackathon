import { FactTag } from '@components/FactTag/FactTag';
import { testRunWords } from '@constants/copy';
import { rateText, ringgitText, type RunFigures } from './runView';

// The Progress panel's pinned counters: situations tested, those with no data, citizens tested, issues by type, and
// what the run spent in ringgit. The counts are the app's own results of this test, so they carry no source tag; the
// ringgit figure rests on a fixed exchange rate, so the rate carries "Assumed for this test".

/** Shows the panel's title and, once there is something to count, the run's counters. */
export function RunCounters({ figures }: { figures: RunFigures | null }) {
  return (
    <div>
      <h2 className="text-title text-ink">{testRunWords.progress}</h2>
      {figures && <CounterList figures={figures} />}
    </div>
  );
}

/** Lists the counters, one plain line each, with the money in the number face. */
function CounterList({ figures }: { figures: RunFigures }) {
  const { coverage, citizensTested, issues, costUsd } = figures;
  return (
    <ul className="mt-2 grid gap-1 text-body text-ink">
      {coverage && <li>{testRunWords.situationsTested(coverage.covered, coverage.total)}</li>}
      {coverage && <li>{testRunWords.noData(coverage.noData)}</li>}
      <li>{testRunWords.citizensTested(citizensTested)}</li>
      <li>{testRunWords.issues(issues.confirmed, issues.judgement)}</li>
      <li>
        <span className="font-num tabular-nums">{testRunWords.ringgit(ringgitText(costUsd))}</span> {testRunWords.spent}
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-meta text-ink-muted">
          <span>{testRunWords.rate(rateText())}</span>
          <FactTag source="assumed" />
        </span>
      </li>
    </ul>
  );
}
