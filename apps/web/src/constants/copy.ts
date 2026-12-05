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
  /** The list header: "5 issues", or "2 of 5 issues" while filters hide some. */
  listCount: (shown: number, total: number) =>
    `${shown === total ? '' : `${shown} of `}${total} ${total === 1 ? 'issue' : 'issues'}`,
  /** The top bar's status line: the issues still open in the latest confirmed version, as in "5 issues in version 1". */
  statusLine: (open: number, version: number) => `${open} ${open === 1 ? 'issue' : 'issues'} in version ${version}`,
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
  stopBody: (covered: number | undefined) =>
    covered === undefined
      ? 'The situations tested so far are kept, and you can resume later.'
      : `The ${covered} situations tested so far are kept, and you can resume later.`,
  stopConfirm: 'Stop the test',
  stopFailed: (message: string) => `We couldn't stop the test: ${message}`,
  seeIssues: 'See issues',
  resume: 'Resume',
  resumeNote: 'Resume starts a new test run. It uses AI, so it adds to Spent so far.',
} as const;

// Home (Task 17): start a test from a policy PDF or the example, and reopen a past test.
export const homeWords = {
  start: 'Start a test',
  dropPrompt: 'Drop a policy PDF here, or choose a file',
  wrongType: 'Only PDF files can be tested for now.',
  uploading: (fileName: string) => `Uploading ${fileName}`,
  uploadFailed: "We couldn't upload this file. Check the app is running, then try again.",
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
  waitForReading: 'Wait for the reading to finish.',
  noPdfYet: 'Upload a policy PDF first.',
  reading: 'Reading the policy',
  readingRange: (from: number, to: number) => `Reading clauses ${from} to ${to}`,
  /** A failed reading, with the job's reason; its own full stop is dropped so the sentence reads once. */
  readingStopped: (message: string) => `The reading stopped: ${message.trim().replace(/[.!?]+$/, '')}.`,
  tryAgain: 'Try again',
  chooseAnother: 'Choose another file',
  empty: 'Start from Home by dropping a policy PDF.',
  nothingRead: 'Nothing has been read yet.',
  understood: 'What I understood',
  clauseCount: (count: number) => `${count} ${count === 1 ? 'clause' : 'clauses'}`,
  show: 'Show',
  all: 'All',
  questions: (count: number) => `Questions (${count})`,
  fromDocument: 'From the document',
  fromAnswer: 'From your answer',
  policyPdf: 'Policy PDF',
  pageOf: (page: number, pages: number) => `Page ${page} of ${pages}`,
  pageText: (page: number) => `Text read from page ${page}`,
  previousPage: 'Previous page',
  nextPage: 'Next page',
  replacePdf: 'Replace the PDF',
  replaceTitle: 'Replace the policy PDF?',
  replaceBody: 'The reading, your answers and every later step of this project are cleared.',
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
