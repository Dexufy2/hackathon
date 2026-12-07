import type { ChangeIntent, Fact, HouseholdType, IssueStatus, Outcome, Severity, StateCode, TransitionKind } from '@civic/core';

// The UI word table: the only names the screens use for core's keys (build plan, Section 1).
// Plain English, sentence case, active voice. A screen looks a word up here instead of showing a key or
// writing its own, so one idea has one word everywhere.

/** The seven steps, always shown in this order. */
export const stepOrder = ['prepare', 'population', 'test', 'issues', 'refine', 'retest', 'report'] as const;
export type StepKey = (typeof stepOrder)[number];
export type StepState = 'done' | 'current' | 'ready' | 'locked';

export const stepNames: Record<StepKey, string> = {
  prepare: 'Prepare', population: 'Population', test: 'Test', issues: 'Issues', refine: 'Refine', retest: 'Retest', report: 'Report',
};

// The one line under a locked step that says what unlocks it. Prepare comes first, so nothing ever locks it.
export const stepUnlockLines: Record<Exclude<StepKey, 'prepare'>, string> = {
  population: 'Confirm the reading to unlock',
  test: 'Choose who to test to unlock',
  issues: 'Run a test to unlock',
  refine: 'Find an issue to unlock',
  retest: 'Change a clause to unlock',
  report: 'Run a test to unlock',
};

export const stepStateWords: Record<StepState, string> = {
  done: 'Done', current: 'You are here', ready: 'Ready', locked: 'Locked',
};

// The shell every screen shares: the step rail, the top bar and its pills, and the project's loading states.
// The pills read "Policy version 2", "Policy version 2, not confirmed" or "No policy yet", "This run USD 0.12" while a
// screen sets one, and "Spent so far USD 0.35 of USD 10.00".
export const shellWords = {
  appName: 'Civic Zero',
  steps: 'Steps',
  noProjectOpen: 'No project open',
  railNote: 'Local app. Raw rows from your own lists never leave this computer.',
  homeTitle: 'Test a policy before it reaches people',
  home: 'Home',
  policyVersion: 'Policy version',
  notConfirmed: 'not confirmed',
  noPolicyYet: 'No policy yet',
  spentSoFar: 'Spent so far',
  thisRun: 'This run',
  usd: 'USD',
  of: 'of',
  spendNotKnown: 'Spent so far: not known',
  comingNext: 'This screen is coming next.',
  openingProject: 'Opening the project',
  projectFailed: "We couldn't open this project.",
  tryAgain: 'Try again',
  backToTests: 'Go back to your tests',
} as const;

// What a screen shows when the live link to a running job breaks, for example because the server stopped.
export const jobWords = {
  connectionLost: "Lost touch with the server, so this job stopped updating. Check that it's running, then reload the page.",
  /** A job's failure line when the job failed without saying why. */
  stoppedEarly: 'The job stopped before it finished.',
} as const;

// Outcomes. Excluded is never "ineligible": the policy simply does not cover that person.
export const outcomeWords: Record<Outcome, string> = {
  route_open: 'Can claim', blocked: 'Blocked', excluded: 'Not covered by this policy', unknown: 'Unknown',
};

export const severityWords: Record<Severity, string> = { critical: 'Critical', medium: 'Medium', low: 'Low' };

export type FactSource = Fact['source'];
export const factSourceWords: Record<FactSource, string> = {
  data: 'From data', assumed: 'Assumed for this test', unknown: 'Unknown',
};

// How a citizen moved in a retest. Core's catch-all unchanged_other has no single word: the report splits it into
// "No change" (the same outcome) and "Other change" (such as Unknown to Blocked), so a screen does the same.
export const transitionWords: Record<Exclude<TransitionKind, 'unchanged_other'>, string> = {
  fixed: 'Fixed',
  still_broken: 'Still blocked',
  side_effect: 'Side effect of your change',
  intended_change: 'Intended change',
  still_works: 'Can still claim',
};

export const issueStatusWords: Record<IssueStatus, string> = { new: 'New', open: 'Open', fixed: 'Fixed', reopened: 'Reopened' };

export const changeIntentWords: Record<ChangeIntent, string> = {
  add_route: 'Add another way to complete a step',
  change_eligibility: 'Change who qualifies',
  clarify_wording: 'Make the wording clearer',
};

// The Situation Map's row and column headers, keyed as the API's situation cells are.
export const incomeBandWords: Record<'below' | 'at' | 'above', string> = {
  below: 'Under the income line', at: 'At the line', above: 'Over the line',
};

export const accessWords: Record<'app' | 'counter_only' | 'none' | 'unknown', string> = {
  app: 'App works', counter_only: 'No app, counter nearby', none: 'No app, no counter', unknown: 'Access unknown',
};

// Single words and short labels the plan fixes. Never "vulnerability", "regression", "adversarial" or "coverage".
export const words = {
  issue: 'Issue',
  issues: 'Issues',
  edgeCase: 'Edge case',
  whatWeTested: 'What we tested',
  situationsTested: 'Situations tested',
  suggestedByAi: 'Suggested by AI',
  notApprovedYet: 'Not approved yet',
  fixed: 'Fixed',
  stillFixed: 'Still fixed',
  noChange: 'No change',
  otherChange: 'Other change',
  notTestedYet: 'Not tested yet',
  passed: 'Passed',
  doesNotApply: "Doesn't apply",
  citizen: 'citizen',
  citizens: 'citizens',
  clause: 'Clause',
  page: 'page',
  version: 'version',
  journeyInVersion: 'Journey in version',
} as const;

// What the officer sees when a call to the API fails without the server's own message. Each says what to do next.
export const apiErrorWords = {
  timeout: 'The server took too long to answer. Try again.',
  network: "Can't reach the Civic Zero server. Check that it's running, then try again.",
  serverError: 'The server ran into a problem and sent no details. Try again.',
  badResponse: "Couldn't read the server's answer. Try again.",
  unsendable: "Couldn't send this, because the app couldn't package it. Reload the page and try again.",
  budget: "You've reached the AI spending limit for Civic Zero.",
} as const;

// A citizen's fact values in plain words, so a stored key such as not_usable or SWK never reaches the screen.
export const factValueWords = {
  yes: 'Yes',
  no: 'No',
  unknown: 'Unknown',
  beforeDeadline: 'Before the deadline',
  afterDeadline: 'After the deadline',
  /** Written before an amount of money, as in "RM3,900". */
  ringgit: 'RM',
} as const;

export const householdTypeWords: Record<HouseholdType, string> = {
  married: 'Married', single_parent: 'Single parent', widowed: 'Widowed', divorced: 'Divorced', single: 'Single',
};

export const stateNames: Record<StateCode, string> = {
  JHR: 'Johor', KDH: 'Kedah', KTN: 'Kelantan', MLK: 'Melaka', NSN: 'Negeri Sembilan', PHG: 'Pahang', PRK: 'Perak',
  PLS: 'Perlis', PNG: 'Pulau Pinang', SGR: 'Selangor', TRG: 'Terengganu', KUL: 'Kuala Lumpur', PJY: 'Putrajaya',
  SBH: 'Sabah', SWK: 'Sarawak', LBN: 'Labuan',
};

// The shared screen kit (components/). Screens pass their own specific words as props; these are the fixed labels and
// the defaults the kit falls back on.

/** The safe choice of every inline confirmation. */
export const confirmWords = { cancel: 'Cancel' } as const;

/** Stopping a running job always asks first; what was done so far is kept. */
export const stopJobWords = {
  stop: 'Stop',
  title: 'Stop this job?',
  body: "What's done so far is kept.",
  keepGoing: 'Keep going',
} as const;

/** The file drop zone on Home (policy PDF) and Population (household CSV). */
export const fileWords = {
  chooseFile: 'Choose a file',
  /** The line for a refused file, built from the zone's accepted types in plain words, such as "Choose a PDF file." */
  wrongType: (types: string[]) => `Choose a ${types.join(' or ')} file.`,
} as const;

/** A reader's question about one clause, on Prepare and in Refine's reread. */
export const questionWords = {
  confirm: "Yes, that's right",
  clarify: 'Clarify',
  notSure: 'Not sure',
  saveAnswer: 'Save answer',
  clarifyLabel: 'What does this clause mean?',
  writeFirst: 'Write what this clause means first.',
  proposedReading: 'I read it as',
  yourAnswer: 'Your answer',
} as const;

/** Said in place of the arrow between a citizen's outcome before a change and after it. */
export const outcomeChangeWords = { to: 'changed to' } as const;

/** The quiet record of a person's decision, as in "Approved by Nur Aisyah, 6 Dec 2026, 14:02". */
export const approvalWords = { by: 'by' } as const;

/** Said to screen readers while static grey rows stand in for content that is loading. */
export const loadingWords = { loading: 'Loading' } as const;

/** In place of a screen that failed to load or to draw, such as after a dropped connection. */
export const routeErrorWords = {
  line: "This screen couldn't be shown. Reload the page to try again.",
  reload: 'Reload the page',
} as const;

// The Report step (Task 22): the A4 impact report, its AI-written summary, and saving it as a PDF.
export const reportWords = {
  contents: 'Contents',
  sectionCount: (count: number) => `${count} ${count === 1 ? 'section' : 'sections'}`,
  contentsLabel: 'Report contents',
  /** Said only to screen readers beside the pencil on an AI-written section in the contents. */
  writtenByAi: 'Written by AI',
  /** Printed under each AI-written section. */
  aiPrintLine: 'Written by AI from the verified results in this report',
  /** Printed under an AI-written section whose results changed after it was written. */
  staleOnPaper: 'Out of date: the results changed after this summary was written.',
  sheetTitle: (projectName: string) => `Impact report for ${projectName}`,
  sheetLabel: 'Report sheet',
  preview: 'A4 preview',
  summaryWritten: 'Summary written',
  locked: 'Run a test to unlock.',
  notWritten: "The summary isn't written yet. Press Write the summary.",
  /** The empty summary on paper, where there is nothing to press. */
  notWrittenOnPaper: "The summary isn't written yet.",
  writeSummary: 'Write the summary',
  aiCost: 'This uses AI (the reasoning model), so it adds to Spent so far.',
  writing: 'Writing the summary from the verified results',
  written: 'The summary is written.',
  waitForSummary: 'Wait for the summary to finish.',
  writeFailed: (message: string) => `We couldn't write the summary: ${message}. The rest of the report is ready to save.`,
  stale: 'The summary is out of date: the results changed after it was written. Press Write the summary to write it again.',
  writeAgainTitle: 'Write the summary again?',
  writeAgainBody: 'The current summary and recommendations are replaced, and the AI call adds to Spent so far.',
  writeAgain: 'Write it again',
  savePdf: 'Save as PDF',
  loadFailed: "We couldn't load the report.",
  /** The run-cost pill's label after the summary job, as in "This summary USD 0.04". */
  thisSummary: 'This summary',
} as const;

/** Writes "1 test citizen" or "12 test citizens". */
function issueTestCitizens(count: number): string {
  return `${count} test ${count === 1 ? 'citizen' : 'citizens'}`;
}

/** Joins clause numbers in plain words: "10", "4 and 10", "2, 4 and 10". */
function issueClauseList(clauseIds: string[]): string {
  if (clauseIds.length < 2) return clauseIds.join('');
  return `${clauseIds.slice(0, -1).join(', ')} and ${clauseIds.at(-1)}`;
}

// The Issues screen (Task 20): the issue list and its filters, one issue's evidence and who it affects, and asking the
// AI about it. Issue types, statuses and severities use issueTypeWords, issueStatusWords and severityWords.
export const issueTypeWords: Record<'confirmed' | 'judgement', string> = {
  confirmed: 'Confirmed by rules',
  judgement: 'Needs your judgement',
};

export const issuesWords = {
  /** The empty state, kept as one sentence: it is matched whole. */
  empty: 'No issues found in what we tested. Check What we did not test before you rely on this.',
  openUntested: 'Open What we did not test',
  loadFailed: "We couldn't load the issues. Reload the page to try again.",
  /** The step's Locked state, before any test has run. */
  locked: 'Run a test to unlock.',
  /** The list header, counting every issue whatever its status: "5 issues", or "2 of 5 issues" while filters hide some. */
  listCount: (shown: number, total: number) =>
    `${shown === total ? '' : `${shown} of `}${total} ${total === 1 ? 'issue' : 'issues'}`,
  /** The top bar's status line, counting only the issues still open (new, open or reopened): "3 open issues in version 1". */
  statusLine: (open: number, version: number) => `${open} open ${open === 1 ? 'issue' : 'issues'} in version ${version}`,
  filterSeverity: 'Filter by severity',
  anySeverity: 'Any severity',
  filterType: 'Filter by type',
  anyType: 'Any type',
  filterStatus: 'Filter by status',
  anyStatus: 'Any status',
  clearFilters: 'Clear filters',
  noMatch: (total: number) => `No issues match these filters. Press Clear filters to see all ${total}.`,
  affects: (count: number) => `Affects ${issueTestCitizens(count)}`,
  /** What a test can't show. With one place tested it names it, as the approved mock does for Sarawak. */
  evidenceLimit: (place?: string) =>
    `This shows the problem can happen to people like these. It doesn't show how many ${place ? `${place} ` : ''}households it affects.`,
  judgementNote: "This is the AI's view. Rules couldn't decide this case.",
  clauseGone: 'This clause is no longer in the policy.',
  copyLink: 'Copy link',
  linkCopied: 'Link copied',
  copyFailed: "Couldn't copy the link. Copy it from the address bar.",
  suggestFix: 'Suggest a fix',
  whoThisAffects: 'Who this affects',
  /** The witness count, adding where they are blocked when every one of them is: "2 test citizens, both blocked at clause 10". */
  witnessCount: (count: number, blockedAtClause?: string) => {
    if (!blockedAtClause) return issueTestCitizens(count);
    const together = count === 1 ? '' : count === 2 ? 'both ' : 'all ';
    return `${issueTestCitizens(count)}, ${together}blocked at clause ${blockedAtClause}`;
  },
  noWitnesses: "None of this issue's test citizens are in the current test.",
  /** Names the open citizen card for screen readers, as in "Bob's citizen card". */
  citizenCard: (name: string) => `${name}'s citizen card`,
  ask: 'Ask about this issue',
  question: 'Your question',
  askButton: 'Ask',
  askHint: 'The AI answers from this clause and these test citizens. Each question adds a little to Spent so far.',
  writeQuestion: 'Write a question first.',
  thinking: 'Thinking about your question',
  /** Labels the question an answer is for, shown above that answer. */
  youAsked: 'You asked',
  /** A failed question, with the server's reason; its own full stop is dropped so the sentence reads once. */
  askFailed: (message: string) => `We couldn't get an answer: ${message.trim().replace(/[.!?]+$/, '')}. Try asking again.`,
  basedOn: (clauseIds: string[]) => `Based on ${clauseIds.length === 1 ? 'clause' : 'clauses'} ${issueClauseList(clauseIds)}`,
} as const;

/** The Test screen: the Situation Map filling as the test runs, its counters, the activity feed and the run's buttons. */
export const testRunWords = {
  locked: `${stepUnlockLines.test}.`,
  /** The map panel's title, as in "Round 2 of 3: looking for edge cases"; before any round, the map's own name. */
  roundHeader: (round: number, rounds: number) => {
    if (round < 1) return words.situationsTested;
    return `Round ${round} of ${rounds}: ${round === 1 ? 'checking every combination' : 'looking for edge cases'}`;
  },
  /** The map panel's title once the test has finished. */
  finishedHeader: 'Test finished',
  /** The map panel's title when the test stopped early, as in "Test stopped in round 2 of 3". */
  stoppedHeader: (round: number, rounds: number) => `Test stopped in round ${round} of ${rounds}`,
  /** The top bar's status line while a run of this version is on screen. */
  statusLine: (version: number) => `Testing version ${version}`,
  progress: 'Progress',
  situationsTested: (covered: number, total: number) => `${covered} of ${total} situations tested`,
  noData: (count: number) => `${count} with no data`,
  citizensTested: (count: number) => `${count} ${count === 1 ? words.citizen : words.citizens} tested`,
  issues: (confirmed: number, judgement: number) =>
    `Issues: ${confirmed} confirmed, ${judgement} ${judgement === 1 ? 'needs' : 'need'} your judgement`,
  /** What the run spent in ringgit, as in "RM 0.56"; the amount is already worked out at the fixed rate. */
  ringgit: (amount: string) => `${factValueWords.ringgit} ${amount}`,
  spent: 'spent',
  /** The fixed rate behind the ringgit figure, shown with its "Assumed for this test" tag. */
  rate: (rate: string) => `At ${factValueWords.ringgit} ${rate} to USD 1`,
  activity: 'Activity',
  feedEmpty: 'Nothing tested yet. Go to Population and press Start testing.',
  feedWaiting: 'Nothing tested yet.',
  /** One feed sentence, as in "Aminah, 67, Sarawak: Blocked at clause 10." */
  feedLine: (who: string, what: string) => `${who}: ${what}.`,
  atClause: (outcome: string, clauseId: string) => `${outcome} at clause ${clauseId}`,
  pickSituation: "Choose a situation on the map to see who's in it.",
  noOneHere: 'No test citizens in this situation yet.',
  /** The chosen situation's heading, as in "Under the income line · No app, no counter · 2 citizens". */
  situationLine: (income: string, access: string, count: number) =>
    `${income} · ${access} · ${count} ${count === 1 ? words.citizen : words.citizens}`,
  running: 'Testing. The map fills in as each round finishes.',
  /** The done line, with the run's own reason, such as "Test finished. All situations tested." */
  finished: (reason: string) => (reason ? `Test finished. ${reason}.` : 'Test finished.'),
  stopTest: 'Stop test',
  stopTitle: 'Stop the test?',
  stopBody: (covered: number | undefined) => {
    if (covered === undefined) return 'The situations tested so far are kept, and you can resume later.';
    if (covered === 1) return 'The 1 situation tested so far is kept, and you can resume later.';
    return `The ${covered} situations tested so far are kept, and you can resume later.`;
  },
  stopConfirm: 'Stop the test',
  stopFailed: (message: string) => `We couldn't stop the test: ${message}`,
  seeIssues: 'See issues',
  resume: 'Resume',
  resumeNote: 'Resume starts a new test run. It uses AI, so it adds to Spent so far.',
} as const;

// Refine and Retest (Task 21). Counts read "1 test citizen" or "2 test citizens"; names are joined as "Siti",
// "Siti and Ravi" or "Siti, Ravi and Bob"; a server message sits inside a sentence without its own full stop.

/** Says "1 test citizen" or "2 test citizens". */
function revisionCitizens(count: number): string {
  return `${count} test ${count === 1 ? 'citizen' : 'citizens'}`;
}

/** Says who a retest cleared: "the test citizen", "both test citizens" or "all 3 test citizens". */
function revisionEveryone(count: number): string {
  if (count === 1) return 'the test citizen';
  return count === 2 ? 'both test citizens' : `all ${count} test citizens`;
}

/** Joins names as "Siti", "Siti and Ravi" or "Siti, Ravi and Bob". */
function revisionNames(names: string[]): string {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** Drops a server message's closing full stop, as in "The AI took too long." → "The AI took too long". */
function revisionClip(message: string): string {
  return message.trim().replace(/[.!]+$/, '');
}

/** Names up to three people, as in "Siti and Ravi"; more than three are counted, as in "4 test citizens". */
function revisionWho(names: string[]): string {
  return names.length <= 3 ? revisionNames(names) : revisionCitizens(names.length);
}

/** Says "is" for one person and "are" for more. */
function revisionIs(names: string[]): string {
  return names.length === 1 ? 'is' : 'are';
}

/** Refine: change one clause, from the officer's own words or the AI's suggestion, then make and retest a new version. */
export const refineWords = {
  locked: `${stepUnlockLines.refine}.`,
  noIssue: 'No issue chosen. Open an issue and press Suggest a fix.',
  openIssues: 'Open Issues',
  loadFailed: (message: string) => `We couldn't open this issue: ${revisionClip(message)}. Reload the page to try again.`,
  noClause: 'This clause is no longer in the policy, so there is nothing to change.',
  statusLine: (clauseId: string, issueId: string) => `Changing clause ${clauseId} for ${issueId}`,
  /** Said when the address asked for another issue while a version made for this one still waits for its retest. */
  redirected: (asked: string, version: number) => `Version ${version} needs its retest before ${asked} can be changed, so its change is shown here.`,
  changeTitle: (clauseId: string | string[]) => {
    const list = Array.isArray(clauseId) ? clauseId : [clauseId];
    return `Change to ${list.length === 1 ? 'clause' : 'clauses'} ${revisionNames(list)}`;
  },
  forIssue: (issueId: string, title: string) => `For issue ${issueId} · ${title}`,
  version: (number: number) => `Version ${number}`,
  newWording: 'Your new wording',
  newWordingFor: (clauseId: string) => `Your new wording for clause ${clauseId}`,
  alsoChange: 'Also change another clause',
  chooseClause: 'Choose a clause to add',
  removeClause: (clauseId: string) => `Remove clause ${clauseId}`,
  clauseOption: (clauseId: string, preview: string) => `Clause ${clauseId} — ${preview}`,
  draftTab: (clauseId: string, number: number) => `Clause ${clauseId} · version ${number} draft`,
  newTab: (clauseId: string, number: number) => `Clause ${clauseId} · version ${number}`,
  editedFromAi: 'Edited from a suggestion by AI. Not approved yet.',
  suggest: 'Suggest a wording',
  suggestUsesAi: 'Uses AI credit.',
  suggestRunning: 'A suggestion is being written.',
  suggesting: (clauseId: string) => `Writing a suggestion for clause ${clauseId}`,
  suggestFailed: (message: string) => `We couldn't get a suggestion: ${revisionClip(message)}. Write your own wording, or try again.`,
  wordingLabel: 'Suggested wording',
  expectedEffect: 'Expected effect',
  tradeoff: 'Tradeoff',
  useWording: 'Use this wording',
  editIt: 'Edit it',
  dismiss: 'Dismiss',
  dismissTitle: 'Dismiss this suggestion?',
  dismissBody: 'You can press Suggest a wording again.',
  dismissConfirm: 'Dismiss the suggestion',
  replaceTitle: 'Replace your wording with the suggestion?',
  replaceBody: 'The words you typed for this clause are removed.',
  replaceConfirm: 'Use the suggestion',
  intentQuestion: 'What should this change do?',
  noteLabel: 'Note, if you want one',
  create: (number: number) => `Create version ${number} and retest`,
  createHeld: 'Change the wording and pick what it should do.',
  createUsesAi: 'Reading the new wording uses AI credit.',
  discard: 'Discard draft',
  discardTitle: (clauseId: string) => `Discard your new wording for clause ${clauseId}?`,
  discardBody: (number: number) => `Version ${number} stays as it is.`,
  discardConfirm: 'Discard the draft',
  reading: (number: number) => `Reading version ${number}`,
  readFailed: (number: number, message: string) => `We couldn't read version ${number}: ${revisionClip(message)}.`,
  questionsTitle: (number: number) => `Questions about version ${number}`,
  questionsLead: 'Answer these so the retest reads your wording the way you meant it.',
  retest: (number: number) => `Retest version ${number}`,
  answerFirst: 'Answer the questions first.',
  /** Shown beside Retest when a Clarify or Not sure answer means confirming the reading asks the AI. */
  confirmUsesAi: 'Applying your answers uses AI credit.',
  confirming: (number: number) => `Confirming version ${number}`,
  replaying: (count: number, number: number) => `Replaying ${revisionCitizens(count)} on version ${number}`,
  retestFailed: (message: string) => `The retest stopped: ${revisionClip(message)}. Press Try again.`,
  tryAgain: shellWords.tryAgain,
  whoTitle: 'Who this change is for',
  whoBlocked: (count: number, clauseId: string) => `${revisionCitizens(count)} blocked at clause ${clauseId}`,
  whoInIssue: (count: number) => `${revisionCitizens(count)} in this issue`,
  noWitnesses: 'No test citizen is left in this issue.',
  willShow: 'The retest will show what changes.',
  leaveTitle: 'Leave without saving?',
  leaveBody: (clauseId: string) => `Your new wording for clause ${clauseId} isn't saved.`,
  leaveConfirm: 'Leave without saving',
  thisSuggestion: 'This suggestion',
  thisReading: 'This reading',
  /** The run-cost pill's label for the AI calls that applied Clarify or Not sure answers. */
  thisConfirm: 'Applying your answers',
} as const;

/** Retest: how every test citizen moved between two versions, the officer's calls on side effects, and Mark fixed. */
export const retestWords = {
  locked: `${stepUnlockLines.retest}.`,
  statusLine: (clauseIds: string[]) => `${clauseIds.length === 1 ? 'Clause' : 'Clauses'} ${revisionNames(clauseIds)} changed`,
  thisRetest: 'This retest',
  thisSearch: 'This search',
  changeTitle: (clauseIds: string[]) => `Change to ${clauseIds.length === 1 ? 'clause' : 'clauses'} ${revisionNames(clauseIds)}`,
  forIssues: (issueIds: string[]) => `For ${revisionNames(issueIds)}`,
  diffTab: (clauseId: string, from: number, to: number) => `Clause ${clauseId} · version ${from} to ${to}`,
  removed: 'Removed:',
  added: 'Added:',
  showBoth: 'Show both versions',
  hideBoth: 'Hide both versions',
  confirmed: (number: number) => `Confirmed the reading of version ${number}`,
  fromAi: 'Edited from a suggestion by AI.',
  note: 'Note',
  startNext: (number: number) => `Start version ${number}`,
  resultsTitle: (number: number) => `Retest of version ${number}`,
  replayed: (count: number) => `Replayed the same ${revisionCitizens(count)}. Retests make no AI calls.`,
  removes: (count: number) => `This change removes ${count} ${count === 1 ? 'household' : 'households'} that could claim before.`,
  noLongerClaim: (names: string[]) => `${revisionNames(names)} can no longer claim.`,
  intended: 'This is intended',
  undo: 'Undo this change',
  intendedTitle: 'Record this as intended?',
  intendedBody: (name: string) => `The report will say you chose this: ${name} can no longer claim. We'll record the decision and the time.`,
  intendedConfirm: 'Record as intended',
  undoTitle: (name: string) => `Undo this change for ${name}?`,
  undoBody: (name: string, next: number) =>
    `We'll record that ${name} should still be able to claim, and version ${next} will need to put it right.`,
  undoConfirm: 'Undo this change',
  markedIntended: 'Marked as intended',
  askedToUndo: 'Asked to undo this change',
  countsLabel: 'What this retest found',
  fixed: transitionWords.fixed,
  stillBlocked: transitionWords.still_broken,
  sideEffects: 'Side effects of your change',
  newIssues: 'New issues',
  tableLabel: 'How each test citizen moved',
  citizen: 'Citizen',
  inVersion: (number: number) => `Version ${number}`,
  result: 'Result',
  showAll: (count: number) => `Show all ${count}`,
  showFewer: 'Show fewer',
  sameOutcome: (count: number) => `${count} more ${count === 1 ? 'test citizen' : 'test citizens'} kept the same outcome.`,
  /** The same line when no row is listed above it. */
  sameOutcomeAll: (count: number) => `${revisionCitizens(count)} kept the same outcome.`,
  changedHere: 'Changed in this retest',
  nothingChanged: (next: number) => `No test citizen's outcome changed. Check the new wording, then start version ${next}.`,
  issuesTitle: 'Issues this change touches',
  canClaimNow: (count: number) => {
    const who = revisionEveryone(count);
    return `${who.charAt(0).toUpperCase()}${who.slice(1)} can claim now.`;
  },
  blockedByIssue: (names: string[]) => `${revisionWho(names)} ${revisionIs(names)} blocked by this issue.`,
  stillUnknown: (names: string[]) => `The outcome is still unknown for ${revisionWho(names)}.`,
  nobodyBlocked: 'No test citizen is blocked by this issue now.',
  blockedElsewhere: (names: string[]) => `${revisionWho(names)} ${revisionIs(names)} blocked at another step.`,
  notCovered: (names: string[]) => `${revisionWho(names)} ${revisionIs(names)} not covered by this policy now.`,
  outcomeUnknown: (names: string[]) => `The outcome is unknown for ${revisionWho(names)}.`,
  notRetested: (names: string[]) => `${revisionWho(names)} ${names.length === 1 ? "hasn't" : "haven't"} been retested yet.`,
  readsClearly: (version: number, clauseId: string) => `Version ${version} reads clause ${clauseId} clearly.`,
  stillUnclear: (version: number, clauseId: string) => `Version ${version} still reads clause ${clauseId} as unclear.`,
  stillBlockedReason: 'Fix the clause for everyone blocked by this issue first.',
  stillUnknownReason: 'Reword the clause so their outcome is known first.',
  notRetestedReason: "Some test citizens in this issue haven't been retested yet.",
  stillUnclearReason: 'Reword the clause until it reads clearly first.',
  markFixed: 'Mark fixed',
  markTitle: (issueId: string) => `Mark ${issueId} fixed?`,
  markConfirm: (issueId: string) => `Mark ${issueId} fixed`,
  markBody: (version: number, names: string[]) =>
    `The retest of version ${version} shows ${revisionEveryone(names.length)} can now claim: ${revisionNames(names)}. We'll record the decision and the time in the report. If a later version blocks them again, the issue reopens.`,
  /** The evidence when nobody is blocked by the issue but some of its test citizens still can't claim; rest says why. */
  markBodyCleared: (version: number, rest: string) =>
    `The retest of version ${version} shows no test citizen is blocked by this issue.${rest ? ` ${rest}` : ''} We'll record the decision and the time in the report. If this issue comes back in a later version, it reopens.`,
  markBodyWording: (version: number, clauseId: string) =>
    `Version ${version} reads clause ${clauseId} clearly. We'll record the decision and the time in the report.`,
  markedFixed: (issueId: string) => `Marked ${issueId} as fixed`,
  needsRetest: (number: number) => `Version ${number} hasn't been retested yet.`,
  needsRetestBody: 'A retest replays the same test citizens on the new wording. It makes no AI calls.',
  retest: (number: number) => `Retest version ${number}`,
  replaying: (count: number, number: number) => `Replaying ${revisionCitizens(count)} on version ${number}`,
  retestFailed: (message: string) => `The retest stopped: ${revisionClip(message)}. Press Try again.`,
  tryAgain: shellWords.tryAgain,
  lookForNew: 'Look for new issues',
  lookUsesAi: 'Uses AI credit.',
  looking: 'Looking for new issues',
  lookFailed: (message: string) => `We couldn't look for new issues: ${revisionClip(message)}.`,
  lookNone: 'No new issues found.',
  lookFound: (count: number) => `Found ${count} new ${count === 1 ? 'issue' : 'issues'}. Open Issues to see ${count === 1 ? 'it' : 'them'}.`,
  lookStopped: 'Stopped looking. Nothing was added.',
  lookStopFailed: (message: string) => `We couldn't stop the search: ${revisionClip(message)}.`,
  stopLooking: { title: 'Stop looking for new issues?', body: 'Nothing is added if it stops before the AI answers.', confirmLabel: 'Stop looking', cancelLabel: 'Keep looking' },
} as const;

/** Said wherever a press sends a policy PDF to be read, since the reading is an AI call. */
const READING_USES_AI = 'Reading the PDF uses AI, so it adds to Spent so far.';

/** Accepted policy document extensions and MIME types for Home and Prepare file pickers. */
export const POLICY_ACCEPT =
  '.pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown';

// Home (Task 17): start a test from a policy document or the example, and reopen a past test.
export const homeWords = {
  start: 'Start a test',
  dropPrompt: 'Drop your policy document here (PDF, DOCX, TXT, or MD), or choose a file',
  wrongType: 'Choose a PDF, DOCX, TXT, or Markdown policy file.',
  uploading: (fileName: string) => `Uploading ${fileName}`,
  uploadFailed: "We couldn't upload this file. Check the app is running, then try again.",
  readingUsesAi: READING_USES_AI,
  openExample: 'Open the SKAS 2026 example',
  exampleNote: 'A finished example to look around in.',
  exampleFailed: "We couldn't open the example. Check the app is running, then try again.",
  yourTests: 'Your tests',
  /** The list header's count, as in "3 tests". */
  testCount: (count: number) => `${count} ${count === 1 ? 'test' : 'tests'}`,
  empty: 'Your tests will appear here.',
  listFailed: "We couldn't load your tests. Check the app is running, then try again.",
  /** A row's current step, read by screen readers as "Current step: Retest". */
  currentStep: 'Current step',
} as const;

/** Joins clause numbers in plain words for Prepare: "6", "6 and 10", "2, 6 and 10". */
function prepareClauseList(clauseIds: string[]): string {
  if (clauseIds.length < 2) return clauseIds.join('');
  return `${clauseIds.slice(0, -1).join(', ')} and ${clauseIds.at(-1)}`;
}

// Prepare (Task 17): the reading check bar, the PDF's pages, what the reader understood of each clause, its questions
// and Confirm. Chip marks: ✓ a rule, ○ no rule needed, ? needs your answer.
export const prepareWords = {
  clausesRead: (read: number, total: number) => `${read} of ${total} clauses read`,
  marks: { rule: 'Turned into a rule', no_rule: 'No rule needed', ask: 'Needs your answer' },
  /** A chip's name, as in "Clause 4: Needs your answer". */
  chip: (clauseId: string, mark: string) => `Clause ${clauseId}: ${mark}`,
  checkLabel: 'Reading check',
  questionsLeft: (count: number) => `${count} ${count === 1 ? 'question' : 'questions'} left`,
  /** The top bar's status line while questions are open. */
  questionsToAnswer: (count: number) => `${count} ${count === 1 ? 'question' : 'questions'} to answer`,
  confirm: 'Confirm this reading',
  answerFirst: (count: number) => (count === 1 ? 'Answer the last question first.' : `Answer the ${count} questions first.`),
  /** Confirm held while Clarify words are typed but not saved, as in "Save or clear your answer for clause 6 first." */
  saveFirst: (clauseIds: string[]) =>
    clauseIds.length === 1
      ? `Save or clear your answer for clause ${prepareClauseList(clauseIds)} first.`
      : `Save or clear your answers for clauses ${prepareClauseList(clauseIds)} first.`,
  /** Beside Confirm when an answer is Clarify or Not sure: Confirm then rewrites those clauses with AI. */
  confirmUsesAi: 'Confirming uses AI, so it adds to Spent so far.',
  /** Confirm's answer didn't arrive in time; the screen checks the project again for a while. */
  stillConfirming: 'Still confirming the reading…',
  confirmUnknown: "We couldn't tell whether the reading was confirmed. Check the app is running, then try again.",
  waitForReading: 'Wait for the reading to finish.',
  noPdfYet: 'Upload a policy document first.',
  reading: 'Reading the policy',
  /** The reading's progress. The API reads chunks of clauses at the same time, so only counts are certain. */
  readingCount: (total: number) => `Reading ${total} ${total === 1 ? 'clause' : 'clauses'}`,
  readCount: (read: number, total: number) => `Read ${read} of ${total} ${total === 1 ? 'clause' : 'clauses'}`,
  readSkipped: (read: number, total: number) => `Read ${read} of ${total} skipped ${total === 1 ? 'clause' : 'clauses'}`,
  readingUsesAi: READING_USES_AI,
  /** A failed reading, with the job's reason; its own full stop is dropped so the sentence reads once. */
  readingStopped: (message: string) => `The reading stopped: ${message.trim().replace(/[.!?]+$/, '')}.`,
  tryAgain: 'Try again',
  chooseAnother: 'Choose another file',
  empty: 'Start from Home by dropping a policy document.',
  nothingRead: 'Nothing has been read yet.',
  understood: 'What I understood',
  clauseCount: (count: number) => `${count} ${count === 1 ? 'clause' : 'clauses'}`,
  show: 'Show',
  all: 'All',
  questions: (count: number) => `Questions (${count})`,
  noQuestions: 'The reader asked no questions.',
  /** The reading panel's scrolling body, for keyboard users. */
  readingBody: 'Clauses as understood',
  fromDocument: 'From the document',
  fromAnswer: 'From your answer',
  policyPdf: 'Policy document',
  pageOf: (page: number, pages: number) => `Page ${page} of ${pages}`,
  pageText: (page: number) => `Text read from page ${page}`,
  previousPage: 'Previous page',
  nextPage: 'Next page',
  replacePdf: 'Replace the policy file',
  replaceTitle: 'Replace the policy document?',
  replaceBody: `The reading, your answers and every later step of this project are cleared. ${READING_USES_AI}`,
  confirmed: 'Reading confirmed',
  goToPopulation: 'Go to Population',
  leaveTitle: 'Leave without saving?',
  /** What a leave would lose, as in "Your answer for clause 6 isn't saved." */
  leaveBody: (clauseIds: string[]) =>
    clauseIds.length === 1
      ? `Your answer for clause ${prepareClauseList(clauseIds)} isn't saved.`
      : `Your answers for clauses ${prepareClauseList(clauseIds)} aren't saved.`,
  leave: 'Leave without saving',
} as const;

// One plain line per rule the reader found, on Prepare. Amounts use factValueWords.ringgit; household types use
// householdTypeWords.
export const ruleWords = {
  fields: { householdIncome: 'household income', age: 'age', eligibleChildren: 'eligible children' },
  limits: {
    '<': (value: string) => `under ${value}`,
    '<=': (value: string) => `${value} or less`,
    '>': (value: string) => `over ${value}`,
    '>=': (value: string) => `${value} or more`,
    '==': (value: string) => `exactly ${value}`,
  },
  householdIs: (types: string) => `household is ${types}`,
  or: 'or',
  whoQualifies: (category: string, conditions: string) => `Who qualifies (${category}): ${conditions}.`,
  onList: 'Only people on the recipient list can claim.',
  appeal: { yes: 'An appeal is allowed.', no: 'No appeal.', unknown: 'Whether an appeal is allowed is unknown.' },
  step: (order: number, name: string, channels: string) => `Step ${order}, ${name}: ${channels}.`,
  channels: { app: 'in the app', counter: 'at a counter', phone: 'by phone', agent: 'through a helper' },
  proxy: {
    yes: 'Someone else may do it for them.',
    no: 'No one may do it for them.',
    unknown: 'Whether someone else may do it for them is unknown.',
  },
  deadline: (name: string, late: string) => `Deadline for ${name}: ${late}`,
  late: { excluded: 'late means not covered by this policy.', unknown: 'what happens when late is unknown.' },
} as const;

// Population (Task 18): choosing who to test, from official DOSM figures for chosen places or the officer's own CSV list.

/** Writes a whole number with thousands separators, as in 1240 → "1,240". */
function populationCount(count: number): string {
  return count.toLocaleString('en-GB');
}

/** Picks "1 row" or "1,240 rows". */
function populationRows(count: number): string {
  return `${populationCount(count)} ${count === 1 ? 'row' : 'rows'}`;
}

/** Friendly English names for OpenDOSM state data catalogues used by dynamic policy indicators. */
const INDICATOR_SOURCE_NAMES: Record<string, string> = {
  hies_state: 'DOSM household income & expenditure',
  hh_poverty_state: 'DOSM household poverty',
  population_state: 'DOSM population',
  cpi_state_inflation: 'DOSM consumer price index',
  lfs_state_sex: 'DOSM labour force survey',
  completion_school_state: 'DOSM school completion',
  hospital_beds: 'DOSM hospital beds',
  healthcare_staff: 'DOSM healthcare staff',
  gdp_state_real_supply: 'DOSM state GDP',
};

export const populationWords = {
  /** The top bar's status line and the locked panel's heading. */
  heading: 'Choose who to test',
  locked: 'Confirm the reading to unlock.',
  goToPrepare: 'Go to Prepare',
  modeGroup: 'Who to test',
  publicData: 'Public data',
  publicDataLine: 'Test against official DOSM statistics for the places you choose.',
  ownList: 'Our own list',
  ownListLine: "Upload your organisation's list as a CSV. Rows stay on this computer.",
  switchToOwnList: 'Switch to Our own list',
  switchToPublic: 'Switch to Public data',
  /** Asked before leaving Public data with places chosen, as in "Your 3 chosen places are cleared." */
  placesCleared: (count: number) => (count === 1 ? 'Your 1 chosen place is cleared.' : `Your ${populationCount(count)} chosen places are cleared.`),
  /** Asked before leaving Our own list with a file loaded. The list stays saved until places are saved at Start testing,
   * and the stored rows stay until another file is uploaded. */
  listSetAside: (fileName: string) =>
    `The places you choose replace ${fileName} for the next test. The file stays on this computer until you upload another.`,

  // Places and their official figures
  places: 'Places',
  mapLabel: 'Places in Malaysia',
  westGroup: 'West: Peninsular Malaysia',
  eastGroup: 'East: Sabah, Sarawak and Labuan',
  wholeMalaysia: 'Whole Malaysia',
  west: 'West',
  east: 'East',
  clear: 'Clear',
  placesSelected: (count: number) => `${populationCount(count)} ${count === 1 ? 'place' : 'places'} selected. Citizens: decided automatically.`,
  noPlaces: 'No places selected. Choose places on the map, or press Whole Malaysia.',
  officialFigures: 'Official figures',
  pointAtPlace: 'Point at a place to see its official figures.',
  loadingFigures: (place: string) => `Loading figures for ${place}`,
  figuresFailed: (place: string) => `We couldn't load figures for ${place}. Press Try again.`,
  households: 'Households',
  householdCount: (count: number) => `${populationCount(count)} households`,
  incomeLabel: 'Household income',
  /** The policy's income line, "under RM4,670" for < and "RM4,670 or less" for <=. */
  incomeLimit: (amount: string, op: '<' | '<=') => (op === '<' ? `under ${amount}` : `${amount} or less`),
  /** The share under the line in tenths, as in "About 4 in 10 households here earn under RM4,670 a month". */
  incomeShare: (tenths: number, limit: string) => {
    if (tenths <= 0) return `Fewer than 1 in 10 households here earn ${limit} a month`;
    if (tenths >= 10) return `Almost all households here earn ${limit} a month`;
    return `About ${tenths} in 10 households here earn ${limit} a month`;
  },
  /** The estimate's range, as in "41% to 42% of households, or 269,083 to 275,646 households". */
  shareRange: (lowerPct: number, upperPct: number, households: { lower: number; upper: number } | null) => {
    const share = lowerPct === upperPct ? `${lowerPct}%` : `${lowerPct}% to ${upperPct}%`;
    if (!households) return `${share} of households`;
    const count = households.lower === households.upper ? populationCount(households.lower) : `${populationCount(households.lower)} to ${populationCount(households.upper)}`;
    return `${share} of households, or ${count} households`;
  },
  internetAccess: 'Internet access',
  internetShare: (percent: number) => `${percent}% of households`,
  noFigure: 'No figure in the data',
  /** Heads the evidence's unknown lines, which come with the figures from @civic/core (EVIDENCE_UNKNOWNS). */
  whatWeDontKnow: "What we don't know",
  /** DOSM's data catalogues, named in plain words; the link keeps the full address. */
  sourceNames: {
    income: 'DOSM household income survey',
    households: 'DOSM household profile',
    internet: 'DOSM household internet access',
  },
  policyIndicators: 'Related state context',
  indicatorSourceName: (sourceUrl: string) => {
    const id = sourceUrl.split('/').filter(Boolean).at(-1) ?? '';
    return INDICATOR_SOURCE_NAMES[id] ?? (id ? `DOSM ${id}` : 'OpenDOSM');
  },

  // Our own list
  yourList: 'Your list',
  dropPrompt: 'Drop your list here as a CSV, or choose a file',
  notCsv: "We couldn't read this file as a CSV. Save it as CSV and upload it again.",
  uploading: (fileName: string) => `Uploading ${fileName}`,
  replaceList: 'Replace the list',
  replaceTitle: (fileName: string) => `Replace ${fileName}?`,
  /** What replacing removes; the row count is known only once the list has been checked. */
  replaceBody: (rows: number | null) =>
    rows === null ? 'Its rows and your column mapping are removed from this computer.' : `Its ${populationRows(rows)} and your column mapping are removed from this computer.`,
  mappingLabel: 'What each column holds',
  columnHeader: 'Column',
  samplesHeader: 'Sample values',
  factHeader: 'What it holds',
  notUsed: 'Not used',
  /** Shown over a list saved earlier, whose sample rows were not kept. */
  samplesGone: 'Sample values show only right after an upload.',
  savedRows: (rows: number) => `${populationRows(rows)} saved for this project.`,

  // Quality check
  qualityCheck: 'Quality check',
  qualityEmpty: 'Upload a list to check its rows.',
  pickIncome: 'Pick the column that holds household income.',
  checking: (rows: number | null) => (rows === null ? 'Checking the rows' : `Checking ${populationRows(rows)}`),
  /** The quality summary, as in "1,240 rows. 12 rows can't be used". */
  qualityLine: (rows: number, rejected: number) =>
    rejected === 0 ? `${populationRows(rows)}. All of them can be used` : `${populationRows(rows)}. ${populationRows(rejected)} can't be used`,
  acceptedLine: (accepted: number) => `${populationRows(accepted)} become test citizens.`,
  whichRows: 'Which rows, and why',
  rejectedRow: (row: number, reason: string) => `Row ${populationCount(row)}: ${reason}`,
  useList: 'Use this list',
  listInUse: 'This list is in use.',
  noneUsable: 'None of these rows can be used. Check what each column holds.',
  waitForCheck: 'Wait for the check to finish.',
  waitForUpload: 'Wait for the upload to finish.',
  uploadFirst: 'Upload your list first.',
  choosePlaceFirst: 'Choose a place first.',
  useListFirst: 'Press Use this list first.',

  // Start testing
  startTesting: 'Start testing',
  /** Beside Start testing: a run spends AI credit, and its cost shows in the top bar's spend pill. */
  usesAi: 'Uses AI credit.',
  starting: 'Starting the test',
  /** Asked before a run that replaces the last run's test citizens; the officer's own additions are kept. */
  replaceSuite: 'This replaces the test citizens from the last run. Citizens you added stay.',
} as const;

// Tested citizens browser & citizen detail additions (Item 21).
export const citizenBrowserWords = {
  heading: 'Tested citizens',
  outcomeFilterLabel: 'Filter by outcome',
  allOutcomes: 'All outcomes',
  stateFilterLabel: 'Filter by state',
  allStates: 'All states',
  clearFilters: 'Clear filters',
  showingRange: (start: number, end: number, total: number) =>
    `Showing ${start}–${end} of ${total} ${total === 1 ? 'citizen' : 'citizens'}`,
  pageOf: (page: number, pages: number) => `Page ${page} of ${pages}`,
  previous: 'Previous',
  next: 'Next',
  noMatch: 'No citizens match these filters.',
  livedContext: 'Lived context',
  simulationBarriers: 'Practical & procedural barriers noted by AI',
  unclearClause: 'Unclear clause note',
} as const;

/** Formats a signed integer household delta, e.g. "+12,400" or "-8,100" or "0". */
function signedHouseholds(delta: number): string {
  const rounded = Math.round(delta);
  const abs = Math.abs(rounded).toLocaleString('en-GB');
  if (rounded > 0) return `+${abs}`;
  if (rounded < 0) return `-${abs}`;
  return '0';
}

/** Formats a signed percentage-point delta, e.g. "+4.2 pp" or "-1.5 pp". */
function signedPp(delta: number): string {
  const rounded = Number(delta.toFixed(1));
  const abs = Math.abs(rounded).toFixed(1);
  if (rounded > 0) return `+${abs} pp`;
  if (rounded < 0) return `-${abs} pp`;
  return '0.0 pp';
}

// Weighted population impact card (Item 21 & Item 22).
export const populationImpactWords = {
  heading: 'Weighted population impact',
  subtitle: 'Estimated Malaysian households, OpenDOSM weighted',
  microsimSubtitle: 'Estimated Malaysian households · statistical microsimulation (separate from the 100 AI-simulated citizen journeys)',
  sampleBadge: (sampleSize: number, totalHouseholds: number, dataYear: number) =>
    `${sampleSize.toLocaleString('en-GB')} citizens · weighted to ${totalHouseholds.toLocaleString('en-GB')} Malaysian households · DOSM ${dataYear}`,
  microsimSampleBadge: (sampleSize: number, totalHouseholds: number, dataYear: number) =>
    `${sampleSize.toLocaleString('en-GB')} OpenDOSM synthetic profiles · weighted to ${totalHouseholds.toLocaleString('en-GB')} Malaysian households · DOSM ${dataYear}`,
  microsimCaveat: (sampleSize: number) =>
    `Population estimates are modelled from ${sampleSize.toLocaleString('en-GB')} OpenDOSM synthetic profiles and are conditional on the synthetic population model.`,
  eligible: 'Eligible (Can claim)',
  blocked: 'Blocked',
  notCovered: 'Not covered',
  unclear: 'Unclear',
  households: (count: number) => `${Math.round(count).toLocaleString('en-GB')} households`,
  vulnerableGroups: 'Vulnerable groups',
  byState: 'By state',
  beforeAfterTitle: (fromVersion: number, toVersion: number) =>
    `Change from version ${fromVersion} to version ${toVersion}`,
  eligibleDelta: (householdsDelta: number, pctDelta: number) =>
    `${signedHouseholds(householdsDelta)} eligible households (${signedPp(pctDelta)})`,
  blockedDelta: (householdsDelta: number, pctDelta: number) =>
    `${signedHouseholds(householdsDelta)} blocked households (${signedPp(pctDelta)})`,
  groupColumn: 'Group',
  stateColumn: 'State',
  projectedHouseholds: 'Projected households',
} as const;

/** The sign-in page: what Civic Zero does, what signing in does, and the AWS services and data it is built on. */
export const loginWords = {
  product: 'Civic Zero',
  tagline: 'Policy testing for Malaysian aid programmes',
  title: 'Test a policy on people before it takes effect',
  lead: 'Upload a draft aid policy and see, with evidence, who it leaves without a way to claim, before anyone is turned away.',
  stepsLabel: 'How it works',
  steps: [
    { name: 'Read', body: 'AI reads each clause of your PDF. You check and confirm the reading.' },
    { name: 'Test', body: 'Test citizens grounded in official DOSM data walk through every rule. Code decides each outcome, never the AI.' },
    { name: 'Fix', body: 'Revise a clause and replay the same citizens to see who it helps and who it hurts.' },
  ],
  panelTitle: 'Sign in',
  panelBody: 'Open your private workspace with your officer account.',
  signIn: 'Sign in to your workspace',
  signInNote: 'You continue to the secure sign-in page run by Amazon Cognito, where you can also create an account.',
  loading: 'Checking your sign-in…',
  errorTitle: "We couldn't reach the sign-in service.",
  errorBody: 'Check your connection, then try again.',
  retry: 'Try again',
  privacy: 'Each workspace is private to its account. Rows from an uploaded list are never sent to the AI.',
  builtWith: 'Built on AWS',
  services: ['Amazon Bedrock', 'Amazon Cognito', 'AWS Lambda', 'Amazon API Gateway', 'Amazon DynamoDB', 'Amazon S3', 'Amazon CloudFront'],
  models: 'AI on Amazon Bedrock: Claude Sonnet 4.6, Claude Haiku 4.5 and Amazon Nova 2 Lite',
  data: 'Data: OpenDOSM, Department of Statistics Malaysia',
} as const;
