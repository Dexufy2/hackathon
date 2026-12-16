import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, MessageSquareText } from 'lucide-react';
import { readableIssueTitle, type Clause, type Issue } from '@civic/core';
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
import { shortClauseText } from './clauseText';
import { issuesUiWords } from './issuesCopy';
import { IssueStatusTag, IssueTypeTag } from './IssueTags';

// The open issue's panel, finding first: the header (badges, the title as one plain sentence, who it reaches, and the
// Ask AI and Copy link actions), the Ask box opened in place right under it, then the impact line, why an issue with
// no test citizen is listed, the AI's view for a judgement issue, and last the clause as a short quote the officer can
// open in full. Issues are fixed in one batch from the step's pinned bar, never one by one here.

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
  /** The issue's full address, for Copy link. */
  link: string;
  /** Opens or closes the Ask box under the header; left out, the header has no Ask button. */
  onAsk?: () => void;
  /** The Ask box is open. */
  askOpen?: boolean;
  /** The Ask box, drawn under the header while it is open. */
  askPanel?: ReactNode;
}

/** Shows the open issue's header and actions, the Ask box in place, the impact, the AI's view and the clause. */
export function IssueDetail(props: IssueDetailProps) {
  const { issue, reach, clause, version, impact, link, onAsk, askOpen = false, askPanel } = props;
  const headingId = useId();
  const askId = useId();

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
          askOpen={askOpen}
          askId={askId}
        />
      }
    >
      {askOpen && askPanel && <div id={askId}>{askPanel}</div>}
      {impact && <ImpactCallout impact={impact} />}
      {reach === 0 && (
        <p className="text-body text-ink">{issuesUiWords.noReachWhy(issue.clauseId, issue.witnessIds.length > 0)}</p>
      )}
      {issue.type === 'judgement' && issue.aiNote && (
        <AiSuggestion>
          <p className="text-body text-ink">{issue.aiNote}</p>
          <p className="mt-2 text-meta text-ink-muted">{issuesWords.judgementNote}</p>
        </AiSuggestion>
      )}
      {clause ? (
        <FoldedClause key={clause.id} clause={clause} version={version} />
      ) : (
        <p className="text-table text-ink-muted">{issuesWords.clauseGone}</p>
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
  askOpen: boolean;
  askId: string;
}

/** Hero header: issue badges, the title, reach, and the Ask AI and Copy link actions. */
function IssueHeroHeader({ issue, reach, headingId, link, onAsk, askOpen, askId }: IssueHeroHeaderProps) {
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
        </div>
        <h2 id={headingId} className="mt-2.5 text-section tracking-[-0.02em] text-balance text-ink">
          {readableIssueTitle(issue.title)}
        </h2>
        <p className="mt-1.5 text-table font-semibold text-ink-muted">
          {reach > 0 ? issuesWords.affects(reach) : issuesUiWords.noReach}
        </p>
      </div>
      <div className="grid grid-cols-[auto_auto] items-center justify-start gap-2 sm:justify-end">
        {onAsk && (
          <Button
            variant={askOpen ? 'secondary' : 'outline'}
            aria-expanded={askOpen}
            aria-controls={askOpen ? askId : undefined}
            onClick={onAsk}
          >
            <MessageSquareText aria-hidden="true" className="size-4" />
            {issuesUiWords.askJump}
          </Button>
        )}
        <CopyLinkButton key={issue.id} link={link} />
      </div>
    </div>
  );
}

/** The clause as a short quote under its tab, with a button that shows all of its words and folds them away again. */
function FoldedClause({ clause, version }: { clause: Clause; version?: number }) {
  const [whole, setWhole] = useState(false);
  const quoteId = useId();
  const short = shortClauseText(clause.text);
  const Chevron = whole ? ChevronUp : ChevronDown;
  return (
    <div>
      <div id={quoteId}>
        <ClauseQuote clauseId={clause.id} text={whole || !short ? clause.text : short} page={clause.page} version={version} />
      </div>
      {short && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-1.5 underline underline-offset-3 hover:bg-transparent"
          aria-expanded={whole}
          aria-controls={quoteId}
          onClick={() => setWhole(!whole)}
        >
          <Chevron aria-hidden="true" className="size-4" />
          {whole ? issuesUiWords.showLessClause : issuesUiWords.showWholeClause}
        </Button>
      )}
    </div>
  );
}

/** Highlighted summary callout presenting real-world population stakes alongside the scope of test evidence. */
function ImpactCallout({ impact }: { impact: string }) {
  return (
    <div className="rounded-control border border-hairline bg-subtle px-4 py-3.5">
      <p className="text-body leading-relaxed text-ink">
        {impact} <FactTag source="data" className="ml-1 align-[-1px]" />
      </p>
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
