import type { ApprovalStage } from '@domain/revisions';
import type { IssueVerdict, VerdictBasis } from '@civic/core';
import { usesAiLine } from '@constants/copy';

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
  openIssue: 'Open issue',
  excluded: 'Left out of this version',
  approve: (to: number) => `Approve Version ${to} & retest`,
  includedLine: (included: number, total: number) => `${included} of ${total} ${total === 1 ? 'amendment' : 'amendments'} included`,
  approveNote: 'Saves a new version and checks it automatically against your original assessment. Earlier versions stay as they are.',
  approveUsesAi: usesAiLine('Reading the amended clauses'),
  noneIncluded: 'Include at least one amendment to approve.',
  manual: 'Write amendments manually',
  statusLine: (version: number) => `Reviewing the draft of version ${version}`,
  fixCritical: (count: number) => `Fix all critical issues (${count})`,
  fixOpen: (count: number) => `Fix all open issues (${count})`,
  backToIssues: 'Back to issues',
  aiLabel: 'Suggested by AI. Not approved yet.',
} as const;

/** Step 5 before any amendments exist, and while the AI drafts them. */
export const draftWords = {
  emptyTitle: 'No amendments proposed yet',
  emptyBody: 'Choose the issues to fix on Issues, or fix every critical issue now.',
  openIssues: 'Choose issues',
  drafting: 'Drafting coordinated amendments',
  draftingBadge: 'One AI call',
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
  badge: 'No extra AI calls to retest',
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
};

/** Step 6: the executive scorecard. */
export const resultsWords = {
  headlineResolved: (count: number, critical: boolean) => {
    const kind = critical ? 'critical issue' : 'targeted issue';
    if (count === 1) return `The ${kind} is fixed`;
    if (count === 2) return `Both ${kind}s fixed`;
    return `All ${count} ${kind}s fixed`;
  },
  headlinePartial: (fixed: number, targeted: number) => `${fixed} of ${targeted} targeted issues fixed`,
  headlineNone: (version: number) => `Version ${version} did not fix the targeted issues`,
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
  before: (version: number) => `Before · Version ${version}`,
  after: (version: number) => `After · Version ${version}`,
  ofModelled: (pct: number) => `${pct.toLocaleString('en-GB', { maximumFractionDigits: 1 })}% of modelled households`,
  ofScenarios: (total: number) => `of ${plural(total, 'evaluated scenario', 'evaluated scenarios')}`,
  fewer: (count: number, pct: number | null) =>
    `${plural(count, 'fewer household is', 'fewer households are')} estimated to face a barrier${pct === null ? '' : ` (${pct.toLocaleString('en-GB', { maximumFractionDigits: 1 })}% reduction)`}.`,
  more: (count: number) => `${plural(count, 'more household is', 'more households are')} estimated to face a barrier.`,
  same: 'The estimated number of households facing a barrier did not change.',
  fewerScenarios: (count: number) => `${plural(count, 'fewer scenario faces', 'fewer scenarios face')} a barrier.`,
  moreScenarios: (count: number) => `${plural(count, 'more scenario faces', 'more scenarios face')} a barrier.`,
  sameScenarios: 'The same number of scenarios face a barrier.',
  modelledNote: (households: number) =>
    `Modelled estimate, not a count: if the 10,000 synthetic OpenDOSM profiles reflect the ${plural(households, 'household', 'households')} in the states you chose, this is how many would face a barrier. Both versions use the same profiles and weights.`,
  scenarioNote: 'The same test citizens, replayed on both versions. Population estimates are not available for this retest.',
  resolutionTitle: 'Issue resolution',
  resolved: 'Fixed',
  remaining: 'Remaining',
  newIssues: 'New issues',
  regressionsDetected: 'Regressions detected',
  issueColumn: 'Issue',
  statusColumn: 'Status',
  evidenceColumn: 'Evidence',
  witnessMove: (before: number, after: number) => `Test citizens with this barrier: ${before} → ${after}`,
  regressionTitle: 'Regression analysis',
  regressionNone: 'Nobody who could claim before loses the claim in this version.',
  regressionLead: (count: number) =>
    `${plural(count, 'test citizen who could claim before can', 'test citizens who could claim before can')} no longer claim. Decide whether each change is intended.`,
  nextTitle: 'Next actions',
  fixRemaining: (count: number) => `Fix remaining issues (${count})`,
  fixRemainingHint: 'Opens Issues with the remaining issues selected, for the next version. Prepare and Population stay as they are.',
  nothingRemaining: 'No issues remain open. Write up the results.',
  generateReport: 'Generate report',
  historyTitle: 'Version history',
  historyCaption: 'Open issues in each confirmed version, compared with Version 1 and with the version before.',
  version: 'Version',
  criticalOpen: 'Critical open',
  mediumOpen: 'Medium open',
  lowOpen: 'Low open',
  regressionsColumn: 'Regressions',
  vsBaseline: 'vs Version 1',
  vsPrevious: 'vs previous',
  baseline: 'Baseline',
  notRetested: 'Not retested',
  changeTotal: (delta: number) => (delta === 0 ? 'No change' : `${delta > 0 ? '+' : '−'}${Math.abs(delta)} open`),
  detailsTitle: 'Details',
  changesTitle: 'Clause changes',
  transitionsTitle: 'How each test citizen moved',
  methodologyTitle: 'Methodology',
  moreChecksTitle: 'More checks',
  methodology: [
    'The retest replays every test citizen from the original assessment, including later test rounds, on both versions with the rules engine. It makes no AI calls.',
    'Population estimates use the same 10,000 synthetic OpenDOSM profiles, seed and household weights for every version, so a difference comes from the amendment, not from sampling.',
    'Each issue\'s status comes from the evidence: Fixed when its barrier no longer occurs, Open when it persists, Reopened when a fixed barrier returns, New when first found, Regression when someone who could claim before now hits it, and Unverified when the rules cannot decide.',
  ],
  rationale: (ids: readonly string[]) => `Addresses ${joinNames(ids)}`,
} as const;
