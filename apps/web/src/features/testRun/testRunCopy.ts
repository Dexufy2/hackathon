import type { FactorKey, Outcome, PopulationImpact } from '@civic/core';
import { assumedCoverageWords } from '@constants/copy';
import { canClaimUnknown, factList, isUpperBound } from '@utils/assumedCoverage';

// Feature-local words for Step 3 (Test): the simulation-in-progress panel, the completed overview and its five tabs.
// Kept here rather than in constants/copy.ts so Step 3 can change without touching shared copy. Modelled outcomes are
// always written conditionally ("could face barriers"), synthetic citizens are always called synthetic, and each
// figure names the kind of evidence it is (see evidenceWords).

/** Formats a whole number the British way, as in 1,489,300. */
export function formatCount(value: number): string {
  return Math.round(value).toLocaleString('en-GB');
}

/** Formats a share to one decimal place, as in 4.0%. */
export function formatPct(pct: number): string {
  return `${pct.toFixed(1)}%`;
}

/** Writes a count with its noun, as in "1 citizen" or "124 citizens". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

// The facts are listed by the one helper the household estimate's wording uses too.
export { factList };

/** Writes an elapsed time in seconds as "45 s", "2 min 05 s" or "1 h 02 min". */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s} s`;
  const minutes = Math.floor(s / 60);
  if (minutes < 60) return `${minutes} min ${String(s % 60).padStart(2, '0')} s`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

/** Writes a timestamp as "8 Dec 2026, 14:05:09" in the officer's own time zone. */
export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** Writes a time of day as "14:05:09". */
export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** The five kinds of evidence Step 3 tells apart (Part D). */
export type EvidenceKind = 'official' | 'modelled' | 'simulated' | 'potential' | 'reviewed';

export const evidenceWords: Record<EvidenceKind, { label: string; meaning: string }> = {
  official: { label: 'Official data', meaning: 'Observed demographic statistics published by DOSM.' },
  modelled: { label: 'Modelled estimate', meaning: 'Estimated population-level impact from the statistical model.' },
  simulated: { label: 'Simulated scenario', meaning: 'A potential individual experience. Synthetic, not a real person.' },
  potential: { label: 'Potential finding', meaning: 'Needs supporting evidence or validation before it is relied on.' },
  reviewed: { label: 'Reviewed finding', meaning: 'Accepted through human judgement.' },
};

/** The four outcomes with the one definition every Step 3 screen uses. */
export const outcomeDefinitions: Record<Outcome, { label: string; definition: string }> = {
  route_open: { label: 'Can claim', definition: 'Meets the modelled eligibility and access requirements.' },
  blocked: { label: 'Blocked', definition: 'Meets, or is assumed to meet, the eligibility conditions as modelled, but faces a barrier to claiming.' },
  excluded: { label: 'Not covered', definition: "Falls outside the policy's eligibility or scope as modelled. Not in itself a policy failure." },
  unknown: { label: 'Unclear', definition: 'Cannot be reliably classified from the confirmed rules and available information.' },
};

/** Outcome order on every Step 3 screen. */
export const OUTCOME_ORDER: Outcome[] = ['route_open', 'blocked', 'excluded', 'unknown'];

/** The bar legend's words for shares that rest on households assumed to qualify; empty when none was. */
export function assumedShareTexts(impact: PopulationImpact): Partial<Record<Outcome, string>> {
  return {
    ...(canClaimUnknown(impact) ? { route_open: assumedCoverageWords.canClaimShort } : {}),
    ...(isUpperBound(impact) ? { blocked: assumedCoverageWords.shareUpTo(impact.overall.blocked.pct) } : {}),
  };
}

/** Plain words for one factor level, as in "Income below RM5,000" or "Cannot use the app". */
export function levelWords(factor: FactorKey, level: string, limits: { income?: number; age?: number }, stateName: (code: string) => string): string {
  const income = limits.income === undefined ? 'the limit' : `RM${formatCount(limits.income)}`;
  const age = limits.age === undefined ? 'the age limit' : `age ${limits.age}`;
  const bands: Record<string, (subject: string) => string> = {
    below: (subject) => `Below ${subject}`,
    at: (subject) => `At ${subject}`,
    above: (subject) => `Above ${subject}`,
  };
  switch (factor) {
    case 'incomeBand': return bands[level]?.(`income limit ${income}`) ?? level;
    case 'ageBand': return bands[level]?.(age) ?? level;
    case 'appAccess': return { usable: 'Can use the app', not_usable: 'Cannot use the app', unknown: 'App access not known' }[level] ?? level;
    case 'counterReachable': return level === 'true' ? 'Can reach a counter' : 'Cannot reach a counter';
    case 'hasHelper': return level === 'true' ? 'Has someone to help' : 'No one to help';
    case 'onRecipientList': return level === 'true' ? 'On the recipient list' : 'Not on the recipient list';
    case 'actsOnDay': return level === 'in_window' ? 'Acts before the deadline' : 'Acts after the deadline';
    case 'state': return stateName(level);
  }
}

/** Each scenario dimension's name. */
export const factorNames: Record<FactorKey, string> = {
  incomeBand: 'Household income',
  ageBand: 'Age',
  appAccess: 'App access',
  counterReachable: 'Counter access',
  hasHelper: 'Help from someone else',
  onRecipientList: 'Recipient list',
  actsOnDay: 'Timing',
  state: 'Region',
};

export const progressWords = {
  pageTitle: 'Testing your policy',
  heading: 'Evaluating your policy',
  lead: 'Discovering potential barriers and unintended consequences.',
  status: {
    initialising: 'Preparing simulation',
    running: 'Simulation running',
    reconnecting: 'Reconnecting',
    finishing: 'Opening results',
  },
  roundOf: (round: number) => `Round ${round} of up to 3`,
  /** The determinate bar's label: what the percentage measures, never the whole run. */
  stageMeasure: (completed: number, total: number) => `${formatCount(completed)} of ${formatCount(total)} citizen journeys simulated`,
  indeterminate: 'Progress through this stage cannot be measured; the current stage is shown below.',
  elapsed: (text: string) => `Elapsed ${text}`,
  elapsedLabel: 'Elapsed time',
  progressLabel: 'Simulation progress',
  reconnecting: 'Lost touch with the running simulation. Reconnecting. Results are saved after every round, and reopening this page does not start another run.',
  finishing: 'The simulation has finished. Opening the overview.',
  statistical: {
    heading: 'Statistical modelling',
    households: (count: number) => formatCount(count),
    unit: 'Synthetic households',
    source: 'OpenDOSM',
    method: 'Statistical modelling and rule evaluation',
  },
  ai: {
    heading: 'AI citizen simulation',
    unit: 'Citizen journeys evaluated',
    source: 'Amazon Bedrock',
    method: 'Generative AI reasoning on data-grounded synthetic profiles',
    simulating: (completed: number, total: number) => `${formatCount(completed)} / ${formatCount(total)}`,
    simulatingNote: 'Round 1 profiles simulated so far. Later rounds may add citizens.',
    addedNote: (added: number) => `Includes ${plural(added, 'AI-proposed edge case')} from later rounds.`,
  },
  engineStatus: {
    pending: 'Pending',
    running: 'In progress',
    done: 'Complete',
    not_used: 'Not used',
    unavailable: 'Not available',
  },
  notUsedPrivate: 'Uploaded lists are tested as given, not weighted to the population.',
  stagesHeading: 'Simulation stages',
  stages: {
    population: { label: 'Population preparation', description: 'Building a population using demographic data' },
    initial: { label: 'Initial citizen testing', description: 'Evaluating how individuals experience the policy' },
    statistical: { label: 'Statistical estimation', description: 'Estimating the scale of potential impacts' },
    edge: { label: 'Edge-case discovery', description: 'Investigating overlooked circumstances' },
    further: { label: 'Further investigation', description: 'Examining remaining policy vulnerabilities' },
    consolidation: { label: 'Consolidation', description: 'Organising findings and supporting evidence' },
  },
  stageStatus: {
    done: 'Complete',
    active: 'In progress',
    pending: 'Pending',
    not_required: 'Not required',
    not_run: 'Not run',
    not_used: 'Not used',
  },
  roundsHeading: 'Testing rounds',
  rounds: [
    { label: 'Round 1', objective: 'Initial assessment', detail: 'Establish baseline outcomes and initial scenario coverage' },
    { label: 'Round 2', objective: 'Edge-case discovery', detail: 'Investigate gaps and overlooked circumstances' },
    { label: 'Round 3', objective: 'Further investigation', detail: 'Explore remaining vulnerabilities and unresolved cases' },
  ],
  roundStatus: {
    done: 'Complete',
    active: 'In progress',
    pending: 'Pending',
    not_required: 'Not required',
    not_run: 'Not run',
    stopped: 'Stopped',
  },
  detailsToggle: 'Execution details',
  details: {
    runId: 'Run ID',
    version: 'Policy version',
    population: 'Population',
    profiles: 'Statistical profiles',
    models: 'AI models',
    round: 'Current round',
    evaluations: 'Citizen evaluations',
    elapsed: 'Elapsed time',
    notSaved: 'Not saved yet',
    notRecorded: 'Recorded after each round',
  },
  stop: 'Stop simulation',
  stopTitle: 'Stop the simulation?',
  stopBody: 'Results from the rounds already finished are kept. A new run is needed to complete testing.',
  stopConfirm: 'Stop simulation',
  stopFailed: (message: string) => `We couldn't stop the simulation: ${message}`,
} as const;

/** The words after a group's share, split out so the share can be set as a figure. */
export const overviewGroupWords = { couldFace: 'could face barriers' } as const;

export const overviewWords = {
  pageTitle: 'Simulation overview',
  status: { done: 'Simulation completed', incomplete: 'Partially completed', empty: 'Not run yet' },
  /** How many potential issues this run's version's test found, fixed since or not. */
  issuesHeadline: (count: number, version: number) =>
    (count === 0 ? 'No potential issues identified in what was tested' : `${plural(count, 'potential issue')} found in version ${version}`),
  /** Under the headline, when a later version's retest has fixed some of them. */
  fixedSince: (fixed: number) => `${formatCount(fixed)} fixed since in a later version.`,
  criticalLine: (critical: number) => {
    if (critical === 0) return 'None of them is critical.';
    return critical === 1 ? '1 critical finding requires attention.' : `${formatCount(critical)} critical findings require attention.`;
  },
  clearLine: 'Check the scenario coverage and limitations before relying on this.',
  stoppedHeadline: 'Testing stopped before it finished',
  stoppedLine: 'No potential issues were found in the part that ran. Resume the run before relying on these results.',
  /** A finished run where every citizen came out Unclear: nothing was decided, so it is not a clean pass. */
  undecidedHeadline: 'Nothing could be decided in what was tested',
  undecidedLine: (unchecked: string[]) => (unchecked.length > 0
    ? `Every citizen's outcome is Unclear. The app can't check: ${factList(unchecked)}.`
    : "Every citizen's outcome is Unclear. Check the Scenario coverage tab to see what was tested."),
  blockedSentence: (households: number, pct: number) =>
    `An estimated ${formatCount(households)} households (${formatPct(pct)}) could face barriers under the current simulation assumptions.`,
  /** In place of the blocked sentence and the group figures, when the household estimate decided no household. They
   * speak of the estimate only: the citizens' journeys may still decide outcomes and find issues. */
  undecidedBarriers: "Barriers could not be estimated for households, because every household's outcome in this estimate is Unclear.",
  undecidedGroups: "Group figures are not shown, because every household's outcome in this estimate is Unclear.",
  reviewIssues: 'Review issues',
  openReport: 'Go to Report',
  viewMethodology: 'View methodology',
  tabsLabel: 'Simulation results',
  tabs: {
    overview: 'Overview',
    population: 'Population impact',
    citizens: 'Citizen journeys',
    coverage: 'Scenario coverage',
    run: 'Run details',
  },
  impactHeading: 'Estimated population impact',
  impactBasis: (total: number, places: string, year: number) => `Of ${formatCount(total)} households in ${places} · DOSM ${year}`,
  distributionLabel: 'Impact distribution',
  sampleHeading: 'Outcomes across simulated citizens',
  sampleBasis: (count: number) => `${plural(count, 'synthetic citizen')}. A count of scenarios, not a population estimate.`,
  noEstimate: 'No population estimate for this run.',
  noEstimateWhy: {
    private: 'Uploaded lists are tested as given and are not weighted to the population.',
    missing: 'This run did not produce a statistical estimate, so only simulated citizens are shown.',
  },
  groupsHeading: 'Most affected groups',
  groupsNote: 'Groups overlap, so their figures are not added together.',
  groupBlocked: (pct: number) => `${formatPct(pct)} ${overviewGroupWords.couldFace}`,
  coverageHeading: 'Simulation coverage',
  coverageHouseholds: 'Synthetic households',
  coverageCitizens: 'Citizen journeys',
  coverageRounds: 'Rounds completed',
  scenariosLine: (tested: number, testable: number, inconclusive: number) =>
    `${formatCount(tested)} of ${formatCount(testable)} testable scenarios tested${inconclusive > 0 ? `, ${formatCount(inconclusive)} with only Unclear outcomes` : ''}`,
  noDataLine: (count: number) => `${plural(count, 'scenario')} cannot be measured with the available data`,
  evidenceHeading: 'Evidence status',
  evidenceConfirmed: (count: number) => `${formatCount(count)} confirmed by the policy rules`,
  evidenceJudgement: (count: number) => `${formatCount(count)} ${count === 1 ? 'requires' : 'require'} human judgement`,
  evidenceReviewed: 'None reviewed yet. Findings are reviewed in Step 4.',
  limitsHeading: 'Not modelled in this run',
  limitsLead: 'These requirements could not be written as checkable rules, so no outcome above applies them.',
  clauseLimit: (clauseId: string, summary: string) => `Clause ${clauseId}: ${summary}`,
  incomplete: {
    cancelled: 'The simulation was stopped before it finished.',
    /** A run stopped by a usage or spending limit is told in the same neutral words as any other stop. */
    budget: 'The simulation stopped before it finished.',
    other: 'The simulation stopped before it finished.',
    kept: (rounds: number) => (rounds === 0
      ? 'No round finished, so there are no results yet.'
      : `Results from ${plural(rounds, 'completed round')} are kept below. Rounds that did not run are marked Not run.`),
    reason: (reason: string) => `Reason: ${reason}`,
  },
  emptyHeading: 'No simulation yet',
  empty: 'Nothing tested yet.',
  /** The top bar's line: which version this test ran on, said as a test so it never reads as the current version. */
  statusLine: (name: string, version: number) => `${name} · Test of version ${version}`,
  /** Under the headline when a later version exists, as in Prepare: why this test names an older version. */
  versionNote: (version: number, latest: number) => `This test ran on version ${version}. Version ${latest}, the latest, was made in Refine.`,
  /** The action bar's way back. */
  back: 'Back to Population',
  emptyBody: 'Go to Population and press Start simulation.',
  emptyAction: 'Go to Population',
} as const;

export const populationWords = {
  distributionHeading: 'Outcome distribution',
  definitionColumn: 'Definition',
  outcomeColumn: 'Outcome',
  householdsColumn: 'Estimated households',
  shareColumn: 'Share',
  profilesColumn: 'Profiles',
  groupsHeading: 'Vulnerable groups',
  groupsLead: 'Groups overlap: one household can be in several. Do not add the rows together.',
  groupColumn: 'Population group',
  projectedColumn: 'Projected households',
  canClaimColumn: 'Can claim',
  blockedColumn: 'Blocked',
  sortBy: (column: string) => `Sort by ${column}`,
  geographyHeading: 'Geographic analysis',
  geographyLead: 'State-level estimates for the regions in this run.',
  stateColumn: 'State',
  notCoveredColumn: 'Not covered',
  unclearColumn: 'Unclear',
  methodHeading: 'Methodology and denominators',
  method: {
    denominator: 'Denominator',
    denominatorValue: (total: number, places: string) => `${formatCount(total)} households in ${places}`,
    dataset: 'Datasets',
    datasetValue: 'DOSM household profiles by state (hh_profile_state), household income percentiles (HIES), population and digital access by state',
    year: 'Dataset year',
    profiles: 'Synthetic profiles',
    profilesValue: (count: number) => `${formatCount(count)} OpenDOSM-stratified synthetic households`,
    weighting: 'Weighting',
    weightingValue: "Each synthetic profile counts for its state's household total divided by the profiles drawn in that state.",
    intervals: 'Uncertainty',
    intervalsValue: 'No confidence intervals are shown: the method does not support them. Treat every figure as conditional on the synthetic population model.',
    evaluation: 'Rule evaluation',
    evaluationValue: 'Every profile is walked through the confirmed rules by the same deterministic engine as the citizen journeys.',
  },
  noEstimate: 'There is no statistical estimate for this run.',
} as const;

export const journeyWords = {
  heading: 'Citizen journeys',
  count: (count: number) => plural(count, 'simulated citizen'),
  syntheticNote: 'Every citizen here is synthetic: an analytical scenario built from OpenDOSM distributions or proposed by the AI, not a real person or an observed case.',
  search: 'Search citizens',
  searchPlaceholder: 'Search by name, ID or circumstance',
  region: 'Region',
  allRegions: 'All regions',
  outcome: 'Outcome',
  allOutcomes: 'All outcomes',
  source: 'Scenario source',
  allSources: 'All sources',
  clear: 'Clear filters',
  columns: { citizen: 'Citizen', region: 'Region', circumstance: 'Circumstance', source: 'Source', outcome: 'Outcome', details: 'Details' },
  view: 'View',
  viewCitizen: (name: string) => `View ${name}`,
  showing: (from: number, to: number, total: number) => `${formatCount(from)}–${formatCount(to)} of ${formatCount(total)}`,
  noMatch: 'No citizens match these filters.',
  previous: 'Previous',
  next: 'Next',
  page: (page: number, pages: number) => `Page ${page} of ${pages}`,
  sources: {
    stratified: 'OpenDOSM profile',
    pairwise: 'Combination test',
    architect: 'AI edge case',
    private_row: 'Uploaded row',
    officer: 'Added by officer',
  } as Record<string, string>,
  round: (round: number) => `Round ${round}`,
  circumstance: {
    standard: 'Standard application',
    unknownRegion: 'Region not known',
  },
  drawer: {
    synthetic: 'Synthetic citizen',
    close: 'Close',
    outcome: 'Outcome',
    profile: 'Demographic profile',
    journey: 'Policy journey',
    journeyVersion: (version: number) => `Walked through policy version ${version}`,
    blocking: 'Blocking clause',
    deciding: 'Deciding clause',
    clause: (clauseId: string) => `Clause ${clauseId}`,
    showPassage: 'View source passage',
    hidePassage: 'Hide source passage',
    noPassage: 'The clause text is not available for this version.',
    barriers: 'Practical barriers suggested by the AI',
    unclearNote: 'Why the AI found the clause unclear',
    consequence: 'Potential consequence',
    relatedIssue: (issueId: string) => `View related issue ${issueId}`,
    noIssue: 'No issue is linked to this citizen.',
    story: 'Lived context (AI-written)',
    fields: {
      region: 'Region', age: 'Age', sex: 'Sex', citizenship: 'Citizenship', employment: 'Employment',
      income: 'Household income', percentile: 'Income percentile', household: 'Household type', children: 'Eligible children',
      internet: 'Internet access', poverty: 'Poverty status', recipientList: 'On recipient list', counter: 'Can reach a counter',
      helper: 'Has someone to help', timing: 'Timing',
    },
    sourceWords: { data: 'Sampled from OpenDOSM', assumed: 'Assumed for this test', unknown: 'Not known' } as Record<string, string>,
    consequences: {
      route_open: (via?: string) => (via ? `Could complete the claim through ${via} under the current assumptions.` : 'Could complete the claim under the current assumptions.'),
      blocked: () => 'Could be unable to complete the claim despite meeting the eligibility conditions as modelled.',
      excluded: () => "Falls outside the policy's eligibility as modelled. This is not in itself a policy failure.",
      unknown: () => 'The outcome cannot be determined from the confirmed rules and available information.',
    },
    /** A blocked citizen who was only assumed to qualify: never said to meet the conditions. */
    blockedIfQualify: 'If they qualify, they could still be unable to complete the claim.',
    /** Why the journey went on: who is covered depends on facts the app can't check. */
    assumed: (clauseId: string, unchecked: string[]) =>
      `Assumed they qualify under clause ${clauseId}, because the app can't check ${unchecked.length > 0 ? factList(unchecked) : 'who is covered'}.`,
  },
  /** The table's short form of the assumed line, under the outcome. */
  assumedShort: 'Assumed they qualify',
} as const;

export const coverageWords = {
  heading: 'Scenario coverage',
  lead: 'A scenario is one combination of two circumstances the confirmed rules care about. Dimensions come from the confirmed policy rules and the attributes the population carries.',
  tested: 'Tested, clear outcome',
  notTested: 'Not tested',
  insufficient: 'Insufficient data',
  notApplicable: 'Not applicable',
  inconclusive: 'Inconclusive',
  definitions: {
    tested: 'At least one citizen in this scenario got a clear outcome.',
    not_tested: 'The scenario exists but no citizen was evaluated in it.',
    insufficient: 'A required attribute is not available, so the scenario cannot be measured.',
    not_applicable: 'The scenario is irrelevant to the policy, so it is not counted.',
    inconclusive: 'Citizens were evaluated, but every outcome was Unclear.',
  },
  testedOf: (testable: number) => `of ${formatCount(testable)} testable`,
  summaryLabel: 'Scenario coverage summary',
  matrixHeading: 'Scenario matrix',
  rows: 'Rows',
  columns: 'Columns',
  cellLabel: (row: string, column: string, count: number, status: string) => `${row} and ${column}: ${plural(count, 'citizen')}, ${status}`,
  tableHeading: 'Scenarios by circumstance',
  tableLead: 'The policy has fewer than two dimensions to combine, so scenarios are listed by circumstance.',
  dimensionColumn: 'Dimension',
  levelColumn: 'Circumstance',
  citizensColumn: 'Citizens',
  statusColumn: 'Status',
  uncoveredHeading: 'Scenarios not yet tested',
  uncoveredNone: 'Every testable scenario was tested.',
  noFactors: 'The confirmed rules give no dimensions to combine, so there are no scenarios to cover.',
  savedBasis: (total: number, noData: number) => `As recorded by the run: ${formatCount(total)} scenarios, ${formatCount(noData)} of them not measurable.`,
  notApplicableNone: 'None in this run: every dimension comes from a confirmed rule.',
} as const;

export const runDetailWords = {
  metaHeading: 'Run metadata',
  runId: 'Run ID',
  version: 'Policy version',
  started: 'Started',
  status: 'Status',
  statusValue: { done: 'Completed', incomplete: 'Partially completed', running: 'Running' } as Record<string, string>,
  stopReason: 'Stop reason',
  rounds: 'Rounds completed',
  populationHeading: 'Population configuration',
  mode: 'Population source',
  modeValue: { public: 'OpenDOSM public data', private: 'Uploaded list' } as Record<string, string>,
  regions: 'Regions',
  sampling: 'Sampling',
  samplingValue: (parts: string[]) => parts.join(' · '),
  statisticalHeading: 'Statistical engine',
  profiles: 'Profiles evaluated',
  weighting: 'Weighting',
  weightingValue: 'Household-weighted by state (DOSM household counts)',
  dataYear: 'Dataset year',
  notRun: 'Not run for this run',
  aiHeading: 'AI engine',
  models: 'Models',
  simulated: 'Citizens simulated by Amazon Bedrock',
  proposed: 'Edge cases proposed by the AI',
  judged: 'Unclear cases judged by the AI',
  logHeading: 'Execution log',
  logLead: 'Timestamped events recorded for this run. AI calls are recorded when a round is saved.',
  logTime: 'Time',
  logEvent: 'Event',
  logModel: 'Model',
  logStarted: 'Run started',
  logLive: 'Live update from the running job',
  limitsHeading: 'Limitations',
  noCalls: 'No AI calls were recorded for this run.',
  purposes: {
    'citizen simulation': 'Citizen journeys simulated',
    'test architect': 'Edge cases proposed',
    'citizen judgement': 'Unclear case judged',
  } as Record<string, string>,
  modelNames: (modelId: string) => {
    if (modelId.includes('nova-2-lite')) return 'Amazon Nova 2 Lite';
    if (modelId.includes('sonnet')) return 'Claude Sonnet 4.6';
    if (modelId.includes('haiku')) return 'Claude Haiku 4.5';
    return modelId;
  },
  limits: {
    syntheticOnly: 'All citizens are synthetic scenarios. No real person or observed case was used.',
    caveat: 'Population estimates are conditional on the synthetic population model and the confirmed rules.',
    assumed: 'Recipient list, counter access, helpers and timing are assumed for each profile, not observed.',
    incomplete: 'The run stopped before it finished, so coverage is incomplete.',
  },
} as const;
