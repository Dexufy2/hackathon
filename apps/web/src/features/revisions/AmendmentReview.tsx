import { useId, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, LoaderCircle } from 'lucide-react';
import type { AmendmentDraft, Clause, Issue } from '@civic/core';
import { ActionBar, ActionBarActions, ActionBarLead } from '@components/ActionBar/ActionBar';
import { AiNotice } from '@components/AiNotice/AiNotice';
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
// verification at once. It sits in the action bar pinned to the foot of the window, as on Prepare and Population,
// beside Back to issues.

interface AmendmentReviewProps {
  draft: AmendmentDraft;
  /** The base version's clauses, for each card's heading. */
  clauses: Clause[];
  issues: Issue[];
  issueHref: (issueId: string) => string;
  issuesHref: string;
  onApprove: (input: ApproveInput) => void;
  /** Why the last approval didn't start. */
  error?: string;
  busy?: boolean;
}

/** Shows the draft's review cards and the one button that approves and retests them. */
export function AmendmentReview(props: AmendmentReviewProps) {
  const { draft, clauses, issues, issueHref, issuesHref, onApprove, error, busy = false } = props;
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
  // An approval that ended in an error is over, even when its words match the last error, so the button comes back.
  const [wasBusy, setWasBusy] = useState(busy);
  if (busy !== wasBusy) {
    setWasBusy(busy);
    if (!busy && error !== undefined) setPressed(null);
  }
  const starting = busy || (pressed !== null && pressed.error === error);

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-gutter">
      <header className="grid gap-1.5">
        <h2 id={headingId} className="text-section text-ink tabular-nums">{reviewWords.versionLine(draft.baseVersion, next)}</h2>
        <p className="text-body font-semibold text-ink tabular-nums">{reviewWords.summary(draft.amendments.length, addressed.size)}</p>
        <AiNotice />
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

      <ActionBar>
        <ActionBarLead>
          <Button asChild variant="outline">
            <Link to={issuesHref} className="no-underline">
              <ArrowLeft aria-hidden="true" className="size-4" />
              {reviewWords.backToIssues}
            </Link>
          </Button>
          <div className="min-w-0">
            <p className="text-meta font-semibold text-ink tabular-nums">{reviewWords.includedLine(approval.edits.length, draft.amendments.length)}</p>
            <p className="text-meta text-ink-muted">{reviewWords.approveNote}</p>
          </div>
        </ActionBarLead>
        <ActionBarActions>
          <Button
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
        </ActionBarActions>
        {approval.edits.length === 0 && <ProblemLine className="basis-full">{reviewWords.noneIncluded}</ProblemLine>}
        {error && <ProblemLine live className="basis-full">{error}</ProblemLine>}
      </ActionBar>
    </section>
  );
}

/** A short heading for a clause card: its own heading when short, else nothing. */
function headingOf(clause: Clause | undefined): string | undefined {
  const heading = clause?.heading?.trim();
  return heading && heading.length <= 60 ? heading : undefined;
}
