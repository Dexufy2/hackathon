import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardList, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { AiCallResponse as AiCall, Citizen, Issue, PolicyModel, Population, RunResponse as Run } from '@civic/core';
import { ActionBar, ActionBarActions, ActionBarLead } from '@components/ActionBar/ActionBar';
import { Banner } from '@components/Banner/Banner';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { Button } from '@components/ui/button';
import { jobWords, testRunWords, words } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';
import { CitizenJourneysTab } from './CitizenJourneysTab';
import { journeyRows } from './citizenJourneys';
import { OverviewTab } from './OverviewTab';
import {
  citizenMix, issueSummary, modelledImpact, placesText, runCalls, runIssues, runStates, sampleOutcomes, stopKind, summaryState, uncheckedFactsOf,
  unmodelledClauses, type IssueSummary, type SummaryState,
} from './overviewFacts';
import { PopulationImpactTab } from './PopulationImpactTab';
import { RunDetailsTab } from './RunDetailsTab';
import { ScenarioCoverageTab } from './ScenarioCoverageTab';
import { SimulationProgressPanel } from './SimulationProgressPanel';
import { simulationProgress } from './runProgress';
import { latestProgress, standingOf, type RunStanding } from './runView';
import { countInconclusive, coverageSummary, runCases, scenarioFactors, statesOfCitizens } from './scenarioCoverage';
import { overviewWords, runDetailWords } from './testRunCopy';
import { TestViewTabs } from './TestViewTabs';
import { tabIds, type TestViewTab } from './testViewTabIds';
import { useAutoRouteToIssues } from './useAutoRouteToIssues';

// The Test screen (Step 3). While a simulation runs it shows the structured progress panel, built only from the job's
// events and the saved run. Once the run is saved finished or stopped it turns, on its own, into the simulation
// overview: the executive summary with the critical findings first, then five tabs with Overview selected, and the
// pinned action bar with Back to Population and the next step (Review issues, or Go to Report when nothing was found),
// in the same place as on every other step. Execution details, models and logs live in Run details, off the
// policymaker's first view. A run stopped by a usage limit is told in the same neutral words as any other stop.

export interface TestRunScreenProps {
  /** The followed job's events; empty when the screen shows a saved run. */
  events: JobEvent[];
  /** A job is being followed, even before its first event. */
  live?: boolean;
  /** The run on screen: the project's latest. */
  run?: Run;
  /** The project's test citizens. */
  citizens?: Citizen[];
  /** The policy model of the run's version. */
  model?: PolicyModel;
  /** The project's issues. */
  issues?: Issue[];
  /** The project's saved population. */
  population?: Population;
  /** The project's AI log and runs, for this run's recorded calls. */
  aiLog?: AiCall[];
  runs?: Run[];
  /** The latest confirmed version, shown before the run is saved. */
  version?: number;
  /** The project's latest version; above the run's own, the summary says which version this test ran on. */
  latestVersion?: number;
  /** The step is locked until the officer chooses who to test. */
  locked?: boolean;
  /** The way forward from the locked step: a button to the step whose work unlocks it. */
  unlockAction?: ReactNode;
  onStop?: () => void;
  stopping?: boolean;
  stopError?: string;
  onResume?: () => void;
  resuming?: boolean;
  resumeError?: string;
  onSeeIssues?: () => void;
  onOpenIssue?: (issueId: string) => void;
  /** Opens the Report, offered when the test found no issues. */
  onOpenReport?: () => void;
  onOpenPopulation?: () => void;
}

/** Shows the test run: the progress panel while running, the five-tab overview once saved finished or stopped. */
export function TestRunScreen(props: TestRunScreenProps) {
  const { events, live = false, run, citizens = [], model, issues = [], locked = false } = props;
  const standing = standingOf({ events, live, run });
  const autoRoute = useAutoRouteToIssues(standing.phase, props.onSeeIssues);
  // When the screen turns from one phase to the next (Resume, Stop, a run finishing), the control the officer used
  // is gone; the new view then takes focus onto its own first action instead of leaving it on the page.
  const [shownPhase, setShownPhase] = useState(standing.phase);
  const [moved, setMoved] = useState(false);
  if (shownPhase !== standing.phase) {
    setShownPhase(standing.phase);
    setMoved(true);
  }

  if (locked) return <LockedTest action={props.unlockAction} />;
  if (standing.phase === 'running') return <RunningView {...props} standing={standing} takeFocus={moved} />;
  if (!run || run.status === 'running') {
    if (standing.phase === 'incomplete') return <FailedRun standing={standing} {...props} />;
    return <NothingYet onOpenPopulation={props.onOpenPopulation} />;
  }
  return (
    <CompletedView
      {...props}
      run={run}
      citizens={citizens}
      model={model}
      issues={issues}
      standing={standing}
      fresh={autoRoute.active}
      takeFocus={moved}
    />
  );
}

/** The running simulation. */
function RunningView(props: TestRunScreenProps & { standing: RunStanding; takeFocus: boolean }) {
  const { events, run, standing, population, citizens = [], model, takeFocus } = props;
  const boxRef = useRef<HTMLDivElement>(null);
  useFocusOnArrival(boxRef, takeFocus);
  const progress = simulationProgress({ events, standing, progress: latestProgress(events, run), run, mode: population?.mode });
  const runCitizens = run && model ? runCases(citizens, run.journeys) : [];
  const states = runStates(run, model ? statesOfCitizens(model, runCitizens.map((item) => item.citizen)) : [], { population });
  const calls = run && props.aiLog ? runCalls(run, { aiLog: props.aiLog, runs: props.runs ?? [run] }) : [];
  const models = [...new Set(calls.map((call) => runDetailWords.modelNames(call.modelId)))];
  return (
    <div ref={boxRef} className="flex min-w-0 flex-col gap-gutter">
      <SimulationProgressPanel
        progress={progress}
        run={run}
        version={run?.version ?? props.version}
        population={population}
        places={placesText(states)}
        models={models}
        addedCitizens={runCitizens.filter((item) => item.citizen.round > 1).length}
        onStop={standing.jobRunning ? props.onStop : undefined}
        stopping={props.stopping}
        stopError={props.stopError}
        notice={standing.notice}
      />
    </div>
  );
}

interface CompletedProps extends TestRunScreenProps {
  run: Run;
  citizens: Citizen[];
  issues: Issue[];
  standing: RunStanding;
  fresh: boolean;
  takeFocus: boolean;
}

/** The completed or partially completed overview. */
function CompletedView(props: CompletedProps) {
  const { run, citizens, model, issues, population, fresh, takeFocus } = props;
  const [tab, setTab] = useState<TestViewTab>('overview');
  const methodologyRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useFocusOnArrival(boxRef, takeFocus);

  const facts = useMemo(() => {
    const cases = runCases(citizens, run.journeys);
    const caseCitizens = cases.map((item) => item.citizen);
    const factors = model ? scenarioFactors(model, caseCitizens) : [];
    const inconclusive = model ? countInconclusive(model, factors, cases) : 0;
    const states = runStates(run, model ? statesOfCitizens(model, caseCitizens) : [], { population });
    const seen = runIssues(issues, run.version, cases.length > 0);
    return {
      cases,
      factors,
      coverage: coverageSummary(run.coverage, inconclusive),
      states,
      places: placesText(states),
      issues: issueSummary(seen),
      rows: journeyRows(cases, seen),
      mix: citizenMix(cases),
      sample: sampleOutcomes(cases.map((item) => item.journey)),
      unmodelled: unmodelledClauses(model),
      calls: props.aiLog ? runCalls(run, { aiLog: props.aiLog, runs: props.runs ?? [run] }) : [],
    };
  }, [citizens, run, model, issues, population, props.aiLog, props.runs]);

  const impact = modelledImpact(run);
  const privateList = population?.mode === 'private';
  const noEstimateReason = privateList ? overviewWords.noEstimateWhy.private : overviewWords.noEstimateWhy.missing;
  const ids = tabIds(tab);

  const viewMethodology = () => {
    setTab('population');
    window.setTimeout(() => methodologyRef.current?.focus(), 0);
  };

  return (
    <div ref={boxRef} className="flex min-w-0 flex-1 flex-col gap-gutter">
      <ExecutiveSummary
        run={run}
        issues={facts.issues}
        fresh={fresh}
        versionNote={props.latestVersion && props.latestVersion > run.version ? overviewWords.versionNote(run.version, props.latestVersion) : undefined}
      />
      {run.status === 'incomplete' && <PartialNotice {...props} />}
      <section aria-label={overviewWords.tabsLabel} className="min-w-0 rounded-panel border border-hairline bg-panel">
        <div className="px-3 pt-1 sm:px-4 design:px-5">
          <TestViewTabs activeTab={tab} onChange={setTab} counts={{ citizens: facts.cases.length }} />
        </div>
        <div id={ids.panel} role="tabpanel" aria-labelledby={ids.tab} tabIndex={0} className="min-w-0 px-4 py-6 outline-none sm:px-5 design:px-6">
          {tab === 'overview' && (
            <OverviewTab
              run={run}
              impact={impact}
              issues={facts.issues}
              sample={facts.sample}
              coverage={facts.coverage}
              mix={facts.mix}
              places={facts.places}
              unmodelled={facts.unmodelled}
              onViewMethodology={viewMethodology}
            />
          )}
          {tab === 'population' && (
            <PopulationImpactTab
              impact={impact}
              places={facts.places}
              unmodelled={facts.unmodelled}
              noEstimateReason={noEstimateReason}
              methodologyRef={methodologyRef}
            />
          )}
          {tab === 'citizens' && <CitizenJourneysTab rows={facts.rows} model={model} onOpenIssue={props.onOpenIssue} />}
          {tab === 'coverage' && (
            <ScenarioCoverageTab model={model} factors={facts.factors} cases={facts.cases} coverage={run.coverage} summary={facts.coverage} />
          )}
          {tab === 'run' && (
            <RunDetailsTab
              run={run}
              impact={impact}
              population={population}
              places={facts.places}
              mix={facts.mix}
              calls={facts.calls}
              unmodelled={facts.unmodelled}
            />
          )}
        </div>
      </section>
      <NextStepBar
        hasIssues={facts.issues.found > 0}
        onBack={props.onOpenPopulation}
        onReviewIssues={props.onSeeIssues}
        onOpenReport={props.onOpenReport}
      />
    </div>
  );
}

interface NextStepBarProps {
  hasIssues: boolean;
  onBack?: () => void;
  onReviewIssues?: () => void;
  onOpenReport?: () => void;
}

/** The pinned bar: Back to Population on the left, and the next step on the right, as on every step. */
function NextStepBar({ hasIssues, onBack, onReviewIssues, onOpenReport }: NextStepBarProps) {
  const next = hasIssues ? onReviewIssues : onOpenReport;
  if (!onBack && !next) return null;
  return (
    <ActionBar className="mt-auto">
      <ActionBarLead>
        {onBack && (
          <Button type="button" variant="outline" onClick={onBack}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            {overviewWords.back}
          </Button>
        )}
      </ActionBarLead>
      {next && (
        <ActionBarActions>
          <span data-first-action="" className="contents">
            <Button type="button" onClick={next}>
              {hasIssues ? overviewWords.reviewIssues : overviewWords.openReport}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Button>
          </span>
        </ActionBarActions>
      )}
    </ActionBar>
  );
}

interface SummaryProps {
  run: Run;
  issues: IssueSummary;
  fresh: boolean;
  /** Which version this test ran on, when a later version exists. */
  versionNote?: string;
}

// The summary's sign and its colour for each state: a stopped run and a run that decided nothing share the warning.
const SUMMARY_SIGNS: Record<SummaryState, { Sign: LucideIcon; tone: string }> = {
  issues: { Sign: ClipboardList, tone: 'text-signboard' },
  stopped: { Sign: TriangleAlert, tone: 'text-side-effect' },
  undecided: { Sign: TriangleAlert, tone: 'text-side-effect' },
  clear: { Sign: CheckCircle2, tone: 'text-can' },
};

/** The summary's headline and the line under it, for its state. */
function summaryText(state: SummaryState, run: Run, issues: IssueSummary): { headline: string; line: string } {
  if (state === 'stopped') return { headline: overviewWords.stoppedHeadline, line: overviewWords.stoppedLine };
  if (state === 'undecided') return { headline: overviewWords.undecidedHeadline, line: overviewWords.undecidedLine(uncheckedFactsOf(run.journeys)) };
  const headline = overviewWords.issuesHeadline(issues.found, run.version);
  return { headline, line: state === 'issues' ? overviewWords.criticalLine(issues.critical) : overviewWords.clearLine };
}

/** The executive summary: how many potential issues, how many critical, the run's status and, when a later version
 * exists, which version this test ran on. A run that stopped early with no issues, or whose citizens all came out
 * Unclear, never reads as clear. Announced once when a watched run has just finished. */
function ExecutiveSummary({ run, issues, fresh, versionNote }: SummaryProps) {
  const headingId = useId();
  const state = summaryState(run, issues.found);
  const { Sign, tone } = SUMMARY_SIGNS[state];
  const { headline, line } = summaryText(state, run, issues);
  const complete = run.status === 'done';
  return (
    <section
      aria-labelledby={headingId}
      role={fresh ? 'status' : undefined}
      className="flex min-w-0 flex-wrap items-start justify-between gap-x-6 gap-y-4 rounded-panel border border-hairline bg-panel px-4 py-5 sm:px-5 design:px-6"
    >
      <div className="flex min-w-0 flex-1 basis-[28rem] items-start gap-3.5">
        <Sign aria-hidden="true" className={`mt-1 size-6 shrink-0 ${tone}`} />
        <div className="grid min-w-0 gap-1">
          <h2 id={headingId} className="text-section text-ink">{headline}</h2>
          <p className={state === 'issues' && issues.critical > 0 ? 'text-body font-semibold text-blocked' : 'text-body text-ink'}>{line}</p>
          {issues.fixed > 0 && <p className="text-table text-ink">{overviewWords.fixedSince(issues.fixed)}</p>}
          {versionNote && <p className="text-table text-ink-muted">{versionNote}</p>}
        </div>
      </div>
      <span className="inline-flex h-7 items-center gap-2 rounded-full border border-hairline bg-subtle px-3 text-meta font-semibold text-ink">
        <span aria-hidden="true" className={complete ? 'size-2 rounded-full bg-can' : 'size-2 rounded-full bg-side-effect'} />
        {complete ? overviewWords.status.done : overviewWords.status.incomplete}
      </span>
    </section>
  );
}

/** Explains a partially completed run: why it stopped, what is kept, and how to resume. */
function PartialNotice({ run, standing, onResume, resuming, resumeError }: TestRunScreenProps & { run: Run; standing: RunStanding }) {
  const reason = standing.stopReason || run.stopReason;
  const kind = stopKind(reason);
  // A usage or spending limit is not the officer's to read about: the title already says the run stopped.
  const shownReason = kind === 'budget' ? undefined : reason;
  const noteId = useId();
  return (
    <Banner tone="warning" title={overviewWords.incomplete[kind]}>
      <div className="grid gap-3">
        <p>{`${overviewWords.incomplete.kept(run.rounds)}${shownReason ? ` ${overviewWords.incomplete.reason(shownReason)}` : ''}`}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span data-first-action="" className="contents">
            <ActionWithReason label={testRunWords.resume} onClick={() => onResume?.()} busy={resuming} aria-describedby={noteId} />
          </span>
          <p id={noteId} className="text-table text-ink-muted">{testRunWords.resumeNote}</p>
        </div>
        {resumeError && <ErrorLine text={resumeError} />}
      </div>
    </Banner>
  );
}

/** A job that failed before saving any run: its reason and Resume. */
function FailedRun({ standing, onResume, resuming, resumeError }: TestRunScreenProps & { standing: RunStanding }) {
  const noteId = useId();
  return (
    <Banner tone="blocked" title={stopKind(standing.stopReason) === 'budget' ? overviewWords.incomplete.budget : standing.stopReason || jobWords.stoppedEarly}>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ActionWithReason label={testRunWords.resume} onClick={() => onResume?.()} busy={resuming} aria-describedby={noteId} />
          <p id={noteId} className="text-table text-ink-muted">{testRunWords.resumeNote}</p>
        </div>
        {resumeError && <ErrorLine text={resumeError} />}
      </div>
    </Banner>
  );
}

/** On arrival after a phase change, moves focus left on the page onto the view's first action: Resume when the run
 * stopped, else the first enabled button. Focus the officer has put somewhere else is left alone. */
function useFocusOnArrival(box: RefObject<HTMLElement | null>, on: boolean): void {
  useEffect(() => {
    const active = document.activeElement;
    if (!on || !box.current || (active && active !== document.body)) return;
    const first = box.current.querySelector<HTMLElement>('[data-first-action] button:not([disabled])')
      ?? box.current.querySelector<HTMLElement>('[data-stop-action]:not([disabled])')
      ?? box.current.querySelector<HTMLElement>('button:not([disabled])');
    first?.focus();
    // Only on arrival: later renders never move focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** A failure line: the stop sign and the words, announced when it appears. */
function ErrorLine({ text }: { text: string }) {
  return (
    <p role="alert" className="flex w-full items-start gap-2 text-table font-semibold text-blocked">
      <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {text}
    </p>
  );
}

/** Before any run: what to do to start one. */
function NothingYet({ onOpenPopulation }: { onOpenPopulation?: () => void }) {
  return (
    <Pane header={<h2 className="text-title text-ink">{overviewWords.emptyHeading}</h2>}>
      <EmptyState
        title={overviewWords.empty}
        body={overviewWords.emptyBody}
        className="px-0 py-2"
        action={onOpenPopulation ? <Button type="button" variant="outline" onClick={onOpenPopulation}>{overviewWords.emptyAction}</Button> : undefined}
      />
    </Pane>
  );
}

/** The step before the officer has chosen who to test. */
function LockedTest({ action }: { action?: ReactNode }) {
  return (
    <Pane header={<h2 className="text-title text-ink">{words.situationsTested}</h2>}>
      <EmptyState title={testRunWords.locked} action={action} />
    </Pane>
  );
}
