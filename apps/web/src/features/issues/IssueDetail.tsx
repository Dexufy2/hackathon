import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Clause, Issue } from '@civic/core';
import { AiSuggestion } from '@components/AiSuggestion/AiSuggestion';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { FactTag } from '@components/FactTag/FactTag';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { RecordChange } from '@components/RecordChange/RecordChange';
import { SeverityBadge } from '@components/SeverityBadge/SeverityBadge';
import { Button } from '@components/ui/button';
import { issuesWords, words } from '@constants/copy';
import { CopyLinkButton } from './CopyLinkButton';
import { IssueStatusTag, IssueTypeTag } from './IssueTags';

// The open issue's panel. The pinned header names it (severity, ID, status, type, title, how many test citizens still
// in the test it affects, the same count as Who this affects) beside a ghost Copy link. The body reads in the layout's order: the impact line (public mode only, the API's words), what the
// test can't show, the clause quote, the AI's note on a judgement issue, then Ask about this issue. The action bar holds
// the one primary action, Suggest a fix, a link to Refine with this issue preloaded. Marking an issue fixed happens on
// Retest, so here the status is only shown.

const BODY = 'px-4 pt-3 pb-4 design:px-5 design:pt-3.5 design:pb-4.5';

export interface IssueDetailProps {
  issue: Issue;
  /** How many of its test citizens are still in the test: the ones Who this affects shows. */
  reach: number;
  /** The issue's clause in the latest confirmed version; null once the clause is gone. */
  clause: Clause | null;
  /** The latest confirmed version's number, for the clause tab. */
  version?: number;
  /** The impact line from the issue list, in public mode only. */
  impact?: string;
  /** What this test can't show. */
  evidenceLimit: string;
  /** The issue's full address, for Copy link. */
  link: string;
  /** Where Suggest a fix goes: Refine with this issue preloaded. */
  refineHref: string;
  /** The Ask about this issue section. */
  ask: ReactNode;
}

/** Shows one issue's evidence, with Copy link in the header and Suggest a fix in the action bar. */
export function IssueDetail(props: IssueDetailProps) {
  const { issue, reach, clause, version, impact, evidenceLimit, link, refineHref, ask } = props;
  const headingId = useId();
  return (
    <Pane
      aria-labelledby={headingId}
      bodyClassName={BODY}
      header={<IssueHeader issue={issue} reach={reach} headingId={headingId} link={link} />}
      actions={
        <Button asChild>
          <Link to={refineHref} className="no-underline">
            {issuesWords.suggestFix}
          </Link>
        </Button>
      }
    >
      {impact && (
        <p className="mb-2 text-table text-ink">
          {impact} <FactTag source="data" className="align-[-1px]" />
        </p>
      )}
      <p className="text-table text-ink-muted">{evidenceLimit}</p>
      {clause ? (
        <ClauseQuote clauseId={clause.id} text={clause.text} page={clause.page} version={version} className="mt-3" />
      ) : (
        <p className="mt-3 text-table text-ink-muted">{issuesWords.clauseGone}</p>
      )}
      {issue.type === 'judgement' && issue.aiNote && (
        <AiSuggestion className="mt-4">
          <p className="text-body text-ink">{issue.aiNote}</p>
          <p className="mt-2 text-meta text-ink-muted">{issuesWords.judgementNote}</p>
        </AiSuggestion>
      )}
      <div className="mt-4">{ask}</div>
    </Pane>
  );
}

interface IssueHeaderProps {
  issue: Issue;
  reach: number;
  headingId: string;
  link: string;
}

/** The pinned header: the issue's tags, title and reach, with Copy link on the right and its status line below. */
function IssueHeader({ issue, reach, headingId, link }: IssueHeaderProps) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={issue.severity} />
          <span className="font-num text-meta text-ink-muted tabular-nums">{issue.id}</span>
          <RecordChange value={issue.status}>
            <IssueStatusTag status={issue.status} />
          </RecordChange>
          <IssueTypeTag type={issue.type} />
        </div>
        <h2 id={headingId} className="mt-2 text-section text-ink">
          {issue.title}
        </h2>
        <p className="mt-0.5 text-table text-ink-muted">{issuesWords.affects(reach)}</p>
      </div>
      <CopyLinkButton key={issue.id} link={link} />
    </div>
  );
}

/** The issue's panel while it loads: its name from the address, and still rows. */
export function IssueDetailLoading({ issueId }: { issueId: string }) {
  return (
    <Pane header={<h2 className="text-title text-ink">{`${words.issue} ${issueId}`}</h2>}>
      <LoadingRows rows={4} />
    </Pane>
  );
}

/** The issue's panels when it couldn't be opened, spanning both columns, with the server's reason. */
export function IssueDetailFailed({ issueId, message }: { issueId: string; message: string }) {
  return (
    <Pane className="col-span-2" header={<h2 className="text-title text-ink">{`${words.issue} ${issueId}`}</h2>}>
      <EmptyState title={message} />
    </Pane>
  );
}
