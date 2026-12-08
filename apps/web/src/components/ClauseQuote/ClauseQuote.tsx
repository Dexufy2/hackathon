import { words } from '@constants/copy';
import { tidyClauseText } from '@utils/clauseText';

// Quoted policy text on its own paper, so the officer always knows which words are the policy's and which are the app's.
// A clause tab on the top-left edge names the clause, its page and, when given, its version. A table in the clause
// shows as plain rows, never as Markdown pipes (tidyClauseText).

const FULL = { frame: 'pt-5 pr-5 pb-4 pl-9', mark: 'top-3 left-3 text-[2rem] leading-10', text: 'text-policy' };
const COMPACT = { frame: 'pt-4 pr-4 pb-3 pl-8', mark: 'top-2.5 left-2.5 text-[1.625rem] leading-8', text: 'text-policy-compact' };

interface ClauseQuoteProps {
  clauseId: string;
  text: string;
  page?: number;
  version?: number;
  /** The smaller 15/22 quote, for tight places such as the CitizenCard journey. */
  compact?: boolean;
  /** Classes for the outer box, such as a top margin. It already keeps 12 px above the frame for the clause tab. */
  className?: string;
}

/** Shows a clause's exact words in the policy face, under a tab such as "Clause 10 · page 3". */
export function ClauseQuote({ clauseId, text, page, version, compact = false, className }: ClauseQuoteProps) {
  const size = compact ? COMPACT : FULL;
  return (
    <div className={['pt-3', className].filter(Boolean).join(' ')}>
      <figure className={['relative rounded-control border border-quote-frame bg-policy-paper', size.frame].join(' ')}>
        <figcaption className="absolute -top-3 left-3 inline-flex h-5.5 items-center rounded-tag border border-quote-frame bg-clause-tab px-2 text-caption font-semibold whitespace-nowrap text-ink">
          {clauseLabel(clauseId, page, version)}
        </figcaption>
        <blockquote>
          <span aria-hidden="true" className={['absolute font-policy text-quote-frame select-none', size.mark].join(' ')}>
            “
          </span>
          <p className={['max-w-policy font-policy whitespace-pre-line [overflow-wrap:anywhere]', size.text].join(' ')}>{tidyClauseText(text)}</p>
        </blockquote>
      </figure>
    </div>
  );
}

/** Builds the tab's words, such as "Clause 10 · page 3 · version 1", leaving out what isn't known. */
function clauseLabel(clauseId: string, page?: number, version?: number): string {
  const parts = [`${words.clause} ${clauseId}`];
  if (page !== undefined) parts.push(`${words.page} ${page}`);
  if (version !== undefined) parts.push(`${words.version} ${version}`);
  return parts.join(' · ');
}
