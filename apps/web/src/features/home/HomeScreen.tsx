import { homeWords } from '@constants/copy';
import { NewCheckButton } from './NewCheckButton';
import { TestList } from './TestList';
import type { TestListStatus, TestRow } from './useTestList';

// The Dashboard, inside the global workspace shell whose top bar names it: one orienting line beside the primary
// New Policy Check action, a quiet line of workspace figures read from the saved policy checks, then the full-width,
// searchable table of every saved policy check. Pure presentation; HomeRoute loads the list.

export interface HomeScreenProps {
  tests: TestRow[];
  listStatus: TestListStatus;
  onRetryList: () => void;
}

/** Lays out the Dashboard: the lead and New Policy Check, the workspace figures, and the saved policy checks. */
export function HomeScreen({ tests, listStatus, onRetryList }: HomeScreenProps) {
  return (
    <div className="flex flex-col gap-6 design:gap-8">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <p className="max-w-[64ch] text-body text-ink-muted">{homeWords.lead}</p>
        <NewCheckButton />
      </div>
      {listStatus === 'ready' && tests.length > 0 && <WorkspaceSummary tests={tests} />}
      <TestList status={listStatus} tests={tests} onRetry={onRetryList} />
    </div>
  );
}

/** Adds up the saved policy checks: how many, their open issues, and how many have a written report. */
function WorkspaceSummary({ tests }: { tests: TestRow[] }) {
  const counting = tests.some((test) => test.detail === 'loading');
  const opened = tests.flatMap((test) => (test.facts ? [test.facts] : []));
  const figures = [
    { label: homeWords.summary.total, value: tests.length, pending: false },
    { label: homeWords.summary.openIssues, value: opened.reduce((sum, facts) => sum + facts.openIssues, 0), pending: counting },
    { label: homeWords.summary.reports, value: opened.filter((facts) => facts.hasReport).length, pending: counting },
  ];
  return (
    <section aria-label={homeWords.summaryLabel} className="rounded-panel border border-hairline bg-panel">
      <dl className="grid grid-cols-3 divide-x divide-hairline">
        {figures.map((figure) => (
          <div key={figure.label} className="min-w-0 px-4 py-3.5 sm:px-5 design:px-6">
            <dt className="text-meta text-pretty text-ink-muted">{figure.label}</dt>
            <dd className="mt-1 font-num text-section text-ink tabular-nums">
              {figure.pending ? (
                <>
                  <span aria-hidden="true" className="text-control">{'\u2013'}</span>
                  <span className="sr-only">{homeWords.summaryPending}</span>
                </>
              ) : (
                figure.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
