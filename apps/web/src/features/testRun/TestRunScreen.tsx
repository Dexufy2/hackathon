import { useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { ArrowRight, CheckCircle2, ClipboardList, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { AiCallResponse as AiCall, Citizen, Issue, PolicyModel, Population, RunResponse as Run } from '@civic/core';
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
  citizenMix, issueSummary, liveIssues, modelledImpact, placesText, runCalls, runStates, sampleOutcomes, stopKind, unmodelledClauses,
  type IssueSummary,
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
// overview: the executive summary with the critical findings and Review issues first, then five tabs with Overview
// selected. Execution details, models and logs live in Run details, off the policymaker's first view.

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
  /** The step is locked until the officer chooses who to test. */
  locked?: boolean;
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

  if (locked) return <LockedTest />;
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
    // A run that has tested no one sees no issues; the register may still hold an earlier run's.
    const live = cases.length > 0 ? liveIssues(issues) : [];
    return {
      cases,
      factors,
      coverage: coverageSummary(run.coverage, inconclusive),
      states,
      places: placesText(states),
      issues: issueSummary(live),
      rows: journeyRows(cases, live),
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
    <div ref={boxRef} className="flex min-w-0 flex-col gap-gutter">
      <ExecutiveSummary
        run={run}
        issues={facts.issues}
        fresh={fresh}
        onReviewIssues={props.onSeeIssues}
        onOpenReport={props.onOpenReport}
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
    </div>
  );
}

interface SummaryProps {
  run: Run;
  issues: IssueSummary;
  fresh: boolean;
  onReviewIssues?: () => void;
  onOpenReport?: () => void;
}

/** The executive summary: how many potential issues, how many critical, and the next step. A run that stopped early with no issues never reads as clear. Announced once when a watched run has just finished. */
function ExecutiveSummary({ run, issues, fresh, onReviewIssues, onOpenReport }: SummaryProps) {
  const headingId = useId();
  const has = issues.total > 0;
  const complete = run.status === 'done';
  const stoppedClear = !has && run.status === 'incomplete';
  const Sign = has ? ClipboardList : stoppedClear ? TriangleAlert : CheckCircle2;
  const signTone = has ? 'text-signboard' : stoppedClear ? 'text-side-effect' : 'text-can';
  return (
    <section
      aria-labelledby={headingId}
      role={fresh ? 'status' : undefined}
      className="flex min-w-0 flex-wrap items-start justify-between gap-x-6 gap-y-4 rounded-panel border border-hairline bg-panel px-4 py-5 sm:px-5 design:px-6"
    >
      <div className="flex min-w-0 flex-1 basis-[28rem] items-start gap-3.5">
        <Sign aria-hidden="true" className={`mt-1 size-6 shrink-0 ${signTone}`} />
        <div className="grid min-w-0 gap-1">
          <h2 id={headingId} className="text-section text-ink">{stoppedClear ? overviewWords.stoppedHeadline : overviewWords.issuesHeadline(issues.total)}</h2>
          <p className={has && issues.critical > 0 ? 'text-body font-semibold text-blocked' : 'text-body text-ink'}>
            {has ? overviewWords.criticalLine(issues.critical) : stoppedClear ? overviewWords.stoppedLine : overviewWords.clearLine}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex h-7 items-center gap-2 rounded-full border border-hairline bg-subtle px-3 text-meta font-semibold text-ink">
          <span aria-hidden="true" className={complete ? 'size-2 rounded-full bg-can' : 'size-2 rounded-full bg-side-effect'} />
          {complete ? overviewWords.status.done : overviewWords.status.incomplete}
        </span>
        {has && onReviewIssues && (
          <Button type="button" onClick={onReviewIssues}>
            {overviewWords.reviewIssues}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        )}
        {!has && onOpenReport && (
          <Button type="button" variant="outline" onClick={onOpenReport}>
            {overviewWords.openReport}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        )}
      </div>
    </section>
  );
}

/** Explains a partially completed run: why it stopped, what is kept, and how to resume. */
function PartialNotice({ run, standing, onResume, resuming, resumeError }: TestRunScreenProps & { run: Run; standing: RunStanding }) {
  const reason = standing.stopReason || run.stopReason;
  const kind = stopKind(reason);
  const noteId = useId();
  return (
    <Banner tone="warning" title={overviewWords.incomplete[kind]}>
      <div className="grid gap-3">
        <p>{`${overviewWords.incomplete.kept(run.rounds)}${reason ? ` ${overviewWords.incomplete.reason(reason)}` : ''}`}</p>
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
    <Banner tone="blocked" title={standing.stopReason || jobWords.stoppedEarly}>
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
function LockedTest() {
  return (
    <Pane header={<h2 className="text-title text-ink">{words.situationsTested}</h2>}>
      <EmptyState title={testRunWords.locked} />
    </Pane>
  );
}
