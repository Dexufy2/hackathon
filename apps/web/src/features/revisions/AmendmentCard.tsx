import { useId, useState } from 'react';
import { Link } from 'react-router';
import { ChevronDown, PenLine, Scale, Users, type LucideIcon } from 'lucide-react';
import { readableIssueTitle, type Issue, type ProposedAmendment } from '@civic/core';
import { AiSuggestion } from '@components/AiSuggestion/AiSuggestion';
import { WarningDiamond } from '@components/Banner/WarningDiamond';
import { SeverityBadge } from '@components/SeverityBadge/SeverityBadge';
import { Button } from '@components/ui/button';
import { retestWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { ProblemLine } from './ProblemLine';
import { reviewWords } from './revisionsCopy';
import { diffWords, type DiffPart } from './wordDiff';

// One proposed clause amendment on Step 5: the clause heading with its Include switch and the issues it addresses,
// then the original and proposed wording side by side (stacked on narrow screens) with the dropped words struck through
// on the left and the added words underlined on the right, the AI's reason in the AI frame on the same two columns, and
// two quiet actions: Edit wording opens the wording in a text box, and View supporting evidence lists the issues behind
// the change with their reach.

import { splitReason, type AmendmentChoice } from './batchFacts';
export type { AmendmentChoice };

interface AmendmentCardProps {
  amendment: ProposedAmendment;
  heading?: string;
  choice: AmendmentChoice;
  onChange: (choice: AmendmentChoice) => void;
  /** The issues this amendment addresses, as the project holds them. */
  issues: Issue[];
  /** Builds the address of one issue on Issues. */
  issueHref: (issueId: string) => string;
}

/** Counts the test citizens the amendment's issues reach, each person once. */
function citizensCovered(issues: readonly Issue[]): number {
  return new Set(issues.flatMap((issue) => issue.witnessIds)).size;
}

/** Shows one amendment for review, with Include, Edit wording and View supporting evidence. */
export function AmendmentCard({ amendment, heading, choice, onChange, issues, issueHref }: AmendmentCardProps) {
  const headingId = useId();
  const editorId = useId();
  const evidenceId = useId();
  const [editing, setEditing] = useState(false);
  const [evidence, setEvidence] = useState(false);
  const edited = choice.text.trim() !== amendment.newText.trim();
  const empty = choice.included && choice.text.trim() === '';

  return (
    <article
      aria-labelledby={headingId}
      className={cn(
        'min-w-0 rounded-panel border bg-panel transition-colors',
        choice.included ? 'border-hairline' : 'border-dashed border-control bg-subtle/60',
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-hairline px-5 py-4 design:px-6">
        <div className="min-w-0">
          <h3 id={headingId} className="text-title text-ink">
            {reviewWords.clause(amendment.clauseId)}
            {heading && <span className="font-normal text-ink-muted">{` · ${heading}`}</span>}
          </h3>
          <ul aria-label={reviewWords.addresses(amendment.addressesIssueIds)} className="mt-2 flex flex-wrap items-center gap-1.5">
            <li className="text-meta text-ink-muted">{reviewWords.addressesLabel}</li>
            {amendment.addressesIssueIds.map((id) => (
              <li key={id} className="inline-flex h-6 items-center rounded-tag border border-signboard/30 bg-selected-soft px-2 font-num text-caption font-semibold text-signboard tabular-nums">
                {id}
              </li>
            ))}
          </ul>
        </div>
        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2.5 text-meta font-semibold text-ink">
          <span>{reviewWords.include}</span>
          <span className="relative inline-flex">
            <input
              type="checkbox"
              role="switch"
              checked={choice.included}
              aria-label={reviewWords.includeLabel(amendment.clauseId)}
              onChange={(event) => onChange({ ...choice, included: event.target.checked })}
              className="peer h-6 w-10 cursor-pointer appearance-none rounded-full border border-control bg-disabled transition-colors checked:border-signboard checked:bg-signboard"
            />
            <span aria-hidden="true" className="pointer-events-none absolute top-1 left-1 size-4 rounded-full bg-panel shadow-sm transition-transform peer-checked:translate-x-4" />
          </span>
        </label>
      </header>

      <div className={cn('grid gap-5 px-5 py-5 design:px-6', !choice.included && 'opacity-70')}>
        {!choice.included && <p className="text-meta font-semibold text-ink-muted">{reviewWords.excluded}</p>}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <WordingSide label={reviewWords.original} parts={diffWords(amendment.originalText, choice.text)} show="removed" />
          {editing ? (
            <div className="flex min-w-0 flex-col gap-2">
              <label htmlFor={editorId} className="text-meta font-semibold text-ink">{reviewWords.wordingLabel(amendment.clauseId)}</label>
              <textarea
                id={editorId}
                value={choice.text}
                rows={7}
                onChange={(event) => onChange({ ...choice, text: event.target.value })}
                className="min-h-40 w-full flex-1 rounded-control border border-control bg-panel px-3 py-2.5 font-policy text-policy-compact text-ink"
              />
              {empty && <ProblemLine>{reviewWords.emptyWording}</ProblemLine>}
            </div>
          ) : (
            <WordingSide label={edited ? reviewWords.edited : reviewWords.proposed} parts={diffWords(amendment.originalText, choice.text)} show="added" />
          )}
        </div>

        <AmendmentReason amendment={amendment} issues={issues} />

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" aria-expanded={editing} aria-controls={editorId} onClick={() => setEditing((open) => !open)}>
            <PenLine aria-hidden="true" />
            {editing ? reviewWords.doneEditing : reviewWords.editWording}
          </Button>
          {edited && (
            <Button variant="ghost" size="sm" onClick={() => onChange({ ...choice, text: amendment.newText })}>
              {reviewWords.resetWording}
            </Button>
          )}
          <Button variant="ghost" size="sm" aria-expanded={evidence} aria-controls={evidenceId} onClick={() => setEvidence((open) => !open)}>
            {evidence ? reviewWords.hideEvidence : reviewWords.viewEvidence}
            <ChevronDown aria-hidden="true" className={cn('transition-transform', evidence && 'rotate-180')} />
          </Button>
        </div>

        <div id={evidenceId} hidden={!evidence}>
          {evidence && (
            <ul className="grid gap-2">
              {issues.map((issue) => (
                <li key={issue.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-control border border-hairline px-3.5 py-2.5">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <SeverityBadge severity={issue.severity} />
                    <span className="font-num text-meta text-ink-muted tabular-nums">{issue.id}</span>
                    <span className="text-table font-semibold text-ink">{readableIssueTitle(issue.title)}</span>
                  </span>
                  <span className="flex items-center gap-3 text-meta text-ink-muted tabular-nums">
                    {reviewWords.evidenceAffects(issue.witnessIds.length)}
                    <Link to={issueHref(issue.id)} className="font-semibold text-signboard underline underline-offset-3">
                      {reviewWords.openIssue}
                    </Link>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </article>
  );
}

/** The two columns of the papers above, with the gutter lined up inside the AI frame's symmetric padding. */
const COLUMNS = 'grid grid-cols-1 gap-y-3.5 md:grid-cols-2 md:gap-x-4';
/** The thin rule down the right column's left edge, under the proposed paper's edge. */
const RIGHT_RULE = 'min-w-0 md:border-l md:border-violet-frame/30 md:pl-4';

/** The AI's reason on the papers' two columns: why on the left, its "Note:" caution or else reach and trade-off on the right. */
function AmendmentReason({ amendment, issues }: { amendment: ProposedAmendment; issues: Issue[] }) {
  const { reason, caution } = splitReason(amendment.rationale, amendment.clauseId);
  const reach = <ReasonFact Icon={Users} label={reviewWords.reachLabel} value={reviewWords.reach(citizensCovered(issues), issues.length)} valueClass="tabular-nums" />;
  const tradeoff = amendment.tradeoff ? <ReasonFact Icon={Scale} label={reviewWords.tradeoffLabel} value={amendment.tradeoff} valueClass="text-pretty" /> : null;
  return (
    <AiSuggestion notApprovedYet>
      <div className={COLUMNS}>
        <div className="min-w-0">
          <p className="text-meta font-semibold text-ink-muted">{reviewWords.reason}</p>
          <p className="mt-1 text-body text-ink text-pretty">{reason}</p>
        </div>
        <div className={cn(RIGHT_RULE, 'border-t border-violet-frame/30 pt-3.5 md:border-t-0 md:pt-0')}>
          {caution ? (
            <>
              <p className="flex items-center gap-1.5 text-body font-semibold text-side-effect">
                <WarningDiamond aria-hidden="true" className="size-4 shrink-0" />
                {reviewWords.checkFirst}
              </p>
              <p className="mt-1 text-body text-ink text-pretty">{caution}</p>
            </>
          ) : (
            <div className="grid gap-3">{reach}{tradeoff}</div>
          )}
        </div>
      </div>
      {caution && (
        <div className={cn(COLUMNS, 'mt-4 border-t border-violet-frame/30 pt-3.5')}>
          {reach}
          {tradeoff && <div className={RIGHT_RULE}>{tradeoff}</div>}
        </div>
      )}
    </AiSuggestion>
  );
}

/** One labelled fact under the AI's reason, such as Reach or Trade-off, with its icon over the value. */
function ReasonFact({ Icon, label, value, valueClass }: { Icon: LucideIcon; label: string; value: string; valueClass: string }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-meta font-semibold text-ink-muted">
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        {label}
      </p>
      <p className={cn('mt-1 text-table text-ink', valueClass)}>{value}</p>
    </div>
  );
}

/** One side of the comparison on policy paper: the original with its dropped words struck, or the new wording with its
 * added words underlined. Side by side, both papers run to the taller one's height and the wording is justified, so the
 * pair reads as one block with no empty corner. */
function WordingSide({ label, parts, show }: { label: string; parts: DiffPart[]; show: 'removed' | 'added' }) {
  const shown = parts.filter((part) => part.kind === 'same' || part.kind === show);
  return (
    <figure className="flex min-w-0 flex-col">
      <figcaption className="mb-1.5 text-meta font-semibold text-ink-muted">{label}</figcaption>
      <blockquote className="flex-1 rounded-control border border-quote-frame bg-policy-paper px-4 py-3">
        <p className="font-policy text-policy-compact break-words text-ink hyphens-auto md:text-justify">
          {shown.map((part, index) => {
            const space = index === 0 ? '' : ' ';
            if (part.kind === 'same') return <span key={index}>{`${space}${part.text}`}</span>;
            if (part.kind === 'removed') {
              return (
                <span key={index}>
                  {space}
                  <del className="text-ink-muted decoration-blocked decoration-2">
                    <span className="sr-only">{`${retestWords.removed} `}</span>
                    {part.text}
                  </del>
                </span>
              );
            }
            return (
              <span key={index}>
                {space}
                <ins className="bg-can-tint/60 underline decoration-can decoration-2 underline-offset-4">
                  <span className="sr-only">{`${retestWords.added} `}</span>
                  {part.text}
                </ins>
              </span>
            );
          })}
        </p>
      </blockquote>
    </figure>
  );
}
