// Feature-local words for Step 2 (Population) that the shared copy doesn't hold yet: the line that says a test has
// already run, a neutral line for a run that can't start for a usage limit, and the
// recommendation's evidence toggle.

/** Writes when a test ran, as in "6 Dec 2026, 17:34", in the officer's own time zone. */
export function formatTestedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const populationLocalWords = {
  /** Beside Start simulation once this policy check has a test, as in "Tested on 6 Dec 2026, 17:34 with Sarawak." */
  testedBefore: (when: string, what: string | null) => (what ? `Tested on ${when} with ${what}.` : `Tested on ${when}.`),
  replacesResults: 'Starting again replaces those results.',
  /** What a custom list is called in that line. */
  ownListName: (fileName: string) => `your list ${fileName}`,
  /** Shown instead of the server's words when a run can't start because a usage limit was reached. */
  cantStartNow: "The simulation can't start right now. Try again later, or contact your Civic Zero administrator.",
  /** The toggle that shows the recommendation's evidence, the policy's own sentences. */
  evidenceShow: (count: number) => (count === 1 ? 'Show the clause' : `Show the ${count} clauses`),
  evidenceHide: (count: number) => (count === 1 ? 'Hide the clause' : 'Hide the clauses'),
  /** Above the list of places when some are outside the policy's stated scope: what the stripes mean. */
  stripesMeaning: "Striped places are outside the policy's stated scope.",
} as const;

/** Tells a refusal for a spending or usage limit from any other failure, by the server's words. */
export function isUsageLimit(message: string): boolean {
  return /budget|usage limit|spend(ing)? limit|cost limit/i.test(message);
}
