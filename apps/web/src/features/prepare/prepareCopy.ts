// Feature-local words for Step 1 (Prepare) that the shared copy doesn't hold yet: the upload offered on an empty
// policy check, how an answer of Not sure is shown, a clause heading too long to lead its card, and why the confirmed
// reading is version 1 while the top bar names a later version.

export const prepareLocalWords = {
  /** The empty policy check: upload here, without leaving for the Dashboard. */
  emptyTitle: 'No policy document yet',
  emptyBody: 'Upload the policy for this check. Civic Zero reads it so you can review its interpretation here.',
  /** A reading that failed before anything was read: the same upload, to try again with this or another file. */
  failedBody: 'Upload the policy document again, or choose another file.',
  /** Answers of Not sure: nothing left to do, and the test shows those clauses as Unclear. */
  notSureNote: (count: number) => `${count} answered Not sure, shown as Unclear in the test`,
  answeredNotSure: 'Answered Not sure',
  notSureAnswer: 'Not sure. The test shows this clause as Unclear.',
  /** A clause heading long enough to be the document's title block, shown as a quiet line instead of the title. */
  showFullHeading: 'Show the full heading',
  showLessHeading: 'Show less',
  /** Beside the confirmation record once a later version exists, as in "Version 1 is the uploaded document…". */
  versionNote: (shown: number, latest: number) =>
    `Version ${shown} is the uploaded document. Version ${latest}, the latest, was made in Refine.`,
  /** The top bar's status line: the policy and the version this reading is of, as Test says "Test of version 1",
   * then what is happening or still to do. */
  statusLine: (name: string, version: number | undefined, extra: string | null) =>
    [name, version === undefined ? null : `Interpretation of version ${version}`, extra].filter(Boolean).join(' · '),
} as const;
