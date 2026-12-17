import type {
  ChangeIntent, Citizenship, Fact, HouseholdType, IssueStatus, Outcome, PolicyDomain, ReportLanguage, Severity, StateCode, TransitionKind,
} from '@civic/core';

// The UI word table: the only names the screens use for core's keys (build plan, Section 1).
// Plain English, sentence case, active voice. A screen looks a word up here instead of showing a key or
// writing its own, so one idea has one word everywhere.

/** The seven steps, always shown in this order. */
export const stepOrder = ['prepare', 'population', 'test', 'issues', 'refine', 'retest', 'report'] as const;
export type StepKey = (typeof stepOrder)[number];
export type StepState = 'done' | 'current' | 'ready' | 'locked';

export const stepNames: Record<StepKey, string> = {
  prepare: 'Prepare', population: 'Population', test: 'Test', issues: 'Issues', refine: 'Refine', retest: 'Results', report: 'Report',
};

// What unlocks a locked step, shown as the step's tooltip (and read to screen readers) beside its compact "Locked"
// status. Prepare comes first, so nothing ever locks it.
export const stepUnlockLines: Record<Exclude<StepKey, 'prepare'>, string> = {
  population: 'Confirm the reading to unlock',
  test: 'Choose who to test to unlock',
  issues: 'Run a test to unlock',
  refine: 'Find an issue to unlock',
  retest: 'Change a clause to unlock',
  report: 'Run a test to unlock',
};

export const stepStateWords: Record<StepState, string> = {
  done: 'Done', current: 'Active', ready: 'Ready', locked: 'Locked',
};

/** A locked step's tooltip, as in "Locked. Run a test to unlock". */
export const stepLockedHint = (unlockLine: string) => `${stepStateWords.locked}. ${unlockLine}`;

/** The rail on Home, where no policy check is open: the seven steps as a quiet preview, none of them "Active". */
export const stepPreviewWords = {
  lead: 'Every policy check follows these steps.',
  /** The line under a step's name in the preview, as in "Step 3". */
  stepNumber: (step: number) => `Step ${step}`,
} as const;

// The shell every screen shares: the step rail, the top bar and its pills, and the project's loading states.
export const shellWords = {
  appName: 'Civic Zero',
  steps: 'Steps',
  noProjectOpen: 'No policy check open',
  signedIn: 'Signed in',
  yourAccount: 'Your account',
  signOut: 'Sign out',
  home: 'Home',
  stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
  /** The top bar's chip names the newest version, which a step looking at an earlier one may not be showing. */
  policyVersion: 'Latest version',
  notConfirmed: 'not confirmed',
  /** The chip's hover text and description, so "Latest version 2" beside a step's "Tested on version 1" makes sense. */
  policyVersionHint: 'The newest version of this policy. A step that shows an earlier version names it beside the step title.',
  noPolicyYet: 'No policy yet',
  comingNext: 'This screen is coming next.',
  openingProject: 'Opening the policy check',
  projectFailed: "We couldn't open this policy check.",
  tryAgain: 'Try again',
  backToTests: 'Go back to your policy checks',
  /** The global workspace rail on the Dashboard and Policy Selection, and the way back to it from a policy check. */
  workspaceNav: 'Workspace',
  dashboard: 'Dashboard',
  newCheck: 'New Policy Check',
  backToWorkspace: 'Back to Workspace',
  /** Names the policy check open in the assessment rail, for screen readers. */
  openCheck: 'Open policy check',
  /** A locked step's way to the step that unlocks it, as in "Go to Population". */
  goToStep: (step: string) => `Go to ${step}`,
  /** The browser tab inside a policy check, as in "Issues · SKAS 2026 · Civic Zero". */
  tabTitle: (step: string, check: string | null) => [step, check, 'Civic Zero'].filter(Boolean).join(' · '),
} as const;

// What a screen shows when the live link to a running job breaks, for example because the server stopped.
export const jobWords = {
  connectionLost: 'Lost touch with Civic Zero, so this job stopped updating. Check your connection, then reload the page.',
  /** A job's failure line when the job failed without saying why. */
  stoppedEarly: 'The job stopped before it finished.',
} as const;

// Outcomes. Excluded is never "ineligible": the policy simply does not cover that person.
export const outcomeWords: Record<Outcome, string> = {
  route_open: 'Can claim', blocked: 'Blocked', excluded: 'Not covered by this policy', unknown: 'Unclear',
};

/** The outcome words the API writes into report tables, which still say "Unknown"; a screen reads them back to an
 * outcome with these, then shows outcomeWords, so every step says "Unclear". */
export const apiOutcomeWords: Record<Outcome, string> = {
  route_open: 'Can claim', blocked: 'Blocked', excluded: 'Not covered by this policy', unknown: 'Unknown',
};

export const severityWords: Record<Severity, string> = { critical: 'Critical', medium: 'Medium', low: 'Low' };

export type FactSource = Fact['source'];
export const factSourceWords: Record<FactSource, string> = {
  data: 'From data', assumed: 'Assumed for this test', unknown: 'Unknown',
};

// How a citizen moved in a retest. Core's catch-all unchanged_other has no single word: the report splits it into
// "No change" (the same outcome) and "Other change" (such as Unknown to Blocked), so a screen does the same.
// "Fixed" is kept for issues; a test citizen who was blocked and can claim after the change "Can claim now".
export const transitionWords: Record<Exclude<TransitionKind, 'unchanged_other'>, string> = {
  fixed: 'Can claim now',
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
  network: "Can't reach Civic Zero right now. Check your connection, then try again.",
  serverError: 'The server ran into a problem and sent no details. Try again.',
  badResponse: "Couldn't read the server's answer. Try again.",
  unsendable: "Couldn't send this, because the app couldn't package it. Reload the page and try again.",
  /** A 429 from the API: the usage limit is reached. Plain words only, never AI spend or cost. */
  budget: 'Civic Zero has reached its usage limit for now. Try again later.',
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

export const citizenshipWords: Record<Citizenship, string> = { citizen: 'Malaysian citizen', non_citizen: 'Not a citizen' };

export const stateNames: Record<StateCode, string> = {
  JHR: 'Johor', KDH: 'Kedah', KTN: 'Kelantan', MLK: 'Melaka', NSN: 'Negeri Sembilan', PHG: 'Pahang', PRK: 'Perak',
  PLS: 'Perlis', PNG: 'Pulau Pinang', SGR: 'Selangor', TRG: 'Terengganu', KUL: 'Kuala Lumpur', PJY: 'Putrajaya',
  SBH: 'Sabah', SWK: 'Sarawak', LBN: 'Labuan',
};

// The shared screen kit (components/). Screens pass their own specific words as props; these are the fixed labels and
// the defaults the kit falls back on.

/** The bar pinned to the foot of every step that holds its way back and its next step. */
export const actionBarWords = { label: 'Next step' } as const;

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

/** Shown under the Ask AI question box, once on each screen that shows AI wording, and beside a simulated citizen. */
export const aiNoticeWords = {
  notice: 'Answers are written by AI and may be wrong. Check the clause in the original policy.',
  simulation: 'This story and its barriers are written by AI and may be wrong. The rules engine decides who is covered.',
  /** The notice above the impact report when it is in Bahasa Malaysia: the same words as notice. */
  noticeMs: 'Jawapan ditulis oleh AI dan mungkin salah. Semak fasal dalam dasar asal.',
} as const;

/** One set of words in another language: the same keys, each a string or a function giving one. */
export type WordsLike<T> = { readonly [K in keyof T]: T[K] extends (...args: infer A) => string ? (...args: A) => string : string };

/** The impact report's languages by name, each written in its own language, for the Report step's language switch. */
export const reportLanguageNames: Record<ReportLanguage, string> = { en: 'English', ms: 'Bahasa Malaysia' };

// The Report step (Task 22): the A4 impact report, its AI-written summary, and saving it as a PDF.
export const reportWords = {
  contents: 'Contents',
  sectionCount: (count: number) => `${count} ${count === 1 ? 'section' : 'sections'}`,
  contentsLabel: 'Report contents',
  /** Said only to screen readers beside the pencil on an AI-written section in the contents. */
  writtenByAi: 'Written by AI',
  /** Printed under each AI-written section. */
  aiPrintLine: 'Written by AI from the verified results in this report. AI wording may be wrong — check against the original policy.',
  /** Printed under an AI-written section whose results changed after it was written. */
  staleOnPaper: 'Out of date: the results changed after this summary was written.',
  sheetTitle: (projectName: string) => `Impact report for ${projectName}`,
  /** The sheet's title before the project's name is known. */
  untitledSheet: stepNames.report,
  sheetLabel: 'Report sheet',
  preview: 'A4 preview',
  summaryWritten: 'Summary written',
  locked: 'Run a test to unlock.',
  notWritten: "The summary isn't written yet. Press Write the summary.",
  /** The empty summary on paper, where there is nothing to press. */
  notWrittenOnPaper: "The summary isn't written yet.",
  writeSummary: 'Write the summary',
  writing: 'Writing the summary from the verified results',
  written: 'The summary is written.',
  waitForSummary: 'Wait for the summary to finish.',
  writeFailed: (message: string) => `We couldn't write the summary: ${message}. The rest of the report is ready to save.`,
  stale: 'The summary is out of date: the results changed after it was written. Press Write the summary to write it again.',
  writeAgainTitle: 'Write the summary again?',
  writeAgainBody: 'The current summary and recommendations are replaced.',
  writeAgain: 'Write it again',
  savePdf: 'Save as PDF',
  loadFailed: "We couldn't load the report.",
  /** The name of the language switch above the sheet. */
  languageLabel: 'Report language',
  /** The live loader while the AI writes the summary: its title, badge and three steps. */
  writingTitle: 'Writing executive summary',
  writingBadge: 'AI reasoning',
  stepAnalyse: 'Analysing verified test results & microsimulation',
  stepDraft: 'Drafting plain-English executive summary',
  stepUpdate: 'Updating report',
  /** The label on the frame around AI-written text. */
  aiLabel: words.suggestedByAi,
} as const;
export type ReportWords = WordsLike<typeof reportWords>;

// The Report step in Bahasa Malaysia: the same keys as reportWords, in formal Malaysian government Bahasa Malaysia.
// The report's sections come from the API in English; constants/reportTextMs.ts puts their fixed words in Bahasa Malaysia.
export const reportWordsMs: ReportWords = {
  contents: 'Kandungan',
  sectionCount: (count: number) => `${count} bahagian`,
  contentsLabel: 'Kandungan laporan',
  writtenByAi: 'Ditulis oleh AI',
  aiPrintLine: 'Ditulis oleh AI berdasarkan keputusan yang disahkan dalam laporan ini. Kata-kata AI mungkin salah — semak dengan dasar asal.',
  staleOnPaper: 'Tidak terkini: keputusan telah berubah selepas ringkasan ini ditulis.',
  sheetTitle: (projectName: string) => `Laporan Impak Dasar: ${projectName}`,
  untitledSheet: 'Laporan Impak Dasar',
  sheetLabel: 'Helaian laporan',
  preview: 'Pratonton A4',
  summaryWritten: 'Ringkasan ditulis',
  locked: 'Jalankan ujian untuk membuka laporan.',
  notWritten: 'Ringkasan belum ditulis. Tekan Tulis ringkasan.',
  notWrittenOnPaper: 'Ringkasan belum ditulis.',
  writeSummary: 'Tulis ringkasan',
  writing: 'Ringkasan sedang ditulis berdasarkan keputusan yang disahkan',
  written: 'Ringkasan telah ditulis.',
  waitForSummary: 'Tunggu sehingga ringkasan siap.',
  writeFailed: (message: string) => `Ringkasan tidak dapat ditulis: ${message}. Bahagian lain laporan sedia untuk disimpan.`,
  stale: 'Ringkasan tidak terkini: keputusan telah berubah selepas ia ditulis. Tekan Tulis ringkasan untuk menulisnya semula.',
  writeAgainTitle: 'Tulis semula ringkasan?',
  writeAgainBody: 'Ringkasan dan cadangan semasa akan digantikan.',
  writeAgain: 'Tulis semula',
  savePdf: 'Simpan sebagai PDF',
  loadFailed: 'Laporan tidak dapat dimuatkan.',
  languageLabel: 'Bahasa laporan',
  writingTitle: 'Menulis ringkasan eksekutif',
  writingBadge: 'Penaakulan AI',
  stepAnalyse: 'Menganalisis keputusan ujian yang disahkan dan mikrosimulasi',
  stepDraft: 'Merangka ringkasan eksekutif dalam Bahasa Malaysia',
  stepUpdate: 'Mengemas kini laporan',
  aiLabel: 'Dicadangkan oleh AI',
};

/** The outcome words on the Bahasa Malaysia report, in place of outcomeWords. */
export const outcomeWordsMs: Record<Outcome, string> = {
  route_open: 'Boleh menuntut', blocked: 'Disekat', excluded: 'Tidak diliputi oleh dasar ini', unknown: 'Tidak pasti',
};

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

/** One plain line under an issue's type, tying it back to the reading the officer confirmed in Prepare. */
export const issueTypeHelp: Record<'confirmed' | 'judgement', (clauseId: string) => string> = {
  confirmed: (clauseId) => `Your confirmed reading of clause ${clauseId} in Prepare blocks these citizens.`,
  judgement: () => 'The policy wording is unclear, so the AI made a call for you to review.',
};

export const issuesWords = {
  /** The page title of step 4; the rail keeps the step name "Issues". */
  pageTitle: 'Policy issues',
  /** The empty state, kept as one sentence: it is matched whole. */
  empty: 'No issues found in what we tested. Check What we did not test before you rely on this.',
  openUntested: 'Open What we did not test',
  loadFailed: "We couldn't load the issues. Reload the page to try again.",
  /** The step's Locked state, before any test has run. */
  locked: 'Run a test to unlock.',
  /** The one-line overview above the list, as in "7 issues · 2 critical · 3 need your judgement". */
  overview: (total: number, critical: number, judgement: number) =>
    `${total} ${total === 1 ? 'issue' : 'issues'} · ${critical} critical · ${judgement} ${judgement === 1 ? 'needs' : 'need'} your judgement`,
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
  judgementNote: "This is the AI's view. Rules couldn't decide this case, and the AI may be wrong — check the original clause.",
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
  askHint: 'The AI answers from this clause and these test citizens.',
  writeQuestion: 'Write a question first.',
  questionTooLong: (length: number, max: number) =>
    `This question is too long: ${length.toLocaleString('en-GB')} characters. Shorten it to ${max.toLocaleString('en-GB')} or fewer.`,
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
  /** The detailed lens, named the same everywhere: "100 simulated citizens (detailed journeys)". */
  citizensLens: (count: number) => `${count.toLocaleString('en-GB')} simulated ${count === 1 ? words.citizen : words.citizens} (detailed journeys)`,
  /** The statistical lens, named the same everywhere: "10,000 households (statistical estimate)". */
  householdsLens: (count: number) => `${count.toLocaleString('en-GB')} ${count === 1 ? 'household' : 'households'} (statistical estimate)`,
  /** Defines a situation once, under the Situation Map's title. */
  situationsDefined: 'Each box is an income level × how people can access the service.',
  issues: (confirmed: number, judgement: number) =>
    `Issues: ${confirmed} confirmed, ${judgement} ${judgement === 1 ? 'needs' : 'need'} your judgement`,
  activity: 'Activity',
  feedEmpty: 'Nothing tested yet. Go to Population and press Start simulation.',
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
  resumeNote: 'Resume runs the rest of the test as a new run.',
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
  /** The page title of step 5; the rail keeps the step name "Refine". */
  pageTitle: 'Review proposed amendments',
  locked: `${stepUnlockLines.refine}.`,
  noIssue: 'No issue chosen. Open an issue and press Suggest a fix.',
  openIssues: 'Open Issues',
  loadFailed: (message: string) => `We couldn't open this issue: ${revisionClip(message)}. Reload the page to try again.`,
  noClause: 'This clause is no longer in the policy, so there is nothing to change.',
  statusLine: (clauseId: string, issueId: string) => `Changing clause ${clauseId} for ${issueId}`,
  /** The choice shown when the address asked for another issue while a version still waits for its retest. */
  heldTitle: (version: number, heldIssue: string) => `Version ${version} (for ${heldIssue}) hasn't been retested yet.`,
  heldBody: (version: number, asked: string) =>
    `${asked} can be changed once version ${version} is retested. Review and retest version ${version} now, or go back to ${asked} and look at it first.`,
  heldReview: (version: number) => `Review and retest version ${version}`,
  heldBack: (asked: string) => `Go back to ${asked}`,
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
  suggestRunning: 'A suggestion is being written.',
  suggesting: (clauseId: string) => `Writing a suggestion for clause ${clauseId}`,
  suggestFailed: (message: string) => `We couldn't get a suggestion: ${revisionClip(message)}. Write your own wording, or try again.`,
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
  create: (number: number) => `Save as version ${number} and retest`,
  createHeld: 'Change the wording and pick what it should do.',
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
} as const;

/** Retest: how every test citizen moved between two versions, the officer's calls on side effects, and Mark fixed. */
export const retestWords = {
  /** The page title of step 6; the rail keeps the step name "Results". */
  pageTitle: 'Policy improvement results',
  locked: `${stepUnlockLines.retest}.`,
  statusLine: (clauseIds: string[]) => `${clauseIds.length === 1 ? 'Clause' : 'Clauses'} ${revisionNames(clauseIds)} changed`,
  /** The top bar's line naming the version this page retested, so "Latest version 3" in the chip (an unconfirmed draft)
   * never reads as the version shown: "Retest of version 2 · clauses 3, 4 and 5 changed". */
  statusLineOf: (version: number, clauseIds: string[]) =>
    `Retest of version ${version} · ${clauseIds.length === 1 ? 'clause' : 'clauses'} ${revisionNames(clauseIds)} changed`,
  /** Under the headline when a newer version exists that this retest does not cover yet. */
  newerVersionNote: (version: number, latest: number) =>
    `These are the results for version ${version}. Version ${latest} is in Refine and hasn't been retested yet.`,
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
  goToReport: 'Go to Report',
  verdictLabel: 'What this version did',
  resultsTitle: (number: number) => `Retest of version ${number}`,
  /** Counts test citizens, never households: a retest replays test citizens. */
  removes: (count: number) => `This change affects ${revisionCitizens(count)} who could claim before.`,
  noLongerClaim: (names: string[]) => `${revisionNames(names)} can no longer claim.`,
  intended: 'This is intended',
  undo: 'Fix this in the next version',
  intendedTitle: 'Record this as intended?',
  intendedBody: (name: string) => `The report will say you chose this: ${name} can no longer claim. We'll record the decision and the time.`,
  intendedConfirm: 'Record as intended',
  undoTitle: (name: string) => `Fix this for ${name} in the next version?`,
  undoBody: (name: string, next: number) =>
    `We'll record that ${name} should still be able to claim, and version ${next} will need to put it right.`,
  undoConfirm: 'Fix this in the next version',
  markedIntended: 'Marked as intended',
  askedToUndo: 'To be fixed in the next version',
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
  stillUnknown: (names: string[]) => `The outcome is still unclear for ${revisionWho(names)}.`,
  nobodyBlocked: 'No test citizen is blocked by this issue now.',
  blockedElsewhere: (names: string[]) => `${revisionWho(names)} ${revisionIs(names)} blocked at another step.`,
  notCovered: (names: string[]) => `${revisionWho(names)} ${revisionIs(names)} not covered by this policy now.`,
  outcomeUnknown: (names: string[]) => `The outcome is unclear for ${revisionWho(names)}.`,
  notRetested: (names: string[]) => `${revisionWho(names)} ${names.length === 1 ? "hasn't" : "haven't"} been retested yet.`,
  readsClearly: (version: number, clauseId: string) => `Version ${version} reads clause ${clauseId} clearly.`,
  stillUnclear: (version: number, clauseId: string) => `Version ${version} still reads clause ${clauseId} as unclear.`,
  stillBlockedReason: 'Fix the clause for everyone blocked by this issue first.',
  stillUnknownReason: 'Reword the clause so their outcome is clear first.',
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
  retest: (number: number) => `Retest version ${number}`,
  replaying: (count: number, number: number) => `Replaying ${revisionCitizens(count)} on version ${number}`,
  retestFailed: (message: string) => `The retest stopped: ${revisionClip(message)}. Press Try again.`,
  tryAgain: shellWords.tryAgain,
  /** The one-line verdict at the top of Results: what the version fixed, then what still needs the officer. */
  verdict: (version: number, fixed: number, sideEffects: number, openIssues: number) => {
    const did = fixed === 0
      ? `Version ${version} didn't change the outcome for any blocked test citizen.`
      : `Version ${version} fixed the outcome for ${revisionCitizens(fixed)}.`;
    if (sideEffects === 0 && openIssues === 0) return `${did} No side effects need a decision and no issues are still open.`;
    const left = [
      sideEffects > 0 ? `${sideEffects} ${sideEffects === 1 ? 'side effect needs' : 'side effects need'} your decision` : '',
      openIssues > 0 ? `${openIssues} ${openIssues === 1 ? 'issue is' : 'issues are'} still open` : '',
    ].filter(Boolean);
    const rest = left.join(', and ');
    return `${did} ${rest.charAt(0).toUpperCase()}${rest.slice(1)}.`;
  },
  /** Under the verdict: what the two next steps do. */
  verdictNextOpen: (next: number) => `Start version ${next} to keep fixing, or go to Report to write up where things stand.`,
  verdictNextDone: (next: number) => `You can write up the results now, or start version ${next} to change more.`,
} as const;

/** Explains what happens after a policy document is submitted. */
const READING_GUIDANCE = 'Civic Zero reads the document so you can review its interpretation.';

/** Accepted policy document extensions and MIME types for Home and Prepare file pickers. */
export const POLICY_ACCEPT =
  '.pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown';

// Home (Task 17): start a policy check from a policy document or the example, and reopen a past one.
export const homeWords = {
  /** The Dashboard's top bar title, its orienting line, and its one primary action. */
  title: 'Dashboard',
  lead: 'Test a policy with simulated citizens before it reaches the public. Continue a saved policy check, or start a new one.',
  newCheck: 'New Policy Check',
  /** The workspace figures above the table, read only from saved policy checks. */
  summaryLabel: 'Workspace summary',
  summary: { total: 'Policy checks', openIssues: 'Open issues', reports: 'Reports written' },
  summaryPending: 'Still counting',
  yourTests: 'Saved policy checks',
  /** The table header's count, as in "3 policy checks". */
  testCount: (count: number) => `${count} ${count === 1 ? 'policy check' : 'policy checks'}`,
  searchLabel: 'Search policy checks',
  searchPlaceholder: 'Search by name, step or status',
  clearSearch: 'Clear search',
  /** The live count while a search is typed, as in "Showing 2 of 5 policy checks". */
  showing: (shown: number, total: number) => `Showing ${shown} of ${total} ${total === 1 ? 'policy check' : 'policy checks'}`,
  noMatchTitle: (query: string) => `No policy checks match “${query}”`,
  noMatchBody: 'Try a different name, a step such as Issues, or a status such as Ready to test.',
  emptyTitle: 'No policy checks yet',
  emptyBody: 'Upload a policy document or choose a ready-to-use Malaysian policy to start your first policy check.',
  listFailed: "We couldn't load your policy checks. Check your connection, then try again.",
  columns: { name: 'Policy check', step: 'Current step', status: 'Status', created: 'Created', action: 'Action' },
  /** A row's current step badge, as in "Step 4 · Issues". */
  stepBadge: (number: number, name: string) => `Step ${number} · ${name}`,
  stepPending: 'Checking',
  createdOn: 'Created',
  continue: 'Continue',
  /** The Continue link's full name for screen readers, as in "Continue SKAS 2026". */
  continueNamed: (name: string) => `Continue ${name}`,
  /** A row's status, read from its saved work only. */
  status: {
    notRead: 'Policy not read yet',
    toConfirm: 'Reading to confirm',
    choosePopulation: 'Choose who to test',
    readyToTest: 'Ready to test',
    openIssues: (version: number, count: number) => `v${version} · ${count} open ${count === 1 ? 'issue' : 'issues'}`,
    noIssues: (version: number) => `v${version} · No issues found`,
    allSettled: (version: number) => `v${version} · All issues fixed`,
    reportWritten: (version: number) => `v${version} · Report written`,
    unknown: 'Status not available',
  },
  /** The shared drop zone's words, also used by Prepare's Replace. */
  dropPrompt: 'Drop your policy document here (PDF, DOCX, TXT, or MD), or choose a file',
  wrongType: 'Choose a PDF, DOCX, TXT, or Markdown policy file.',
  uploading: (fileName: string) => `Uploading ${fileName}`,
  uploadFailed: "We couldn't upload this file. Check your connection, then try again.",
  readingGuidance: READING_GUIDANCE,
} as const;

// The Policy Selection screen at /new: two ways to start a new, separate policy check.
export const newCheckWords = {
  title: 'New Policy Check',
  back: 'Back to Dashboard',
  lead: 'Upload your own policy document, or start from a ready-to-use Malaysian policy. Each choice creates a new, separate policy check.',
  uploadTitle: 'Upload a policy document',
  uploadBody: 'Use a policy your team is drafting or reviewing. PDF, DOCX, TXT and Markdown files are accepted.',
  readyTitle: 'Use a ready-to-use Malaysian policy',
  readyBody: 'Sample policies written for three different reaches: one state, Peninsular Malaysia only, and the whole country.',
  use: 'Use this policy',
  opening: 'Opening',
  pages: (count: number) => `PDF · ${count} ${count === 1 ? 'page' : 'pages'}`,
  sampleFailed: (title: string) => `We couldn't open ${title}. Check your connection, then try again.`,
} as const;

/** Joins clause numbers in plain words for Prepare: "6", "6 and 10", "2, 6 and 10". */
function prepareClauseList(clauseIds: string[]): string {
  if (clauseIds.length < 2) return clauseIds.join('');
  return `${clauseIds.slice(0, -1).join(', ')} and ${clauseIds.at(-1)}`;
}

// Prepare (Task 17, redesigned as "Review policy interpretation"): the summary strip, the three review tabs, the
// decision-framed clarifications, the clause cards, the original document beside them, and the confirmation footer.
export const prepareWords = {
  /** The top bar's title on this step; the rail keeps the step name "Prepare". */
  pageTitle: 'Review policy interpretation',
  pageLead: 'Verify how Civic Zero understands your policy.',
  /** The three-metric strip at the top. */
  summaryLabel: 'Interpretation summary',
  metricClauses: 'Clauses',
  metricRules: 'Rules',
  metricAttention: 'Needs attention',
  clausesIdentified: (count: number) => `${count} identified`,
  rulesExtracted: (count: number) => `${count} extracted`,
  questionsCount: (count: number) => `${count} ${count === 1 ? 'question' : 'questions'}`,
  /** Under a metric, when it helps: unread clauses and where the rules go. */
  unreadNote: (count: number) => `${count} could not be read`,
  rulesNote: 'Drive the test run',
  allResolved: 'All resolved',
  /** The top bar's status line while questions are open. */
  questionsToAnswer: (count: number) => `${count} ${count === 1 ? 'question' : 'questions'} to answer`,
  /** The review tabs. */
  tabsLabel: 'Review the interpretation',
  tabAttention: (count: number) => `Needs attention (${count})`,
  tabClauses: 'All clauses',
  tabRules: 'Extracted rules',
  /** A clarification, framed as a policy decision. */
  clarificationOf: (index: number, total: number) => `Clarification ${index} of ${total}`,
  clauseBadge: (clauseId: string, page: number) => `Clause ${clauseId} · Page ${page}`,
  understoodLabel: 'What Civic Zero understood',
  notInterpreted: 'Civic Zero could not interpret this clause yet.',
  whyMatters: 'Why this matters',
  whyRules: (count: number) =>
    count === 1 ? 'Your answer decides how the test run applies this rule:' : `Your answer decides how the test run applies these ${count} rules:`,
  whyNoRule: 'The test run has no rule from this clause yet.',
  decision: 'Your decision',
  acceptProposed: 'Accept the proposed reading',
  writeOwn: 'Write my own reading',
  writeOwnHint: 'When you confirm, Civic Zero rewrites this clause from your words.',
  notSure: 'Not sure',
  notSureHint:
    "Civic Zero won't guess. The clause stays marked as uncertain, so the test run and the report show it as unclear instead of as a firm rule.",
  ownReadingLabel: 'What does this clause mean?',
  writeFirst: 'Write what this clause means first.',
  ownReadingTooLong: (length: number, max: number) =>
    `Your reading is too long: ${length.toLocaleString('en-GB')} characters. Shorten it to ${max.toLocaleString('en-GB')} or fewer.`,
  chooseFirst: 'Choose an answer first.',
  saveAndContinue: 'Save and continue',
  saveAnswer: 'Save answer',
  yourAnswer: 'Your answer',
  answerWords: { confirm: 'Proposed reading accepted', clarify: 'Your own reading', not_sure: 'Not sure' },
  uncertain: 'Marked as uncertain',
  needsAnswer: 'Needs answer',
  resolved: 'Resolved',
  changeAnswer: 'Change answer',
  allClarifications: 'All clarifications',
  resolvedTitle: 'All questions resolved',
  resolvedBody: 'Check your answers below, then confirm the interpretation.',
  confirmedQuestionsTitle: 'Your answers',
  noQuestionsTitle: 'Nothing needs your attention',
  noQuestionsBody: 'Civic Zero asked no questions about this policy.',
  /** A clause card's four layers. */
  status: { rule: 'Sets a rule', no_rule: 'No rule', unclear: 'Unclear', unread: 'Not read' },
  pagePill: (page: number) => `Page ${page}`,
  interpretation: "Civic Zero's interpretation",
  extractedRule: (count: number) => (count === 1 ? 'Extracted rule' : `Extracted rules (${count})`),
  viewPassage: 'View original passage',
  confirmInterpretation: 'Confirm interpretation',
  editInterpretation: 'Edit interpretation',
  proposedReading: 'Proposed reading',
  /** Requirements of a clause no rule can check, so no test checks them. */
  notModelled: 'Not tested, the data cannot check it',
  noRules: 'No rules were extracted from this policy.',
  ruleFrom: (clauseId: string) => `From clause ${clauseId}`,
  basedOn: 'Based on',
  fromDocument: 'From the document',
  fromAnswer: 'From your answer',
  /** The persistent footer: clarification progress beside Confirm. */
  footerLabel: 'Confirm the interpretation',
  resolvedOf: (resolved: number, total: number) => `${resolved} of ${total} ${total === 1 ? 'question' : 'questions'} resolved`,
  noQuestionsToResolve: 'No questions to resolve',
  confirm: 'Confirm & continue',
  answerFirst: (count: number) => (count === 1 ? 'Answer the last question first.' : `Answer the ${count} questions first.`),
  /** Confirm held while Clarify words are typed but not saved, as in "Save or clear your answer for clause 6 first." */
  saveFirst: (clauseIds: string[]) =>
    clauseIds.length === 1
      ? `Save or clear your answer for clause ${prepareClauseList(clauseIds)} first.`
      : `Save or clear your answers for clauses ${prepareClauseList(clauseIds)} first.`,
  /** Confirm's answer didn't arrive in time; the screen checks the project again for a while. */
  stillConfirming: 'Still confirming the reading…',
  confirmUnknown: "We couldn't tell whether the reading was confirmed. Check your connection, then try again.",
  waitForReading: 'Wait for the reading to finish.',
  noPdfYet: 'Upload a policy document first.',
  reading: 'Reading the policy',
  /** The reading's progress. The API reads chunks of clauses at the same time, so only counts are certain. */
  readingCount: (total: number) => `Reading ${total} ${total === 1 ? 'clause' : 'clauses'}`,
  readCount: (read: number, total: number) => `Read ${read} of ${total} ${total === 1 ? 'clause' : 'clauses'}`,
  readSkipped: (read: number, total: number) => `Read ${read} of ${total} skipped ${total === 1 ? 'clause' : 'clauses'}`,
  readingGuidance: READING_GUIDANCE,
  /** A failed reading, with the job's reason; its own full stop is dropped so the sentence reads once. */
  readingStopped: (message: string) => `The reading stopped: ${message.trim().replace(/[.!?]+$/, '')}.`,
  readingStatus: 'Reading status',
  tryAgain: 'Try again',
  chooseAnother: 'Choose another file',
  backToDashboard: 'Go to the Dashboard',
  nothingRead: 'Nothing has been read yet.',
  understood: 'Policy interpretation',
  /** The original document viewer. */
  documentTitle: 'Original document',
  documentNote: 'Showing the text Civic Zero read from each page of your file.',
  policyPdf: 'Policy document',
  pageOf: (page: number, pages: number) => `Page ${page} of ${pages}`,
  pageText: (page: number) => `Text read from page ${page}`,
  goToPage: 'Go to page',
  previousPage: 'Previous page',
  nextPage: 'Next page',
  zoomOut: 'Zoom out',
  zoomIn: 'Zoom in',
  zoomReset: (percent: number) => `Reset zoom, now ${percent}%`,
  hideDocument: 'Hide document',
  showDocument: 'Show document',
  replacePdf: 'Replace the policy file',
  replaceTitle: 'Replace the policy document?',
  replaceBody: `The reading, your answers and every later step of this policy check are cleared. ${READING_GUIDANCE}`,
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

// An extracted rule as a compact key-value table on Prepare: only the fields the rule really has.
export const ruleFactWords = {
  kinds: { eligibility: 'Eligibility', list_required: 'Recipient list', step: 'Step', deadline: 'Deadline' },
  category: 'Category',
  fields: {
    householdIncome: 'Household income', age: 'Age', eligibleChildren: 'Eligible children', householdType: 'Household type',
    citizenship: 'Citizenship', state: 'Lives in',
  },
  /** Shown on a rule everyone covered must meet, whatever their category. */
  appliesTo: 'Applies to',
  everyone: 'Everyone covered',
  onList: 'Recipient list',
  required: 'Required',
  appeal: 'Appeal allowed',
  step: 'Step',
  stepValue: (order: number, name: string) => `${order} · ${name}`,
  channels: 'Channels',
  channelNames: { app: 'App', counter: 'Counter', phone: 'Phone', agent: 'Helper' },
  proxy: 'Someone may act for them',
  late: 'If late',
  lateOutcome: { excluded: 'Not covered', unknown: 'Unclear' },
  yesNo: { yes: 'Yes', no: 'No', unknown: 'Unknown' },
  source: 'Source',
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
  citizenshipIs: (values: string) => `citizenship is ${values}`,
  livesIn: (states: string) => `lives in ${states}`,
  or: 'or',
  whoQualifies: (category: string, conditions: string) => `Who qualifies (${category}): ${conditions}.`,
  // A category whose every condition rests on facts the app can't check, so it has no condition to list.
  onlyUnchecked: (facts: string) => (facts ? `only facts the app can't check (${facts})` : `no condition the app can check`),
  requiredOfAll: (category: string, conditions: string) => `Everyone covered must meet (${category}): ${conditions}.`,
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

/** Friendly English names for the OpenDOSM data catalogues behind the population profile. */
const INDICATOR_SOURCE_NAMES: Record<string, string> = {
  hies_state: 'DOSM household income & expenditure',
  hies_state_percentile: 'DOSM household income percentiles',
  hies_malaysia_percentile: 'DOSM household income percentiles',
  hh_profile_state: 'DOSM household profile',
  hh_access_internet: 'DOSM household internet access',
  hh_poverty_state: 'DOSM household poverty',
  population_state: 'DOSM population',
  cpi_state_inflation: 'DOSM consumer price index',
  lfs_state_sex: 'DOSM labour force survey',
  completion_school_state: 'DOSM school completion',
  hospital_beds: 'DOSM hospital beds',
  healthcare_staff: 'DOSM healthcare staff',
  gdp_state_real_supply: 'DOSM state GDP',
};

/** Swaps DOSM catalogue ids written in a line for their plain names, so a report for officials never shows a table id:
 * "Data source: DOSM table hh_access_internet (2025)" reads "Data source: DOSM household internet access (2025)". */
export function plainDatasetNames(text: string): string {
  return text.replace(/\bDOSM table ([a-z][a-z0-9_]*)/g, (whole, id: string) => INDICATOR_SOURCE_NAMES[id] ?? whole);
}

/** Writes "is" or "are" for a list of places. */
function placeVerb(count: number): string {
  return count === 1 ? 'is' : 'are';
}

/** Joins place names: "Sabah", "Sabah and Sarawak", "Sabah, Sarawak and Labuan". */
function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export const populationWords = {
  /** Step 2's page title; the rail keeps the step name "Population". */
  pageTitle: 'Define your test population',
  pageLead: 'Choose who will be affected by your policy.',
  /** The top bar's status line and the locked panel's heading. */
  heading: 'Choose who to test',
  locked: 'Confirm the reading to unlock.',
  goToPrepare: 'Go to Prepare',
  modeGroup: 'Where the population comes from',
  publicData: 'Official DOSM data',
  publicDataLine: 'Model households from Department of Statistics Malaysia figures for the places you choose.',
  ownList: 'Upload custom population',
  ownListLine: "Test your organisation's own list of households from a CSV file. Its rows are never sent to the AI.",
  switchToOwnList: 'Switch to a custom population',
  switchToPublic: 'Switch to official DOSM data',
  /** Asked before leaving official data with places chosen, as in "Your 3 chosen places are cleared." */
  placesCleared: (count: number) => (count === 1 ? 'Your 1 chosen place is cleared.' : `Your ${populationCount(count)} chosen places are cleared.`),
  /** Asked before leaving the custom list with a file loaded. The list stays saved until places are saved at Start
   * simulation, and the stored rows stay until another file is uploaded. */
  listSetAside: (fileName: string) =>
    `The places you choose replace ${fileName} for the next test. The file stays saved with this policy check until you upload another.`,

  // The policy's geographical scope
  scopeTitle: 'Policy-based recommendation',
  scopeRegional: (places: string) => `The confirmed policy names ${places} as where it applies. Test the population there first.`,
  scopeNational: 'The confirmed policy applies nationwide, so every state and federal territory is in scope.',
  scopeNone: "The confirmed policy doesn't name a geographical limit, so every state and federal territory is in scope.",
  scopeEvidenceLabel: 'Where the policy says this',
  scopeClause: (clauseId: string) => `Clause ${clauseId}`,
  selectRecommended: 'Select recommended regions',
  recommendedSelected: 'Recommended regions selected',
  outsideTitle: "Outside the policy's stated geographical scope",
  outsideBody: (names: string[]) => {
    const list = joinNames(names);
    return `${list} ${placeVerb(names.length)} outside the policy's stated scope. You can still include ${list} to investigate geographical exclusion and potential unintended consequences.`;
  },
  /** Names the scope's places: "Peninsular Malaysia", "East Malaysia", or the places themselves. */
  scopePlaces: (kind: 'west' | 'east' | 'other', names: string[]) =>
    kind === 'west' ? 'Peninsular Malaysia' : kind === 'east' ? 'East Malaysia (Sabah, Sarawak and Labuan)' : joinNames(names),

  // Places
  places: 'Places to test',
  placesLine: 'Click a state on the map, or pick it from the list. The profile adds up every place you choose.',
  presetsLabel: 'Quick selection',
  peninsular: 'Peninsular',
  eastMalaysia: 'East Malaysia',
  wholeMalaysia: 'Whole Malaysia',
  clear: 'Clear',
  mapLabel: 'Map of Malaysia',
  legendLabel: 'Map key',
  legendSelected: 'Selected',
  legendUnselected: 'Not selected',
  legendOutside: 'Outside policy scope',
  federalTerritories: 'Federal territories',
  /** A place's accessible name on the map and in the list's tags. */
  placeName: (name: string, outside: boolean) => (outside ? `${name}, outside policy scope` : name),
  tooltipSelected: 'Selected',
  tooltipUnselected: 'Not selected · click to add',
  listHeading: 'All states and federal territories',
  searchLabel: 'Search states and territories',
  searchPlaceholder: 'Search by name, such as Sabah',
  noMatches: (query: string) => `No state or federal territory matches "${query}".`,
  peninsularGroup: 'Peninsular Malaysia',
  eastGroup: 'East Malaysia',
  outsideTag: 'Outside scope',
  placesSelected: (count: number) => `${populationCount(count)} ${count === 1 ? 'place' : 'places'} selected`,
  noPlaces: 'No places selected yet. Choose them on the map or in the list, or use a quick selection.',

  // The population profile
  profileHeading: 'Population profile',
  profileOf: (places: string) => `Official DOSM statistics for ${places}`,
  profileEmpty: 'Select places to see their population profile.',
  loadingFigures: 'Loading DOSM figures',
  figuresFailed: "We couldn't load the DOSM figures. Press Try again.",
  prioritised: (domains: string[]) =>
    domains.length === 0 ? 'Key figures for every policy check.' : `Key figures, with those for ${joinNames(domains.map((d) => d.toLowerCase()))} brought forward for this policy.`,
  viewAll: 'View all demographic data',
  sourceLine: 'Source: Department of Statistics Malaysia (DOSM), OpenDOSM data catalogue',
  referenceYears: (from: number, to: number) => (from === to ? `Reference year ${from}` : `Reference years ${from} to ${to}`),
  methodHeading: 'How these figures are worked out',
  methodSingle: 'Each figure is published by DOSM for this place. The year beside it is its reference year.',
  methodNational: "Each figure is DOSM's own national figure for Malaysia. The year beside it is its reference year.",
  methodCombined:
    'Figures for several places are combined from DOSM state figures: counts are added, shares are weighted by the households or people they describe, and medians and price changes show their range across the places.',
  sourcesHeading: 'Data sources',
  /** Heads the profile's unknown lines, which come from @civic/core (EVIDENCE_UNKNOWNS). */
  whatWeDontKnow: "What these figures can't tell",

  // Upload custom population
  yourList: 'Your list',
  listLead: 'Upload a CSV of the households you want to test, then say what each column holds.',
  privacyTitle: 'How your list is handled',
  privacyLines: [
    'Stored with this policy check on the Civic Zero server (Amazon S3 when deployed).',
    'Rows are never sent to the AI. The rules engine checks each row against the policy.',
    'Uploading another file replaces the rows and your column mapping.',
  ],
  dropPrompt: 'Drop your list here as a CSV, or choose a file',
  notCsv: "We couldn't read this file as a CSV. Save it as CSV and upload it again.",
  uploading: (fileName: string) => `Uploading ${fileName}`,
  replaceList: 'Replace the list',
  replaceTitle: (fileName: string) => `Replace ${fileName}?`,
  /** What replacing removes; the row count is known only once the list has been checked. */
  replaceBody: (rows: number | null) =>
    rows === null ? 'Its rows and your column mapping are removed from this policy check.' : `Its ${populationRows(rows)} and your column mapping are removed from this policy check.`,
  mappingLabel: 'What each column holds',
  columnHeader: 'Column',
  samplesHeader: 'Sample values',
  factHeader: 'What it holds',
  notUsed: 'Not used',
  /** Shown over a list saved earlier, whose sample rows were not kept. */
  samplesGone: 'Sample values show only right after an upload.',
  savedRows: (rows: number) => `${populationRows(rows)} saved for this policy check.`,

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

  // The simulation plan
  planHeading: 'Simulation plan',
  planLead: 'Two engines test your policy together. Each answers a different question.',
  statsTitle: 'Statistical modelling',
  statsCount: '10,000',
  statsUnit: 'synthetic households',
  statsPower: 'Powered by DOSM statistics',
  statsQuestion: 'How many people are affected?',
  statsLines: ['Eligibility estimation', 'Population-level impact', 'Income and demographic distributions'],
  statsWhere: (places: string) => `Drawn in proportion to the households of ${places}.`,
  statsSkipped: 'Skipped for a custom list',
  statsSkippedLine: 'The 10,000-household model is built from official DOSM data, so it does not run on an uploaded list. Only your uploaded rows are evaluated.',
  aiTitle: 'AI citizen simulation',
  aiCount: '100',
  aiUnit: 'detailed citizen journeys',
  aiPower: 'Powered by Amazon Bedrock',
  aiQuestion: 'What gets in their way?',
  aiLines: ['Application barriers', 'Human circumstances', 'Unintended consequences'],
  aiRounds: 'Up to 3 rounds. Rounds 2 and 3 look for edge cases the first round missed.',
  ownTitle: 'Citizen journeys from your list',
  ownCount: (rows: number | null) => (rows === null ? 'Your usable rows' : populationCount(rows)),
  ownUnit: (rows: number | null) => (rows === null ? 'once the quality check has counted them' : rows === 1 ? 'citizen journey' : 'citizen journeys'),
  ownPower: 'Checked by the rules engine',
  ownLines: ['Each usable row walks through every step', 'Rows are never sent to the AI', 'Rounds 2 and 3 use Amazon Bedrock to add edge cases'],
  caveat:
    'The statistical model estimates scale under modelling assumptions. The AI simulation explores possible barriers. Neither is an observed real-world outcome.',
  caveatOwn:
    'Results describe the rows you uploaded under the policy as read. AI-proposed edge cases explore possible barriers. Neither is an observed real-world outcome.',
  methodologyToggle: 'How the simulation works',
  methodology: [
    {
      title: 'Statistical modelling',
      body: 'Civic Zero draws 10,000 synthetic household profiles from DOSM income percentiles, household counts, poverty, demographic, labour and internet access figures for the places you chose, in proportion to their households. Each profile goes through the policy rules from your confirmed reading, and the results are weighted to the number of Malaysian households. It runs once, after the first round.',
    },
    {
      title: 'AI citizen simulation',
      body: 'In round 1, 100 citizens are drawn from the same DOSM figures, spread across the places in proportion to their households. Code works out each journey through the policy first; Amazon Bedrock then writes their circumstances and notes practical barriers, without changing any DOSM fact or any outcome the rules decide. Rounds 2 and 3 ask the AI for edge cases the first round missed.',
    },
    {
      title: 'What the results are, and are not',
      body: 'Both engines describe the policy as Civic Zero read it. Household counts are estimates conditional on the synthetic population model, and the journeys are simulations. Check findings against real case data before acting on them.',
    },
  ],
  planTime: 'Usually takes a few minutes.',

  // The action bar
  back: 'Back',
  startTesting: 'Start simulation',
  starting: 'Starting the simulation',
  /** Asked before a run that replaces the last run's test citizens. */
  replaceSuite: 'This replaces the test citizens from the last run.',
  /** Joins chosen place names: "Sabah", "Sabah and Sarawak", "Sabah, Sarawak and 3 more places", "all of Malaysia". */
  placeList: (names: string[]) => {
    if (names.length >= Object.keys(stateNames).length) return 'all of Malaysia';
    if (names.length <= 3) return joinNames(names);
    return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more places`;
  },
} as const;

/** The profile's figure labels, method notes and source names. */
export const profileWords = {
  labels: {
    total_population: 'Population',
    households: 'Households',
    youth_share: 'Youth, ages 15 to 29',
    working_age_share: 'Working age, 15 to 59',
    senior_share: 'Seniors, 60 and over',
    female_share: 'Female population',
    citizen_share: 'Malaysian citizens',
    income_median: 'Median monthly household income',
    income_mean: 'Mean monthly household income',
    expenditure_mean: 'Mean monthly household spending',
    gini: 'Income inequality (Gini)',
    poverty_absolute: 'Absolute poverty rate',
    poverty_hardcore: 'Hardcore poverty rate',
    poverty_relative: 'Relative poverty rate',
    internet_access: 'Households with internet access',
    unemployment_rate: 'Unemployment rate',
    labour_participation: 'Labour force participation',
    female_participation: 'Female labour force participation',
    employed_persons: 'Employed people',
    unemployed_persons: 'Unemployed people',
    cpi_overall_yoy: 'Headline inflation, year on year',
    cpi_food_yoy: 'Food and drink inflation',
    cpi_transport_yoy: 'Transport inflation',
    cpi_housing_yoy: 'Housing and utilities inflation',
    cpi_health_yoy: 'Health inflation',
    primary_completion: 'Primary school completion',
    lower_secondary_completion: 'Lower secondary completion',
    upper_secondary_completion: 'Upper secondary completion',
    hospital_beds_per_10k: 'Hospital beds per 10,000 people',
    healthcare_staff_per_10k: 'Healthcare staff per 10,000 people',
    hospital_beds: 'Hospital beds',
    doctors: 'Doctors',
    nurses: 'Nurses',
    real_gdp: 'Real GDP',
    gdp_services: 'Services share of GDP',
    gdp_manufacturing: 'Manufacturing share of GDP',
    gdp_agriculture: 'Agriculture share of GDP',
    gdp_construction: 'Construction share of GDP',
    gdp_mining: 'Mining and quarrying share of GDP',
  } as Record<string, string>,
  domainLabels: {
    income_poverty: 'Income and poverty',
    demographics: 'Demographics',
    inflation: 'Cost of living',
    labour: 'Labour and employment',
    digital: 'Digital access',
    education: 'Education',
    healthcare: 'Healthcare capacity',
    economy: 'State economy',
  } as Record<PolicyDomain, string>,
  methods: {
    sum: (count: number) => `Added across ${populationCount(count)} places`,
    households: 'Weighted by households',
    people: 'Weighted by population',
    gdp: 'Weighted by GDP',
    range: (count: number) => `Range across ${populationCount(count)} places`,
    labourTotals: 'Worked out from labour force totals',
    percentiles: 'Estimated from income percentiles, place by place',
  },
  range: (low: string, high: string) => `${low} to ${high}`,
  incomeShareLabel: (limit: { op: '<' | '<='; value: number }) => {
    const amount = `${factValueWords.ringgit}${limit.value.toLocaleString('en-GB')}`;
    return limit.op === '<' ? `Households earning under ${amount} a month` : `Households earning ${amount} or less a month`;
  },
  shareRange: (lowerPct: number, upperPct: number) => (lowerPct === upperPct ? `About ${lowerPct}%` : `About ${lowerPct}% to ${upperPct}%`),
  householdRange: (lower: number, upper: number) =>
    lower === upper ? `${populationCount(lower)} households` : `${populationCount(lower)} to ${populationCount(upper)} households`,
  sourceName: (url: string) => {
    const id = url.split('/').filter(Boolean).at(-1) ?? '';
    return INDICATOR_SOURCE_NAMES[id] ?? (id ? `DOSM ${id}` : 'OpenDOSM');
  },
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

/** Names the households an estimate covers: "Malaysian households" for every place, else "households in Sabah and Sarawak". */
function householdsIn(states: readonly StateCode[]): string {
  const names = states.map((code) => stateNames[code]);
  const everywhere = names.length === 0 || names.length >= Object.keys(stateNames).length;
  return everywhere ? 'Malaysian households' : `households in ${populationWords.placeList(names)}`;
}

// Weighted population impact card (Item 21 & Item 22).
export const populationImpactWords = {
  heading: 'Weighted population impact',
  /** The microsimulation's heading: the same statistical-lens name used everywhere, as in "10,000 households (statistical estimate)". */
  microsimHeading: (sampleSize: number) => `${sampleSize.toLocaleString('en-GB')} households (statistical estimate)`,
  subtitle: (states: readonly StateCode[]) => `Estimated ${householdsIn(states)}, OpenDOSM weighted`,
  microsimSubtitle: (states: readonly StateCode[]) => `How many ${householdsIn(states)} would be affected, estimated from DOSM data`,
  sampleBadge: (sampleSize: number, totalHouseholds: number, dataYear: number, states: readonly StateCode[]) =>
    `${sampleSize.toLocaleString('en-GB')} citizens · weighted to ${totalHouseholds.toLocaleString('en-GB')} ${householdsIn(states)} · DOSM ${dataYear}`,
  microsimSampleBadge: (sampleSize: number, totalHouseholds: number, dataYear: number, states: readonly StateCode[]) =>
    `${sampleSize.toLocaleString('en-GB')} DOSM-based households · weighted to ${totalHouseholds.toLocaleString('en-GB')} ${householdsIn(states)} · DOSM ${dataYear}`,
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
  /** The tag saying the figures come from data. */
  fromData: factSourceWords.data,
} as const;

export type PopulationImpactWords = WordsLike<typeof populationImpactWords> & {
  /** A vulnerable group's name: the English label, or its Bahasa Malaysia one on a Bahasa Malaysia report. */
  groupLabel: (group: { label: string; labelBm: string }) => string;
};

/** Signs a percentage-point change for the Bahasa Malaysia report, as in "+4.2 mata peratusan". */
function signedPpMs(delta: number): string {
  return signedPp(delta).replace(/ pp$/, ' mata peratusan');
}

/** Names the households an estimate covers in Bahasa Malaysia: "isi rumah Malaysia", else "isi rumah di Sabah dan Sarawak". */
function householdsInMs(states: readonly StateCode[]): string {
  const names = states.map((code) => stateNames[code]);
  if (names.length === 0 || names.length >= Object.keys(stateNames).length) return 'isi rumah Malaysia';
  const list = names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} dan ${names.at(-1)}`;
  return `isi rumah di ${list}`;
}

/** The population impact card's words in English, with each group named by its English label. */
export const populationImpactCardWords: PopulationImpactWords = { ...populationImpactWords, groupLabel: (group) => group.label };

/** The population impact card on the Bahasa Malaysia report: the same figures, formatted the same way. */
export const populationImpactWordsMs: PopulationImpactWords = {
  heading: 'Impak populasi berpemberat',
  microsimHeading: (sampleSize: number) => `${sampleSize.toLocaleString('en-GB')} isi rumah (anggaran statistik)`,
  subtitle: (states: readonly StateCode[]) => `Anggaran ${householdsInMs(states)}, berpemberat OpenDOSM`,
  microsimSubtitle: (states: readonly StateCode[]) => `Bilangan ${householdsInMs(states)} yang akan terjejas, dianggarkan daripada data DOSM`,
  sampleBadge: (sampleSize: number, totalHouseholds: number, dataYear: number, states: readonly StateCode[]) =>
    `${sampleSize.toLocaleString('en-GB')} rakyat · berpemberat kepada ${totalHouseholds.toLocaleString('en-GB')} ${householdsInMs(states)} · DOSM ${dataYear}`,
  microsimSampleBadge: (sampleSize: number, totalHouseholds: number, dataYear: number, states: readonly StateCode[]) =>
    `${sampleSize.toLocaleString('en-GB')} isi rumah berasaskan DOSM · berpemberat kepada ${totalHouseholds.toLocaleString('en-GB')} ${householdsInMs(states)} · DOSM ${dataYear}`,
  microsimCaveat: (sampleSize: number) =>
    `Anggaran populasi dimodelkan daripada ${sampleSize.toLocaleString('en-GB')} profil sintetik OpenDOSM dan bergantung pada model populasi sintetik.`,
  eligible: 'Layak (Boleh menuntut)',
  blocked: 'Disekat',
  notCovered: 'Tidak diliputi',
  unclear: 'Tidak pasti',
  households: (count: number) => `${Math.round(count).toLocaleString('en-GB')} isi rumah`,
  vulnerableGroups: 'Kumpulan rentan',
  byState: 'Mengikut negeri',
  beforeAfterTitle: (fromVersion: number, toVersion: number) => `Perubahan daripada versi ${fromVersion} kepada versi ${toVersion}`,
  eligibleDelta: (householdsDelta: number, pctDelta: number) =>
    `${signedHouseholds(householdsDelta)} isi rumah layak (${signedPpMs(pctDelta)})`,
  blockedDelta: (householdsDelta: number, pctDelta: number) =>
    `${signedHouseholds(householdsDelta)} isi rumah disekat (${signedPpMs(pctDelta)})`,
  groupColumn: 'Kumpulan',
  stateColumn: 'Negeri',
  projectedHouseholds: 'Unjuran isi rumah',
  fromData: 'Daripada data',
  groupLabel: (group) => group.labelBm || group.label,
};

/** Writes a household count the British way, as in 1,489,300. */
function householdCount(count: number): string {
  return Math.round(count).toLocaleString('en-GB');
}

// When who is covered depends on facts the app can't check, the household estimate assumes households qualify only to
// test their later steps. They are never counted as Can claim, and their Blocked figure is an upper bound: the
// households that really qualify are a subset, so the true number can only be lower. utils/assumedCoverage picks the
// words; every screen that shows the estimate goes through it.
export const assumedCoverageWords = {
  /** Every Blocked household was only assumed to qualify. */
  barriersAll: (households: number, pct: number) =>
    `Up to ${householdCount(households)} households (${pct.toFixed(1)}%) could face barriers if they qualify.`,
  /** Some Blocked households were only assumed to qualify. */
  barriersSome: (households: number, pct: number, assumed: number) =>
    `An estimated ${householdCount(households)} households (${pct.toFixed(1)}%) could face barriers, including up to ${householdCount(assumed)} only if they qualify.`,
  /** Why: the facts, already listed mid-sentence; empty when the reading named none. */
  reason: (facts: string) =>
    `Who qualifies depends on facts the app can't check${facts ? `: ${facts}` : ''}. Those households are assumed to qualify only to test the later steps, so none is counted as Can claim.`,
  /** In place of a Can claim figure. */
  canClaim: "Can't be estimated: who qualifies can't be checked",
  canClaimShort: "can't be estimated",
  /** A Can claim table cell that can't be estimated: a dash on screen, the words for screen readers. */
  canClaimCell: '—',
  canClaimCellLabel: "Can't be estimated",
  /** Before a Blocked figure that is an upper bound. */
  upTo: 'Up to',
  /** A Blocked share that is an upper bound, after the outcome's name, as in "Blocked up to 15.0%". */
  shareUpTo: (pct: number) => `up to ${pct.toFixed(1)}%`,
  /** After a group's Blocked share that is an upper bound. */
  ifQualify: 'could face barriers if they qualify',
  /** Under a table of group or state figures. */
  tableCanClaim: "Can claim can't be estimated, because who qualifies can't be checked.",
  tableBlocked: 'Blocked shares include households assumed to qualify, so each is the most it could be.',
  /** A Before/After comparison where either side assumed who qualifies. */
  upperBoundOf: (change: string) => `Upper bound: ${change}`,
  changeCanClaim: "Can't be compared, because who qualifies can't be checked",
  changeNote: "Blocked figures include households assumed to qualify, because who qualifies depends on facts the app can't check. They are upper bounds: the true numbers can only be lower.",
  /** The end of a fact list cut after three, as in "vehicle ownership, occupation, age and 2 more". */
  andMore: (named: string, more: number) => `${named} and ${Math.round(more).toLocaleString('en-GB')} more`,
} as const;
export type AssumedCoverageWords = WordsLike<typeof assumedCoverageWords>;

/** The same estimate words on the Bahasa Malaysia report, with the same figures. */
export const assumedCoverageWordsMs: AssumedCoverageWords = {
  barriersAll: (households: number, pct: number) =>
    `Sehingga ${householdCount(households)} isi rumah (${pct.toFixed(1)}%) mungkin menghadapi halangan jika mereka layak.`,
  barriersSome: (households: number, pct: number, assumed: number) =>
    `Dianggarkan ${householdCount(households)} isi rumah (${pct.toFixed(1)}%) mungkin menghadapi halangan, termasuk sehingga ${householdCount(assumed)} hanya jika mereka layak.`,
  reason: (facts: string) =>
    `Kelayakan bergantung pada fakta yang tidak dapat disemak oleh aplikasi${facts ? `: ${facts}` : ''}. Isi rumah itu diandaikan layak hanya untuk menguji langkah seterusnya, maka tiada satu pun dikira sebagai Boleh menuntut.`,
  canClaim: 'Tidak dapat dianggarkan: kelayakan tidak dapat disemak',
  canClaimShort: 'tidak dapat dianggarkan',
  canClaimCell: '—',
  canClaimCellLabel: 'Tidak dapat dianggarkan',
  upTo: 'Sehingga',
  shareUpTo: (pct: number) => `sehingga ${pct.toFixed(1)}%`,
  ifQualify: 'mungkin menghadapi halangan jika mereka layak',
  tableCanClaim: 'Boleh menuntut tidak dapat dianggarkan kerana kelayakan tidak dapat disemak.',
  tableBlocked: 'Bahagian Disekat termasuk isi rumah yang diandaikan layak, maka setiap satu ialah nilai maksimum.',
  upperBoundOf: (change: string) => `Had atas: ${change}`,
  changeCanClaim: 'Tidak dapat dibandingkan kerana kelayakan tidak dapat disemak',
  changeNote: 'Angka Disekat termasuk isi rumah yang diandaikan layak, kerana kelayakan bergantung pada fakta yang tidak dapat disemak oleh aplikasi. Angka itu ialah had atas: angka sebenar hanya boleh lebih rendah.',
  andMore: (named: string, more: number) => `${named} dan ${Math.round(more).toLocaleString('en-GB')} lagi`,
};

/** The sign-in page: what Civic Zero does, what signing in does, and the AWS services and data it is built on. */
export const loginWords = {
  product: 'Civic Zero',
  subtitle: 'Read the policy. Test it on citizens. Fix what fails.',
  loading: 'Checking your sign-in…',
  redirecting: 'Taking you to the secure sign-in page…',
  fallback: 'Continue to sign-in',
  errorTitle: "We couldn't reach the sign-in service.",
  errorBody: 'Check your connection, then try again.',
  retry: 'Try again',
  builtWith: 'Built on AWS',
  services: ['Amazon Bedrock', 'Amazon Cognito', 'AWS Lambda', 'Amazon API Gateway', 'Amazon DynamoDB', 'Amazon S3', 'Amazon CloudFront'],
} as const;

// The pager under a long list or table: one page at a time instead of a long scroll or a "Show all" fold.
export const pagerWords = {
  label: (what: string) => `${what}, pages`,
  previous: 'Previous page',
  next: 'Next page',
  page: (page: number) => `Page ${page}`,
  range: (first: number, last: number, total: number) => `${first}–${last} of ${total}`,
} as const;
