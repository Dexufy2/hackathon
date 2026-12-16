// Number formatting for AI-written text, applied after its numbers were checked against the facts.

/** A whole number of five or more digits that is not part of a longer number, a decimal or an already-grouped figure. */
const LONG_WHOLE_NUMBER = /(?<![\d.,])\d{5,}(?![\d,]|\.\d)/g;

/** Adds thousands commas to whole numbers of five or more digits, so 7615299 reads 7,615,299. Years, clause numbers,
 * issue ids, decimals and short counts keep their digits as written. */
export function withThousandsCommas(text: string): string {
  return text.replace(LONG_WHOLE_NUMBER, (digits) => Number(digits).toLocaleString('en-US'));
}
