import { useId } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ActionBar, ActionBarActions, ActionBarLead } from '@components/ActionBar/ActionBar';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { retestWords } from '@constants/copy';
import { ClauseDiff, DiffLegend } from './ClauseDiff';
import type { RetestChange } from './retestFacts';
import { refineStepWords, resultsWords } from './revisionsCopy';

// Refine once its latest version is retested and nothing new is drafted. It says so plainly, instead of "No amendments
// proposed yet" beside a line saying the version was retested, and shows what that version changed, each clause once
// with its change marked. The action bar offers the ways on: Back to Issues, See results, Change a clause yourself
// (Refine's own editor on the first open issue) and, last, Go to Report.

interface RetestedRefineProps {
  version: number;
  change?: RetestChange;
  issuesHref: string;
  resultsHref: string;
  reportHref: string;
  /** Refine's own editor on the first issue still open; left out when none is open. */
  editHref?: string;
}

/** Shows that the latest version is retested, what it changed, and where to go next. */
export function RetestedRefine({ version, change, issuesHref, resultsHref, reportHref, editHref }: RetestedRefineProps) {
  const headingId = useId();
  const clauseIds = change?.clauses.map((clause) => clause.clauseId) ?? [];
  return (
    <div className="flex min-w-0 flex-col gap-gutter">
      <Pane
        aria-labelledby={headingId}
        header={
          <>
            <h2 id={headingId} className="text-title text-ink">{refineStepWords.retestedTitle(version)}</h2>
            <p className="mt-0.5 text-body text-ink-muted">
              {clauseIds.length > 0 ? refineStepWords.retestedBody(clauseIds, version) : refineStepWords.retestedNoClauses(version)}
            </p>
          </>
        }
      >
        {change && change.clauses.length > 0 && (
          <section aria-label={refineStepWords.changedTitle(version)} className="grid gap-4">
            <h3 className="text-table font-semibold text-ink">{refineStepWords.changedTitle(version)}</h3>
            <DiffLegend fromVersion={change.fromVersion} toVersion={change.toVersion} />
            {change.clauses.map((clause) => (
              <ClauseDiff
                key={clause.clauseId}
                clauseId={clause.clauseId}
                page={clause.page}
                before={clause.before}
                after={clause.after}
                fromVersion={change.fromVersion}
                toVersion={change.toVersion}
                fill
              />
            ))}
          </section>
        )}
      </Pane>
      <ActionBar>
        <ActionBarLead>
          <Button asChild variant="outline">
            <Link to={issuesHref} className="no-underline">
              <ArrowLeft aria-hidden="true" className="size-4" />
              {resultsWords.backToIssues}
            </Link>
          </Button>
        </ActionBarLead>
        <ActionBarActions>
          {editHref && (
            <Button asChild variant="outline">
              <Link to={editHref} className="no-underline">{refineStepWords.changeYourself}</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to={resultsHref} className="no-underline">{refineStepWords.seeResults}</Link>
          </Button>
          <Button asChild>
            <Link to={reportHref} className="no-underline">
              {retestWords.goToReport}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Button>
        </ActionBarActions>
      </ActionBar>
    </div>
  );
}
