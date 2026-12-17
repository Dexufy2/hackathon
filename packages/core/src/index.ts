// Public door of @civic/core: named re-exports only.
export type { Result } from './types/result.js';
export { ok, fail } from './types/result.js';

export type {
  ClauseId, Clause, Channel, NumField, Condition, ChoiceCondition, PolicyRule, ClauseStatus,
  ClauseReading, Question, PolicyModel, ReadingChunk,
} from './types/policy.js';
export {
  ClauseSchema, ChannelSchema, NumFieldSchema, ConditionSchema, PolicyRuleSchema, ClauseStatusSchema,
  ClauseReadingSchema, QuestionSchema, PolicyModelSchema, ReadingChunkSchema,
} from './types/policy.js';

export type {
  StateCode, HouseholdType, Citizenship, FactKey, FactValue, Fact,
  AgeBand, EmploymentStatus, PovertyStatus, CitizenStateContext, CitizenProfile,
  Citizen, CitizenProposal,
} from './types/citizen.js';
export {
  StateCodeSchema, HouseholdTypeSchema, CitizenshipSchema, FactKeySchema, FactValueSchema, FactSchema,
  AgeBandSchema, EmploymentStatusSchema, PovertyStatusSchema, CitizenStateContextSchema, CitizenProfileSchema,
  CitizenSchema, CitizenProposalSchema,
} from './types/citizen.js';

export type { Outcome, JourneyStep, SimulationNote, Journey, UnknownCauseKind } from './types/journey.js';

export type {
  ImpactMethod, OutcomeCount, OutcomeBreakdown, StateImpact, VulnerableGroupKey, VulnerableGroupImpact,
  PopulationImpact, StateImpactDelta, ImpactDelta, AssumedCoverage,
} from './types/impact.js';
export {
  ImpactMethodSchema, OutcomeCountSchema, OutcomeBreakdownSchema, StateImpactSchema, VulnerableGroupKeySchema,
  VulnerableGroupImpactSchema, PopulationImpactSchema, StateImpactDeltaSchema, ImpactDeltaSchema, AssumedCoverageSchema,
} from './types/impact.js';

export type { Severity, IssueKind, IssueStatus, Issue } from './types/issue.js';

export type { FactorKey, Factor, Situation, CoverageReport } from './types/coverage.js';

export type { ChangeIntent, TransitionKind, Transition, ChangeDecision, RetestResult } from './types/retest.js';

export type {
  ProposedAmendment, AmendmentDraft, VersionAmendment, IssueVerdict, VerdictBasis, IssueOutcome, VersionImpact, RetestImpacts,
} from './types/remediation.js';

export type {
  PercentileBin, Provenance, IncomeStats, PovertyStats, InflationStats, DemographicsStats,
  LabourStats, EducationStats, HealthcareBedsStats, HealthcareStaffStats, EconomyStats,
  StateDomains, StateData, NationalData, DataPack,
} from './types/dataPack.js';
export {
  PercentileBinSchema, ProvenanceSchema, IncomeStatsSchema, PovertyStatsSchema, InflationStatsSchema,
  DemographicsStatsSchema, LabourStatsSchema, EducationStatsSchema, HealthcareBedsStatsSchema,
  HealthcareStaffStatsSchema, EconomyStatsSchema, StateDomainsSchema, StateDataSchema,
  NationalDataSchema, DataPackSchema,
} from './types/dataPack.js';

export type { PolicyVersion, Population, Run, AiCall, FixSuggestion, Project, RunResponse, AiCallResponse, ProjectResponse, ReportLanguage, SavedReport } from './types/project.js';
export { REPORT_LANGUAGES } from './types/project.js';

export { splitClauses } from './utils/clauseSplitter.js';
export type { ChunkOptions } from './utils/clauseChunker.js';
export { estimateTokens, estimateClauseTokens, chunkClauses, splitChunkInHalf } from './utils/clauseChunker.js';
export type { ReadingCheck } from './utils/readingCheck.js';
export { verifyQuote, checkReading } from './utils/readingCheck.js';
export { evaluateEligibility, findRoute, isUncheckable, splitEligibility } from './utils/rulesEngine.js';
export { runJourney } from './utils/journeyRunner.js';
export { uncheckedDetail } from './utils/journeyDetails.js';
export { fixtureModel, fixtureCitizens } from './utils/testFixtures.js';
export type { SkasRun, SkasRunAnswer, SkasRunIssue } from './utils/skasRunFixture.js';
export { skasRun } from './utils/skasRunFixture.js';
export type { BudiMadaniSample } from './utils/budiMadaniFixture.js';
export { budiMadani } from './utils/budiMadaniFixture.js';
export type { StrSaraSample } from './utils/strSaraFixture.js';
export { strSara } from './utils/strSaraFixture.js';
export type { ModelledRules } from './utils/unmodelledRules.js';
export { noteNotModelled, settleStatus, splitUnmodelled } from './utils/unmodelledRules.js';
export {
  NAMED_FACTS, UNCHECKABLE_FACTS, askAboutNamedFacts, markUnchecked, noteUncheckable, uncheckableFacts, withoutRepeats,
} from './utils/readingSafetyNet.js';
export type { GuardedSteps } from './utils/channelEvidence.js';
export { guardStepChannels, isDeadlineOnly, namesChannel } from './utils/channelEvidence.js';
export type { PairwiseFactor } from './utils/pairwise.js';
export { generatePairwise } from './utils/pairwise.js';
export { MIN_TEST_AGE, buildFactorCatalogue, levelOf, listSituations, measureCoverage, reachableAgeBands } from './utils/coverage.js';
export type { CaseOptions } from './utils/citizenFactory.js';
export { casesToCitizens, describeCitizen } from './utils/citizenFactory.js';
export type { PickedName } from './utils/malaysianNames.js';
export { pickName, pickNameForSex } from './utils/malaysianNames.js';
export type { StratifiedOptions } from './utils/stratifiedCitizens.js';
export { allocateStateCounts, generateStratifiedCitizens } from './utils/stratifiedCitizens.js';
export type { PopulationImpactInput, MicrosimulationOptions } from './utils/populationImpact.js';
export {
  DEFAULT_MICROSIM_COUNT, MICROSIM_CAVEAT, computePopulationImpact, runStatisticalMicrosimulation, computeImpactDelta,
} from './utils/populationImpact.js';
export { severityFor, issueKeyOf, groupIssues } from './utils/issueGrouping.js';
export { compareVersions } from './utils/retestCompare.js';
export type { ClauseGroup, RawAmendment, CheckedPlan } from './utils/amendmentPlan.js';
export { groupIssuesByClause, checkAmendmentPlan, cleanIntents, namesNotInPolicy } from './utils/amendmentPlan.js';
export type { ResolveInput, OutcomeSummary } from './utils/issueResolution.js';
export { resolveIssueOutcomes, applyIssueOutcomes, countRegressions, fixRetested, isWorse, retestOutcomes, retestSummary, summarizeOutcomes } from './utils/issueResolution.js';
export type { VersionRow, BarrierSide, BarrierComparison } from './utils/versionHistory.js';
export { statusInVersion, versionHistory, compareBarriers } from './utils/versionHistory.js';
export { CITIZENSHIP_NAMES, FACT_LABELS, STATE_NAMES } from './utils/factLabels.js';
export type { ShareRange, HouseholdRange } from './utils/impactEstimate.js';
export { estimateShareBelow, estimateHouseholds } from './utils/impactEstimate.js';
export type { PolicyDomain, StateIndicator } from './utils/policyDomains.js';
export { POLICY_DOMAINS, DOMAIN_LABELS, selectRelevantDomains, extractStateIndicators } from './utils/policyDomains.js';
export type { IncomeLimit, StateEvidence } from './utils/stateEvidence.js';
export { EVIDENCE_UNKNOWNS, confirmedModel, findIncomeLimit, describeState } from './utils/stateEvidence.js';
export type { NormalisedValue, RejectedRow, RowsOutcome } from './utils/csvCitizens.js';
export { normaliseValue, guessMapping, isBlankRow, rowsToCitizens } from './utils/csvCitizens.js';
export type { IncomeLevel, AccessLevel, SituationCell } from './utils/situationCells.js';
export { situationCells } from './utils/situationCells.js';
export { isNounStep, stepWords } from './utils/journeyDetails.js';
export { readableIssueTitle, readableJourneyStep } from './utils/readableWording.js';
export type { IssueTally } from './utils/issueTally.js';
export { isOpenIssue, issueTally, issuesSeenIn } from './utils/issueTally.js';
