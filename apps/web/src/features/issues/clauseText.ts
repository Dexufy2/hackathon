import { tidyClauseText } from '@utils/clauseText';

// The open issue's clause, folded: a long clause shows its opening words first, so the finding, the AI's view and who
// it affects stay in sight, and the officer opens the whole clause when they want it. Short clauses show whole.

/** Clauses up to this many characters show whole. */
const SHOW_WHOLE_UP_TO = 320;
/** About how many characters the folded quote keeps, cut back to the last whole word. */
const FOLDED_LENGTH = 220;

/** The clause's opening words ending in "…", or undefined when the clause is short enough to show whole. */
export function shortClauseText(text: string): string | undefined {
  const tidy = tidyClauseText(text).replace(/\s+/g, ' ').trim();
  if (tidy.length <= SHOW_WHOLE_UP_TO) return undefined;
  const cut = tidy.slice(0, FOLDED_LENGTH);
  const lastSpace = cut.lastIndexOf(' ');
  const words = (lastSpace > FOLDED_LENGTH / 2 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.·—–-]+$/, '');
  return `${words}…`;
}
