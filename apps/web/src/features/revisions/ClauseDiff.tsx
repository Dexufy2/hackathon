import { useId } from 'react';
import { retestWords, words } from '@constants/copy';
import { cn } from '@utils/cn';
import { tidyClauseText } from '@utils/clauseText';
import { diffResultsWords } from './revisionsCopy';
import { diffWords } from './wordDiff';

// One clause's change shown inline on its policy paper, on Refine and on Results: words the new version dropped are
// struck through, words it added are underlined, and the rest reads as the clause did. So the clause is shown once,
// with its change marked, instead of as two walls of text to compare by eye. The look matches ClauseQuote (frame, tab,
// hanging quote mark), because ClauseQuote takes plain text only. Table markup is tidied into rows (tidyClauseText),
// and the box hugs its text, so a short clause leaves no empty strip inside the frame. Screen readers hear "Removed:"
// and "Added:" before each changed run, since <del> and <ins> are often read without saying so. MarkedWording is the
// marked text alone, for a place that has its own frame, such as the Suggested-by-AI box.

interface ClauseDiffProps {
  clauseId: string;
  before: string;
  after: string;
  fromVersion: number;
  toVersion: number;
  page?: number;
  /** The tab on the frame; null leaves it out when a label beside the diff already names the clause. */
  caption?: string | null;
  /** The smaller 15/22 policy size, for a narrow column. */
  compact?: boolean;
  className?: string;
}

/** Shows a clause's new wording with the removed words struck through and the added words underlined. */
export function ClauseDiff({ clauseId, before, after, fromVersion, toVersion, page, caption, compact = false, className }: ClauseDiffProps) {
  const tab = caption === undefined ? diffResultsWords.tab(clauseId, page, fromVersion, toVersion) : caption;
  const captionId = useId();
  return (
    <div className={cn(tab ? 'pt-3' : undefined, className)}>
      <figure
        aria-labelledby={captionId}
        className={cn(
          'relative w-fit max-w-full rounded-control border border-quote-frame bg-policy-paper',
          compact ? 'pt-4 pr-4 pb-3 pl-8' : 'pt-4.5 pr-4.5 pb-3.5 pl-8.5',
        )}
      >
        {tab && (
          <figcaption id={captionId} className="absolute -top-3 left-3 inline-flex h-5.5 items-center rounded-tag border border-quote-frame bg-clause-tab px-2 text-caption font-semibold whitespace-nowrap text-ink">
            {tab}
          </figcaption>
        )}
        {!tab && <figcaption id={captionId} className="sr-only">{`${words.clause} ${clauseId}`}</figcaption>}
        <blockquote>
          <span aria-hidden="true" className={cn('absolute font-policy text-quote-frame select-none', compact ? 'top-2.5 left-2.5 text-[1.625rem] leading-8' : 'top-3 left-3 text-[2rem] leading-10')}>
            “
          </span>
          <MarkedWording before={before} after={after} className={compact ? 'text-policy-compact' : 'text-policy'} />
        </blockquote>
      </figure>
    </div>
  );
}

/** The new wording as policy text, the words removed from the old wording struck through and the added ones
 * underlined, with table markup tidied into rows. Give it a policy size class (text-policy or text-policy-compact). */
export function MarkedWording({ before, after, className }: { before: string; after: string; className?: string }) {
  const parts = diffWords(tidyClauseText(before), tidyClauseText(after));
  return (
    <p className={cn('max-w-policy font-policy break-words whitespace-pre-line text-ink', className)}>
      {parts.map((part, index) => (
        <DiffRun key={index} kind={part.kind} text={part.text} first={index === 0} />
      ))}
    </p>
  );
}

/** The key to the marks, said once above a set of diffs: struck through is removed, underlined is added. */
export function DiffLegend({ fromVersion, toVersion, className }: { fromVersion: number; toVersion: number; className?: string }) {
  return (
    <p className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-ink-muted', className)}>
      <span>
        <del className="font-policy text-ink-muted decoration-blocked decoration-2">{diffResultsWords.legendRemoved}</del>
        {diffResultsWords.legendFrom(fromVersion)}
      </span>
      <span>
        <ins className="font-policy text-ink underline decoration-can decoration-2 underline-offset-4">{diffResultsWords.legendAdded}</ins>
        {diffResultsWords.legendIn(toVersion)}
      </span>
    </p>
  );
}

/** Draws one run of words: plain, struck through as removed, or underlined as added, with a space before it. */
function DiffRun({ kind, text, first }: { kind: 'same' | 'removed' | 'added'; text: string; first: boolean }) {
  const space = first ? '' : ' ';
  if (kind === 'same') return <>{`${space}${text}`}</>;
  if (kind === 'removed') {
    return (
      <>
        {space}
        <del className="text-ink-muted decoration-blocked decoration-2">
          <span className="sr-only">{`${retestWords.removed} `}</span>
          {text}
        </del>
      </>
    );
  }
  return (
    <>
      {space}
      <ins className="underline decoration-can decoration-2 underline-offset-4">
        <span className="sr-only">{`${retestWords.added} `}</span>
        {text}
      </ins>
    </>
  );
}
