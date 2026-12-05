import { useId, useState } from 'react';
import { ApprovalLine } from '@components/ApprovalLine/ApprovalLine';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { refineWords, retestWords } from '@constants/copy';
import { ClauseDiff } from './ClauseDiff';
import { IntentSummary } from './IntentPicker';
import type { RetestChange } from './retestFacts';

// Retest's left panel: the change made in Refine, now read-only. Each changed clause shows inline, removed words struck
// through and added words underlined; "Show both versions" opens the two wordings as separate quotes. Below sit the
// confirmation of the new version and what the change was meant to do. The action bar starts the next version.

interface RetestChangePanelProps {
  change: RetestChange;
  onStartNextVersion?: () => void;
}

/** Shows the change read-only: the inline clause diff, both versions on request, the confirmation and the intents. */
export function RetestChangePanel({ change, onStartNextVersion }: RetestChangePanelProps) {
  const [bothShown, setBothShown] = useState(false);
  const bothId = useId();
  const clauseIds = change.clauses.map((clause) => clause.clauseId);
  const confirmed = retestWords.confirmed(change.toVersion);

  return (
    <Pane
      header={
        <>
          <h2 className="text-title text-ink">{retestWords.changeTitle(clauseIds)}</h2>
          {change.issueIds.length > 0 && <p className="text-meta text-ink-muted">{retestWords.forIssues(change.issueIds)}</p>}
        </>
      }
      actions={
        onStartNextVersion && (
          <Button variant="outline" onClick={onStartNextVersion}>
            {retestWords.startNext(change.toVersion + 1)}
          </Button>
        )
      }
    >
      <div className="grid gap-3">
        {change.clauses.map((clause) => (
          <ClauseDiff
            key={clause.clauseId}
            clauseId={clause.clauseId}
            before={clause.before}
            after={clause.after}
            fromVersion={change.fromVersion}
            toVersion={change.toVersion}
          />
        ))}
      </div>
      <Button variant="ghost" size="sm" aria-expanded={bothShown} aria-controls={bothId} className="mt-2 -ml-3 underline underline-offset-3" onClick={() => setBothShown((shown) => !shown)}>
        {bothShown ? retestWords.hideBoth : retestWords.showBoth}
      </Button>
      {bothShown && (
        <div id={bothId} className="mt-1 grid gap-2">
          {change.clauses.map((clause) => (
            <div key={clause.clauseId} className="grid gap-1">
              <p className="text-meta font-semibold text-ink-muted">{refineWords.version(change.fromVersion)}</p>
              <ClauseQuote compact clauseId={clause.clauseId} text={clause.before} page={clause.page} version={change.fromVersion} />
              <p className="mt-2 text-meta font-semibold text-ink-muted">{refineWords.version(change.toVersion)}</p>
              <ClauseQuote compact clauseId={clause.clauseId} text={clause.after} version={change.toVersion} />
            </div>
          ))}
        </div>
      )}
      <ApprovalLine what={change.aiSuggested ? `${retestWords.fromAi} ${confirmed}` : confirmed} at={change.confirmedAt} className="mt-3" />
      <IntentSummary chosen={change.intents} note={change.note} className="mt-4" />
    </Pane>
  );
}
