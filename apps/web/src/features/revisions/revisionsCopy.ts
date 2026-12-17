import type { ApprovalStage } from '@domain/revisions';
import type { IssueVerdict, VerdictBasis } from '@civic/core';

// Feature-local UI copy for the batch remediation loop: Step 5's review of proposed amendments, the automatic
// verification between Steps 5 and 6, and Step 6's executive scorecard. Plain English, sentence case.

const plural = (count: number, one: string, many: string) => `${count.toLocaleString('en-GB')} ${count === 1 ? one : many}`;

/** Joins names as "A", "A and B" or "A, B and C". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;
}

/** Step 5: the coordinated amendments, their review cards and the one button that approves and retests them. */
export const reviewWords = {
  versionLine: (from: number, to: number) => `Version ${from} → Version ${to} · Draft`,
  summary: (amendments: number, issues: number) =>
    `${plural(amendments, 'proposed clause amendment', 'proposed clause amendments')} addressing ${plural(issues, 'issue', 'issues')}`,
  lead: 'Review each change. Nothing in the policy changes until you approve.',
  unaddressed: (ids: readonly string[]) => `No amendment was proposed for ${joinNames(ids)}. Fix ${ids.length === 1 ? 'it' : 'them'} later, or write the change yourself.`,
  clause: (clauseId: string) => `Clause ${clauseId}`,
  include: 'Include',
  includeLabel: (clauseId: string) => `Include the amendment to clause ${clauseId}`,
  addresses: (ids: readonly string[]) => `Addresses ${joinNames(ids)}`,
  addressesLabel: 'Addresses',
  original: 'Original wording',
  proposed: 'Proposed wording',
  edited: 'Your wording',
  reason: 'Reason for amendment',
  editWording: 'Edit wording',
  doneEditing: 'Done editing',
  resetWording: 'Use the AI wording',
  wordingLabel: (clauseId: string) => `Wording for clause ${clauseId}`,
  emptyWording: 'Write the wording, or leave this amendment out.',
  viewEvidence: 'View supporting evidence',
  hideEvidence: 'Hide supporting evidence',
  evidenceAffects: (count: number) => `Affects ${plural(count, 'test citizen', 'test citizens')}`,
  /** Over the "Note:" sentence of the AI's reason, shown as a caution. */
  checkFirst: 'Check before approving',
  reachLabel: 'Reach',
  /** How many test citizens the amendment's issues reach, each person once. */
  reach: (citizens: number, issues: number) =>
    `${plural(citizens, 'test citizen is', 'test citizens are')} affected by the ${issues === 1 ? 'issue' : 'issues'} this fixes`,
  /** Over the AI's one-line trade-off of the change. */
  tradeoffLabel: 'Trade-off',
  openIssue: 'Open issue',
  excluded: 'Left out of this version',
  approve: (to: number) => `Approve Version ${to} & retest`,
  includedLine: (included: number, total: number) => `${included} of ${total} ${total === 1 ? 'amendment' : 'amendments'} included`,
  approveNote: 'Saves a new version and checks it automatically against your original assessment. Earlier versions stay as they are.',
  noneIncluded: 'Include at least one amendment to approve.',
  statusLine: (version: number) => `Reviewing the draft of version ${version}`,
  fixOpen: (count: number) => `Fix all open issues (${count})`,
  backToIssues: 'Back to Issues',
} as const;

/** Step 5 before any amendments exist, and while the AI drafts them. */
export const draftWords = {
  emptyTitle: 'No amendments proposed yet',
  emptyBody: 'Fix every open issue now, or look at them on Issues first.',
  openIssues: 'Open Issues',
  drafting: 'Drafting coordinated amendments',
  draftingStatus: (count: number) => `Grouping ${plural(count, 'issue', 'issues')} by clause and drafting one amendment per clause.`,
  stepGroup: 'Group the issues by clause',
  stepDraft: 'Draft one amendment per clause',
  stepCheck: 'Check every amendment against the policy',
  failed: (message: string) => `We couldn't draft the amendments: ${message.trim().replace(/[.!?]+$/, '')}.`,
  tryAgain: 'Try again',
} as const;

/** The automatic verification between Steps 5 and 6. */
export const verifyWords = {
  title: (version: number) => `Verifying Version ${version}`,
  status: 'Comparing the revised policy against your original assessment',
  stages: {
    save: 'Save revised policy version',
    validate: 'Validate amended policy rules',
    replay: 'Replay original population & citizen scenarios',
    issues: 'Check previously identified issues',
    regressions: 'Detect new barriers & regressions',
    impact: 'Calculate before-and-after impact',
  } satisfies Record<ApprovalStage, string>,
  failed: (message: string) => `Verification stopped: ${message.trim().replace(/[.!?]+$/, '')}.`,
  questions: 'The amended wording raised questions. Answer them to finish the verification.',
  backToReview: 'Back to review',
} as const;

/** Step 6's verdict words, one per evidence-based status. */
export const verdictWords: Record<IssueVerdict, string> = {
  fixed: 'Fixed', open: 'Open', reopened: 'Reopened', new: 'New', regression: 'Regression', unverified: 'Unverified',
};

/** Why an issue got its verdict, in a short line. */
export const basisWords: Record<VerdictBasis, (version: number) => string> = {
  barrier_gone: (v) => `The barrier no longer occurs in Version ${v}.`,
  still_fixed: () => 'Fixed in an earlier version and still fixed.',
  barrier_persists: (v) => `The barrier still occurs in Version ${v}.`,
  barrier_returned: (v) => `A barrier fixed earlier returns in Version ${v}.`,
  new_barrier: (v) => `First found in Version ${v}.`,
  newly_broken: () => 'Someone who could claim before now hits this barrier.',
  reads_clearly: (v) => `Version ${v} reads the clause clearly.`,
  still_unclear: (v) => `Version ${v} still reads the clause as unclear.`,
  needs_judgement: () => 'Rules cannot decide this. It needs your judgement.',
  not_replayed: () => 'Not enough evidence: its test citizens were not replayed.',
  not_reproduced: () => 'Not enough evidence: the rules alone did not show this barrier before the change, so the retest cannot check it.',
};

/** The fix counts the Results headline words: targeted issues, how many the rules re-checked and fixed, why the rest
 * can't be re-checked, and the barrier hits on the re-checked ones before and after. */
interface FixWords {
  version: number;
  targeted: number;
  fixed: number;
  rechecked: number;
  unchecked: { total: number; simulation: number; judgement: number; notReplayed: number };
  hitsBefore: number;
  hitsAfter: number;
}

/** What the version fixed when some targeted issues can't be re-checked, as a sentence under a barrier-led headline. */
function fixedRecheckedSentence(version: number, fixed: number, rechecked: number): string {
  if (rechecked === 0) return `Version ${version}'s changes can't be re-checked by rules.`;
  if (fixed === 0) return rechecked === 1 ? `Version ${version} did not fix the re-checkable issue.` : `Version ${version} fixed none of the ${rechecked} re-checkable issues.`;
  if (fixed === rechecked) return rechecked === 1 ? `Version ${version} fixed the re-checkable issue.` : `Version ${version} fixed all ${rechecked} re-checkable issues.`;
  return `Version ${version} fixed ${fixed} of the ${rechecked} re-checkable issues.`;
}

/** How the barrier hits on the re-checkable issues moved: "Barrier hits on them fell from 37 to 4." Empty when none. */
function hitsSentence({ hitsBefore, hitsAfter }: FixWords): string {
  if (hitsBefore === 0 && hitsAfter === 0) return '';
  if (hitsAfter < hitsBefore) return `Barrier hits on the re-checkable issues fell from ${hitsBefore} to ${hitsAfter}.`;
  if (hitsAfter > hitsBefore) return `Barrier hits on the re-checkable issues rose from ${hitsBefore} to ${hitsAfter}.`;
  return `Barrier hits on the re-checkable issues stayed at ${hitsBefore}.`;
}

/** Why one issue can't be re-checked, as a sentence of its own. */
const ONE_UNCHECKED = {
  simulation: 'It was found by the AI simulation.',
  judgement: 'It needs your judgement.',
  notReplayed: 'Its test citizens were not replayed in the retest.',
} as const;

/** Why targeted issues can't be re-checked, naming only the reasons that apply: "8 issues can't be re-checked by
 * rules: 4 found by the AI simulation, 4 need your judgement." With one reason, "all" replaces its count. */
function uncheckedSentence(unchecked: FixWords['unchecked']): string {
  const { total, simulation, judgement, notReplayed } = unchecked;
  if (total === 1) {
    const reason = simulation === 1 ? 'simulation' : judgement === 1 ? 'judgement' : 'notReplayed';
    return `1 issue can't be re-checked by rules. ${ONE_UNCHECKED[reason]}`;
  }
  const reasons = [
    simulation > 0 ? { count: simulation, words: 'found by the AI simulation' } : undefined,
    judgement > 0 ? { count: judgement, words: judgement === 1 ? 'needs your judgement' : 'need your judgement' } : undefined,
    notReplayed > 0 ? { count: notReplayed, words: 'not replayed in the retest' } : undefined,
  ].filter((reason) => reason !== undefined);
  const list = reasons.length === 1 ? `all ${reasons[0]!.words}` : reasons.map((reason) => `${reason.count} ${reason.words}`).join(', ');
  return `${total} issues can't be re-checked by rules: ${list}.`;
}

/** Step 6: the executive scorecard. */
export const resultsWords = {
  /** Every issue in scope fixed; "re-checkable" when some targeted issues can't be re-checked by rules. */
  headlineResolved: (count: number, scope: 'critical' | 'targeted' | 're-checkable') => {
    const kind = `${scope} issue`;
    if (count === 1) return `The ${kind} is fixed`;
    if (count === 2) return `Both ${kind}s fixed`;
    return `All ${count} ${kind}s fixed`;
  },
  headlinePartial: (fixed: number, of: number, scope: 'targeted' | 're-checkable') => `${fixed} of ${of} ${scope} issues fixed`,
  headlineNone: (version: number) => `Version ${version} did not fix the targeted issues`,
  headlineNoneRechecked: (version: number, rechecked: number) =>
    (rechecked === 1 ? `Version ${version} did not fix the re-checkable issue` : `Version ${version} fixed none of the ${rechecked} re-checkable issues`),
  /** No targeted issue can be re-checked: all came from the AI simulation, need judgement, or weren't replayed. */
  headlineNotRechecked: (version: number) => `Version ${version}'s changes can't be re-checked by rules`,
  /** Under the headline when some targeted issues can't be re-checked: the barrier hits on the re-checkable ones
   * (summed per issue, so never "people"), why the rest can't be re-checked, and what to do. */
  recheckLine: (fix: FixWords) => [hitsSentence(fix), uncheckedSentence(fix.unchecked), `Run a new test on version ${fix.version} to check ${fix.unchecked.total === 1 ? 'it' : 'them'}.`].filter(Boolean).join(' '),
  /** The headline when the barrier count rose: it leads, so a partial fix never reads as good news. */
  headlineMoreHouseholds: (count: number, version: number) => `An estimated ${plural(count, 'more household faces', 'more households face')} a barrier than in version ${version}`,
  headlineMoreScenarios: (count: number, version: number) => `${plural(count, 'more test citizen faces', 'more test citizens face')} a barrier than in version ${version}`,
  headlineFewerHouseholds: (count: number, version: number) => `An estimated ${plural(count, 'fewer household faces', 'fewer households face')} a barrier than in version ${version}`,
  headlineFewerScenarios: (count: number, version: number) => `${plural(count, 'fewer test citizen faces', 'fewer test citizens face')} a barrier than in version ${version}`,
  /** What the version fixed, as a sentence under a barrier-led headline. */
  fixedSentence: (fix: FixWords) => {
    const { version, fixed, targeted, rechecked } = fix;
    if (targeted === 0) return '';
    if (rechecked < targeted) return fixedRecheckedSentence(version, fixed, rechecked);
    if (fixed === 0) return `Version ${version} did not fix the ${targeted === 1 ? 'issue' : 'issues'} it set out to fix.`;
    if (fixed === targeted) return targeted === 1 ? `Version ${version} fixed the issue it set out to fix.` : `Version ${version} fixed all ${targeted} issues it set out to fix.`;
    return `Version ${version} fixed ${fixed} of the ${targeted} issues it set out to fix.`;
  },
  fewerEligible: (count: number) => `An estimated ${plural(count, 'fewer household', 'fewer households')} can claim.`,
  noRegressions: 'No regressions detected in evaluated scenarios.',
  worseIssues: (ids: readonly string[]) => (ids.length <= 3 ? `${joinNames(ids)} got worse.` : `${ids.length} issues got worse.`),
  /** How the modelled households got worse, as a clause: "an estimated 279,489 more households now face a barrier". */
  householdsWorse: (moreBlocked: number, fewerEligible: number) => {
    const parts = [
      moreBlocked > 0 ? `${plural(moreBlocked, 'more household now faces', 'more households now face')} a barrier` : '',
      fewerEligible > 0 ? `${plural(fewerEligible, 'fewer household', 'fewer households')} can claim` : '',
    ].filter(Boolean);
    return `an estimated ${parts.join(', and ')}`;
  },
  onlyHouseholdsWorse: (clause: string) => `No test citizen lost their claim, but ${clause}.`,
  sentence: (clause: string) => `${clause.charAt(0).toUpperCase()}${clause.slice(1)}.`,
  regressions: (count: number) => `${plural(count, 'regression', 'regressions')} detected. Review ${count === 1 ? 'it' : 'them'} below.`,
  impactTitle: 'Estimated households facing barriers',
  citizensTitle: 'Evaluated citizen scenarios facing barriers',
  /** When households were assumed to qualify, each side is an upper bound, so the change is said as a change in the
   * bounds, never as households that now face, or no longer face, a barrier. */
  upperBoundTitle: 'Upper bound of households facing barriers',
  headlineBoundLower: (count: number, version: number) => `The upper bound of households facing a barrier is ${count.toLocaleString('en-GB')} lower than in version ${version}`,
  headlineBoundHigher: (count: number, version: number) => `The upper bound of households facing a barrier is ${count.toLocaleString('en-GB')} higher than in version ${version}`,
  boundLower: (count: number) => `The upper bound is ${count.toLocaleString('en-GB')} lower.`,
  boundHigher: (count: number) => `The upper bound is ${count.toLocaleString('en-GB')} higher.`,
  boundSame: 'The upper bound did not change.',
  /** How the modelled households got worse, as a clause, when households were assumed to qualify. */
  boundWorse: (count: number) => `the upper bound of households facing a barrier rose by ${count.toLocaleString('en-GB')}`,
  before: (version: number) => (version === 1 ? 'Before · Version 1, as uploaded' : `Before · Version ${version}`),
  after: (version: number) => `After · Version ${version}, amended`,
  openLaterDraft: (later: number) => `Open version ${later}`,
  ofModelled: (pct: number) => `${pct.toLocaleString('en-GB', { maximumFractionDigits: 1 })}% of modelled households`,
  ofScenarios: (total: number) => `of ${plural(total, 'evaluated scenario', 'evaluated scenarios')}`,
  fewer: (count: number, pct: number | null) =>
    `${plural(count, 'fewer household is', 'fewer households are')} estimated to face a barrier${pct === null ? '' : ` (${pct.toLocaleString('en-GB', { maximumFractionDigits: 1 })}% reduction)`}.`,
  more: (count: number) => `${plural(count, 'more household is', 'more households are')} estimated to face a barrier.`,
  same: 'The estimated number of households facing a barrier did not change.',
  /** Under a headline that already says how many fewer: "A 75% reduction from version 1." */
  reduction: (pct: number, version: number) => `A ${pct.toLocaleString('en-GB', { maximumFractionDigits: 1 })}% reduction from version ${version}.`,
  fewerScenarios: (count: number) => `${plural(count, 'fewer scenario faces', 'fewer scenarios face')} a barrier.`,
  moreScenarios: (count: number) => `${plural(count, 'more scenario faces', 'more scenarios face')} a barrier.`,
  sameScenarios: 'The same number of scenarios face a barrier.',
  modelledNote: (households: number) =>
    `Modelled estimate, not a count: if the 10,000 synthetic OpenDOSM profiles reflect the ${plural(households, 'household', 'households')} in the states you chose, this is how many would face a barrier. Both versions use the same profiles and weights.`,
  scenarioNote: 'The same test citizens, replayed on both versions. Population estimates are not available for this retest.',
  resolutionTitle: 'Issue resolution',
  /** Under the section title: how many issues the table lists, and how many of them the version set out to fix. */
  resolutionLead: (total: number, version: number, targeted: number) => {
    const all = `${plural(total, 'issue', 'issues')} after version ${version}.`;
    if (targeted === 0) return all;
    if (targeted === total) return `${all} Version ${version} set out to fix all of them.`;
    return `${all} Version ${version} set out to fix ${targeted} of them, marked Targeted.`;
  },
  resolved: 'Issues fixed',
  remaining: 'Issues still open',
  newIssues: 'New issues',
  regressionsDetected: 'Regressions',
  targeted: 'Targeted',
  issueColumn: 'Issue',
  statusColumn: 'Status',
  evidenceColumn: 'Evidence',
  witnessMove: (before: number, after: number) => `Test citizens with this barrier: ${before} → ${after}`,
  regressionTitle: 'Regression analysis',
  regressionNone: 'Nobody who could claim before loses the claim in this version.',
  regressionLead: (count: number) =>
    `${plural(count, 'test citizen who could claim before can', 'test citizens who could claim before can')} no longer claim. Decide whether each change is intended.`,
  /** The action bar's status, counted the way Issues counts its Open view: "7 open issues". */
  openLine: (count: number) => (count === 0 ? 'No open issues' : `${plural(count, 'open issue', 'open issues')}`),
  backToIssues: 'Back to Issues',
  why: 'Why',
  detailsTitle: 'Details',
  changesTitle: 'Clause changes',
  transitionsTitle: 'How each test citizen moved',
  methodologyTitle: 'Methodology',
  methodology: [
    'The retest replays every test citizen from the original assessment, including later test rounds, on both versions with the rules engine, so the same wording always gives the same result.',
    'Population estimates use the same 10,000 synthetic OpenDOSM profiles, seed and household weights for every version, so a difference comes from the amendment, not from sampling.',
    'Each issue\'s status comes from the evidence: Fixed when its barrier no longer occurs, Open when it persists, Reopened when a fixed barrier returns, New when first found, Regression when someone who could claim before now hits it, and Unverified when the rules cannot decide.',
  ],
  rationale: (ids: readonly string[]) => `Addresses ${joinNames(ids)}`,
} as const;

/** The inline clause diff on Refine and Results: its tab and the key to its marks. */
export const diffResultsWords = {
  tab: (clauseId: string, page: number | undefined, from: number, to: number) =>
    [`Clause ${clauseId}`, page === undefined ? '' : `page ${page}`, `version ${from} to ${to}`].filter(Boolean).join(' · '),
  legendRemoved: 'Struck through',
  legendFrom: (version: number) => `: removed from version ${version}`,
  legendAdded: 'Underlined',
  legendIn: (version: number) => `: added in version ${version}`,
} as const;

/** The counts on the "How each test citizen moved" tab, worded apart from the issue counts above them. */
export const movedWords = {
  label: 'How the test citizens moved',
  canClaimNow: 'Can claim now',
  /** Under Can claim now, which counts only Blocked → Can claim, so it never reads as the chart's Can claim total. */
  canClaimNowFrom: (fromVersion: number) => `Were Blocked in version ${fromVersion}`,
  stillBlocked: 'Still blocked',
  /** Under Still blocked, which counts only Blocked → Blocked, so it never reads as the chart's Blocked total. */
  stillBlockedFrom: (fromVersion: number, toVersion: number) => `Blocked in versions ${fromVersion} and ${toVersion}`,
  regressions: 'Regressions',
  newIssues: 'New issues',
} as const;

/** The warning over the regressions: who can no longer claim, naming at most three. */
export function lostClaimTitle(names: readonly string[]): string {
  if (names.length <= 3) return `${joinNames(names)} can no longer claim.`;
  return `${names.slice(0, 3).join(', ')} and ${plural(names.length - 3, 'other test citizen', 'other test citizens')} can no longer claim.`;
}

/** Results before its version is retested. */
export const pendingWords = {
  body: 'A retest replays the same test citizens on the new wording.',
} as const;

/** Refine (step 5): the retested state, the per-issue editor's action bar and its expected effect. */
export const refineStepWords = {
  retestedTitle: (version: number) => `Version ${version} is retested`,
  retestedBody: (clauseIds: readonly string[], version: number) =>
    `${clauseIds.length === 1 ? 'Clause' : 'Clauses'} ${joinNames(clauseIds)} changed in version ${version}. See what the change fixed on Results, then write it up on Report.`,
  retestedNoClauses: (version: number) => `See what version ${version} fixed on Results, then write it up on Report.`,
  changedTitle: (version: number) => `What version ${version} changed`,
  seeResults: 'See results',
  /** In place of an expected effect when no suggestion gave one: what the retest will look at for this citizen. */
  retestChecks: 'The retest checks',
  getsPast: (name: string, clauseId: string) => `whether ${name} gets past clause ${clauseId}.`,
  /** Above the confirmed wording in a draft card, which marks the officer's change as they type. */
  wordingOf: (version: number, changed: boolean) => (changed ? `Version ${version}, your change marked` : `Version ${version}`),
  /** Above a suggestion, marked against the confirmed wording it would replace. */
  suggestedMarked: (version: number) => `Suggested wording, changes from version ${version} marked`,
} as const;

/** Step 6: the "who moved" outcome flow chart and "Play as this citizen" controls on Results. */
export const flowChartWords = {
  title: 'How test citizens moved',
  svgLabel: (total: number, from: number, to: number) =>
    `How ${plural(total, 'test citizen', 'test citizens')} moved from version ${from} to version ${to}`,
  versionColumn: (version: number) => `Version ${version}`,
  /** Screen-reader and button name for one band, e.g. "33 test citizens: Blocked to Unclear". */
  bandLabel: (count: number, before: string, after: string) =>
    `${plural(count, 'test citizen', 'test citizens')}: ${before} to ${after}`,
  bandHeading: (count: number, before: string, after: string) =>
    `${plural(count, 'test citizen', 'test citizens')}: ${before} → ${after}`,
  selectHint: 'Select any band to inspect the test citizens who made that move.',
  /** Under the chart when a band leaves Can claim for Blocked or Not covered: the moves the Regressions card counts,
   * less the intended ones. Destinations are outcome words, as in ["Blocked", "Not covered by this policy"]. */
  lostClaimNote: (destinations: readonly string[]) =>
    `This chart counts every move, so Can claim to ${destinations.join(' or ')} can be higher than the Regressions card, which leaves out intended changes.`,
  /** Under the chart when a band leaves Can claim for Unclear, a move no card above counts. */
  unclearNote: 'No card above counts Can claim to Unclear, because only moves to Blocked or Not covered by this policy are regressions.',
  /** Under the chart when the reading has facts the app can't check: test citizens, never households. */
  assumedNote:
    "Who qualifies depends on facts the app can't check. Those test citizens are assumed to qualify only to test the later steps, so one who clears every barrier shows as Unclear, not Can claim.",
  sampledNote: (shown: number, total: number) =>
    `Showing ${shown.toLocaleString('en-GB')} evenly sampled dots for ${total.toLocaleString('en-GB')} test citizens.`,
  replay: 'Replay',
  replayLabel: 'Replay how test citizens moved',
  clear: 'Clear',
  andMore: (count: number) => `and ${count.toLocaleString('en-GB')} more`,
  playAsCitizen: 'Play as this citizen',
  playAsCitizenFor: (name: string) => `Play as this citizen, ${name}`,
  playShort: 'Play',
  /** Accessible name for the compact table button: "Play as <name>". */
  playAsNamed: (name: string) => `Play as ${name}`,
  actionColumn: 'Explore',
  empty: 'No test citizens were replayed in this retest.',
} as const;
