import { useId, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import type { AmendmentDraft, Clause, Issue } from '@civic/core';
import { Banner } from '@components/Banner/Banner';
import { Button } from '@components/ui/button';
import type { ApproveInput } from '@domain/revisions';
import { AmendmentCard, type AmendmentChoice } from './AmendmentCard';
import { approvalOf } from './batchFacts';
import { ProblemLine } from './ProblemLine';
import { reviewWords } from './revisionsCopy';

// Step 5, "Review proposed amendments": the coordinated draft as review cards, one per clause, under a header that says
// Version N → Version N+1 · Draft and how many amendments address how many issues. Every amendment starts included with
// the AI's wording; the officer may leave one out or edit its wording. There are no intent boxes, clause pickers or
// separate save and retest buttons: the single "Approve Version N+1 & retest" saves the version and starts the
// verification at once. Writing amendments by hand stays one quiet link away.

interface AmendmentReviewProps {
  draft: AmendmentDraft;
  /** The base version's clauses, for each card's heading. */
  clauses: Clause[];
  issues: Issue[];
  issueHref: (issueId: string) => string;
  issuesHref: string;
  /** The per-issue editor, for writing amendments by hand. */
  manualHref?: string;
  onApprove: (input: ApproveInput) => void;
  /** Why the last approval didn't start. */
  error?: string;
  busy?: boolean;
}

/** Shows the draft's review cards and the one button that approves and retests them. */
export function AmendmentReview(props: AmendmentReviewProps) {
  const { draft, clauses, issues, issueHref, issuesHref, manualHref, onApprove, error, busy = false } = props;
  const headingId = useId();
  const [choices, setChoices] = useState<Record<string, AmendmentChoice>>(() =>
    Object.fromEntries(draft.amendments.map((amendment) => [amendment.clauseId, { included: true, text: amendment.newText }])),
  );
  const next = draft.baseVersion + 1;
  const addressed = new Set(draft.amendments.flatMap((amendment) => amendment.addressesIssueIds));
  const approval = approvalOf(draft, choices);
  const hasEmpty = approval.edits.some((edit) => edit.newText === '');
  const blocked = approval.edits.length === 0 || hasEmpty;
  // Set when Approve is pressed, holding the error shown then: the button spins until the route moves on, or until a
  // different error says this approval didn't start.
  const [pressed, setPressed] = useState<{ error?: string } | null>(null);
  const starting = busy || (pressed !== null && pressed.error === error);

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-gutter">
      <header className="grid gap-1.5">
        <h2 id={headingId} className="text-section text-ink tabular-nums">{reviewWords.versionLine(draft.baseVersion, next)}</h2>
        <p className="text-body font-semibold text-ink tabular-nums">{reviewWords.summary(draft.amendments.length, addressed.size)}</p>
        <p className="text-body text-ink-muted">{reviewWords.lead}</p>
      </header>

      {draft.unaddressedIssueIds.length > 0 && <Banner tone="info" title={reviewWords.unaddressed(draft.unaddressedIssueIds)} />}

      <div className="grid gap-gutter">
        {draft.amendments.map((amendment) => (
          <AmendmentCard
            key={amendment.clauseId}
            amendment={amendment}
            heading={headingOf(clauses.find((clause) => clause.id === amendment.clauseId))}
            choice={choices[amendment.clauseId] ?? { included: true, text: amendment.newText }}
            onChange={(choice) => setChoices((all) => ({ ...all, [amendment.clauseId]: choice }))}
            issues={issues.filter((issue) => amendment.addressesIssueIds.includes(issue.id))}
            issueHref={issueHref}
          />
        ))}
      </div>

      <div className="sticky bottom-0 z-10 -mx-1 grid gap-2 rounded-panel border border-hairline bg-panel/95 px-5 py-4 shadow-[var(--shadow-overlay)] design:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="text-meta font-semibold text-ink tabular-nums">{reviewWords.includedLine(approval.edits.length, draft.amendments.length)}</p>
            <p className="text-meta text-ink-muted">{reviewWords.approveNote}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link to={issuesHref} className="text-meta font-semibold text-signboard underline underline-offset-3">{reviewWords.backToIssues}</Link>
            {manualHref && <Link to={manualHref} className="text-meta font-semibold text-signboard underline underline-offset-3">{reviewWords.manual}</Link>}
            <Button
              size="lg"
              className="h-11 px-5 text-body"
              disabled={blocked || starting}
              aria-busy={starting || undefined}
              onClick={() => {
                setPressed({ error });
                onApprove(approval);
              }}
            >
              {starting && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
              {reviewWords.approve(next)}
              {!starting && <ArrowRight aria-hidden="true" className="size-4" />}
            </Button>
          </div>
        </div>
        <p className="text-caption text-ink-muted">{reviewWords.approveUsesAi}</p>
        {approval.edits.length === 0 && <ProblemLine>{reviewWords.noneIncluded}</ProblemLine>}
        {error && <ProblemLine live>{error}</ProblemLine>}
      </div>
    </section>
  );
}

/** A short heading for a clause card: its own heading when short, else nothing. */
function headingOf(clause: Clause | undefined): string | undefined {
  const heading = clause?.heading?.trim();
  return heading && heading.length <= 60 ? heading : undefined;
}
