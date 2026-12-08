import { useId } from 'react';
import { Link } from 'react-router';
import { readableIssueTitle, type Issue, type IssueOutcome, type IssueVerdict, type OutcomeSummary } from '@civic/core';
import { SeverityBadge } from '@components/SeverityBadge/SeverityBadge';
import { Pager } from '@components/Pager/Pager';
import { usePaged } from '@hooks/usePaged';
import { cn } from '@utils/cn';
import { figureClass } from '@utils/figure';
import { basisWords, resultsWords, verdictWords } from './revisionsCopy';

// The second executive answer on Step 6: how many issues the table lists and how many the version set out to fix
// (marked Targeted), the four counts (Issues fixed, Issues still open, New issues, Regressions), then every issue with
// its evidence-based status and the evidence behind it. No Mark fixed button: the status comes from the retest itself.
// The counts say "issues" so they never read as the test-citizen counts on the tab below.

const VERDICT_LOOK: Record<IssueVerdict, string> = {
  fixed: 'border-can/40 bg-can-tint text-can',
  open: 'border-control bg-panel text-ink',
  reopened: 'border-side-effect/40 bg-side-effect-tint text-side-effect',
  new: 'border-signboard/35 bg-selected-soft text-signboard',
  regression: 'border-blocked/40 bg-blocked-tint text-blocked',
  unverified: 'border-dashed border-control bg-subtle text-ink-muted',
};

/** Shows an issue's evidence-based status as a tag. */
export function VerdictTag({ verdict }: { verdict: IssueVerdict }) {
  return (
    <span className={cn('inline-flex h-6 items-center rounded-tag border px-2 text-meta font-semibold whitespace-nowrap', VERDICT_LOOK[verdict])}>
      {verdictWords[verdict]}
    </span>
  );
}

/** Issues per page of the status table, so a long run of issues never turns into a long scroll. */
const ISSUES_PER_PAGE = 8;

interface ResolutionSummaryProps {
  summary: OutcomeSummary;
  /** Issues still open on the register (issueTally), so this count and Issues' Open view agree. */
  open: number;
  outcomes: IssueOutcome[];
  issues: Issue[];
  version: number;
  /** The issues the version set out to fix; marked Targeted when they are not all the issues. */
  targeted: readonly string[];
  issueHref: (issueId: string) => string;
}

/** Shows the four resolution counts and each issue's status with its evidence. */
export function ResolutionSummary({ summary, open, outcomes, issues, version, targeted, issueHref }: ResolutionSummaryProps) {
  const headingId = useId();
  const cells = [
    { label: resultsWords.resolved, value: summary.resolved, ink: 'text-can' },
    { label: resultsWords.remaining, value: open, ink: 'text-ink' },
    { label: resultsWords.newIssues, value: summary.newIssues, ink: 'text-signboard' },
    { label: resultsWords.regressionsDetected, value: summary.regressions, ink: summary.regressions > 0 ? 'text-blocked' : 'text-ink' },
  ];
  const byId = new Map(issues.map((issue) => [issue.id, issue]));
  // Issues the version touched come first: everything but one already fixed in an earlier version.
  const sorted = [...outcomes].sort((a, b) => Number(a.basis === 'still_fixed') - Number(b.basis === 'still_fixed'));
  const paged = usePaged(sorted, ISSUES_PER_PAGE);
  const aimed = new Set(targeted);
  const markTargeted = aimed.size > 0 && aimed.size < outcomes.length;

  return (
    <section aria-labelledby={headingId} className="rounded-panel border border-hairline bg-panel">
      <div className="border-b border-hairline px-5 py-4 design:px-6">
        <h2 id={headingId} className="text-section text-ink">{resultsWords.resolutionTitle}</h2>
        <p className="mt-1 text-body text-ink-muted tabular-nums">{resultsWords.resolutionLead(outcomes.length, version, aimed.size)}</p>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {cells.map((cell) => (
            <div key={cell.label} className="min-w-0 rounded-control border border-hairline bg-subtle/60 px-3.5 py-2.5">
              <dt className="text-meta font-semibold text-ink-muted">{cell.label}</dt>
              <dd className={cn(figureClass, 'mt-0.5 text-count', cell.ink)}>{cell.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-hairline bg-subtle/50 text-meta text-ink-muted">
              <th scope="col" className="px-5 py-2.5 font-semibold design:px-6">{resultsWords.issueColumn}</th>
              <th scope="col" className="px-3 py-2.5 font-semibold">{resultsWords.statusColumn}</th>
              <th scope="col" className="px-5 py-2.5 font-semibold design:px-6">{resultsWords.evidenceColumn}</th>
            </tr>
          </thead>
          <tbody>
            {paged.items.map((outcome) => {
              const issue = byId.get(outcome.issueId);
              return (
                <tr key={outcome.issueId} className="border-b border-hairline last:border-b-0 align-top">
                  <td className="px-5 py-3 design:px-6">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <SeverityBadge severity={outcome.severity} />
                      {markTargeted && aimed.has(outcome.issueId) && (
                        <span className="inline-flex h-5 items-center rounded-tag border border-signboard/30 bg-selected-soft px-1.5 text-caption font-semibold text-signboard">
                          {resultsWords.targeted}
                        </span>
                      )}
                      <Link to={issueHref(outcome.issueId)} className="font-num text-meta font-semibold text-signboard tabular-nums underline underline-offset-3">
                        {outcome.issueId}
                      </Link>
                    </span>
                    {issue && <span className="mt-1 block text-table text-ink">{readableIssueTitle(issue.title)}</span>}
                  </td>
                  <td className="px-3 py-3"><VerdictTag verdict={outcome.verdict} /></td>
                  <td className="px-5 py-3 text-table text-ink design:px-6">
                    {outcome.basis !== 'barrier_persists' && outcome.basis !== 'barrier_gone' && basisWords[outcome.basis](version)}
                    {(outcome.witnessesBefore > 0 || outcome.witnessesAfter > 0) && (
                      <span className="mt-0.5 block text-meta text-ink-muted tabular-nums">
                        {resultsWords.witnessMove(outcome.witnessesBefore, outcome.witnessesAfter)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager {...paged} onPage={paged.setPage} label={resultsWords.issueColumn} className="border-t border-hairline px-5 py-3 design:px-6" />
    </section>
  );
}
