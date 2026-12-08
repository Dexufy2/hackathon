import { retestWords } from '@constants/copy';
import { diffWords } from './wordDiff';

// One clause's change shown inline on its policy paper, as Retest's left panel does: words the new version dropped are
// struck through, words it added are underlined, and the rest reads as the clause did. The look matches ClauseQuote
// (frame, tab, hanging quote mark), because ClauseQuote takes plain text only. Screen readers hear "Removed:" and
// "Added:" before each changed run, since <del> and <ins> are often read without saying so.

interface ClauseDiffProps {
  clauseId: string;
  before: string;
  after: string;
  fromVersion: number;
  toVersion: number;
  className?: string;
}

/** Shows a clause's new wording with the removed words struck through and the added words underlined. */
export function ClauseDiff({ clauseId, before, after, fromVersion, toVersion, className }: ClauseDiffProps) {
  const parts = diffWords(before, after);
  return (
    <div className={['pt-3', className].filter(Boolean).join(' ')}>
      <figure className="relative rounded-control border border-quote-frame bg-policy-paper pt-4.5 pr-4.5 pb-3.5 pl-8.5">
        <figcaption className="absolute -top-3 left-3 inline-flex h-5.5 items-center rounded-tag border border-quote-frame bg-clause-tab px-2 text-caption font-semibold whitespace-nowrap text-ink">
          {retestWords.diffTab(clauseId, fromVersion, toVersion)}
        </figcaption>
        <blockquote>
          <span aria-hidden="true" className="absolute top-3 left-3 font-policy text-[2rem] leading-10 text-quote-frame select-none">
            “
          </span>
          <p className="max-w-policy font-policy text-policy break-words text-ink">
            {parts.map((part, index) => (
              <DiffRun key={index} kind={part.kind} text={part.text} first={index === 0} />
            ))}
          </p>
        </blockquote>
      </figure>
    </div>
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
