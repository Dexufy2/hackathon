import { useId, useState } from 'react';
import { ApprovalLine } from '@components/ApprovalLine/ApprovalLine';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { refineWords, retestWords } from '@constants/copy';
import { ClauseDiff } from './ClauseDiff';
import { IntentSummary } from './IntentPicker';
import type { RetestChange } from './retestFacts';

// Retest's full-width read-only change card: each changed clause shows inline (removed words struck through, added
// words underlined); "Show both versions" opens a side-by-side (or stacked on narrow screens) before/after comparison.
// Confirmation and intents sit cleanly alongside, and Start next version lives in the header for one-click access.

interface RetestChangePanelProps {
  change: RetestChange;
  onStartNextVersion?: () => void;
}

/** Shows the change read-only: inline clause diff, side-by-side versions on request, confirmation and intents. */
export function RetestChangePanel({ change, onStartNextVersion }: RetestChangePanelProps) {
  const [bothShown, setBothShown] = useState(false);
  const bothId = useId();
  const clauseIds = change.clauses.map((clause) => clause.clauseId);
  const confirmed = retestWords.confirmed(change.toVersion);

  return (
    <Pane
      header={
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h2 className="text-title text-ink">{retestWords.changeTitle(clauseIds)}</h2>
            {change.issueIds.length > 0 && <p className="mt-0.5 text-meta text-ink-muted">{retestWords.forIssues(change.issueIds)}</p>}
          </div>
          {onStartNextVersion && (
            <Button variant="outline" size="sm" onClick={onStartNextVersion}>
              {retestWords.startNext(change.toVersion + 1)}
            </Button>
          )}
        </div>
      }
    >
      <div className="grid gap-4">
        {change.clauses.map((clause) => (
          <ClauseDiff
            key={clause.clauseId}
            clauseId={clause.clauseId}
            before={clause.before}
            after={clause.after}
            fromVersion={change.fromVersion}
            toVersion={change.toVersion}
            page={clause.page}
          />
        ))}
      </div>
      <Button
        variant="ghost"
        size="sm"
        aria-expanded={bothShown}
        aria-controls={bothId}
        className="mt-3 -ml-3 underline underline-offset-3"
        onClick={() => setBothShown((shown) => !shown)}
      >
        {bothShown ? retestWords.hideBoth : retestWords.showBoth}
      </Button>
      {bothShown && (
        <div id={bothId} className="mt-2 grid gap-4">
          {change.clauses.map((clause) => (
            <div key={clause.clauseId} className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="min-w-0">
                <p className="mb-1 text-meta font-semibold text-ink-muted">{refineWords.version(change.fromVersion)}</p>
                <ClauseQuote compact clauseId={clause.clauseId} text={clause.before} page={clause.page} version={change.fromVersion} />
              </div>
              <div className="min-w-0">
                <p className="mb-1 text-meta font-semibold text-ink-muted">{refineWords.version(change.toVersion)}</p>
                <ClauseQuote compact clauseId={clause.clauseId} text={clause.after} version={change.toVersion} />
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 grid gap-4 border-t border-hairline pt-4 md:grid-cols-2 md:items-start">
        <IntentSummary chosen={change.intents} note={change.note} />
        <ApprovalLine what={change.aiSuggested ? `${retestWords.fromAi} ${confirmed}` : confirmed} at={change.confirmedAt} />
      </div>
    </Pane>
  );
}
