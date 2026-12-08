import { useId } from 'react';
import { MessageSquareText } from 'lucide-react';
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
import { issueTypeHelp, issuesWords, words } from '@constants/copy';
import { CopyLinkButton } from './CopyLinkButton';
import { issuesUiWords } from './issuesCopy';
import { ClauseChip, IssueStatusTag, IssueTypeTag } from './IssueTags';

// Hero issue summary and policy clause evidence panel. "Ask about this issue" (it opens the Ask card at the foot of the
// issue) and "Copy link" sit in the hero header; issues are fixed in one batch from the list, never one by one here, followed by the highlighted Impact Callout + evidence limit,
// the warm policy-paper ClauseQuote, and any AI judgement note.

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
  /** Opens the Ask about this issue card; left out, the header has no Ask button. */
  onAsk?: () => void;
}

/** Shows the open issue's hero header with primary actions, impact callout, offending policy clause, and AI note. */
export function IssueDetail(props: IssueDetailProps) {
  const { issue, reach, clause, version, impact, evidenceLimit, link, onAsk } = props;
  const headingId = useId();

  return (
    <Pane
      aria-labelledby={headingId}
      bodyClassName="space-y-5"
      header={
        <IssueHeroHeader
          issue={issue}
          reach={reach}
          headingId={headingId}
          link={link}
          onAsk={onAsk}
        />
      }
    >
      <ImpactCallout impact={impact} evidenceLimit={evidenceLimit} />
      {clause ? (
        <ClauseQuote clauseId={clause.id} text={clause.text} page={clause.page} version={version} />
      ) : (
        <p className="text-table text-ink-muted">{issuesWords.clauseGone}</p>
      )}
      {issue.type === 'judgement' && issue.aiNote && (
        <AiSuggestion>
          <p className="text-body text-ink">{issue.aiNote}</p>
          <p className="mt-2 text-meta text-ink-muted">{issuesWords.judgementNote}</p>
        </AiSuggestion>
      )}
    </Pane>
  );
}

interface IssueHeroHeaderProps {
  issue: Issue;
  reach: number;
  headingId: string;
  link: string;
  onAsk?: () => void;
}

/** Hero header: issue badges, clause pill, the plain line saying what the issue's type means, bold title, reach, and up-front Suggest a fix + Copy link actions. */
function IssueHeroHeader({ issue, reach, headingId, link, onAsk }: IssueHeroHeaderProps) {
  return (
    <div className="grid grid-cols-1 items-start gap-x-4 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={issue.severity} />
          <span className="font-num text-meta text-ink-muted tabular-nums">{issue.id}</span>
          <RecordChange value={issue.status}>
            <IssueStatusTag status={issue.status} />
          </RecordChange>
          <IssueTypeTag type={issue.type} />
          <ClauseChip clauseId={issue.clauseId} />
        </div>
        <p className="mt-1.5 text-meta text-ink-muted">{issueTypeHelp[issue.type](issue.clauseId)}</p>
        <h2 id={headingId} className="mt-2.5 text-section tracking-[-0.02em] text-ink">
          {issue.title}
        </h2>
        <p className="mt-1.5 text-table font-semibold text-ink-muted">{issuesWords.affects(reach)}</p>
      </div>
      <div className="grid grid-cols-[auto_auto] items-center justify-start gap-2 sm:justify-end">
        {onAsk && (
          <Button variant="outline" onClick={onAsk}>
            <MessageSquareText aria-hidden="true" className="size-4" />
            {issuesUiWords.askJump}
          </Button>
        )}
        <CopyLinkButton key={issue.id} link={link} />
      </div>
    </div>
  );
}

/** Highlighted summary callout presenting real-world population stakes alongside the scope of test evidence. */
function ImpactCallout({ impact, evidenceLimit }: { impact?: string; evidenceLimit: string }) {
  if (!impact) return <p className="text-table text-ink-muted">{evidenceLimit}</p>;
  return (
    <div className="rounded-control border border-hairline bg-subtle px-4 py-3.5">
      <p className="text-body leading-relaxed text-ink">
        {impact} <FactTag source="data" className="ml-1 align-[-1px]" />
      </p>
      <p className="mt-2 border-t border-hairline/70 pt-2 text-meta text-ink-muted">{evidenceLimit}</p>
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

/** The issue's panel when it couldn't be opened, showing the server's reason. */
export function IssueDetailFailed({ issueId, message }: { issueId: string; message: string }) {
  return (
    <Pane header={<h2 className="text-title text-ink">{`${words.issue} ${issueId}`}</h2>}>
      <EmptyState title={message} />
    </Pane>
  );
}
