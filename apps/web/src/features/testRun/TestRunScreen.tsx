import { useId, useRef, useState } from 'react';
import { ArrowRight, Users } from 'lucide-react';
import type { Citizen, Issue, PolicyModel, Run } from '@civic/core';
import { Banner } from '@components/Banner/Banner';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { PopulationImpactCard } from '@components/PopulationImpactCard/PopulationImpactCard';
import { StageLoader } from '@components/StageLoader/StageLoader';
import { Button } from '@components/ui/button';
import { jobWords, testRunWords, words } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';
import type { SituationCell, SituationKey } from '@domain/situation';
import { ActivityFeed } from './ActivityFeed';
import { CitizenBrowser } from './CitizenBrowser';
import { feedLines, type FeedLine } from './feedSentences';
import { buildLiveTestStage } from './liveStageState';
import { RunActions } from './RunActions';
import { RunCounters } from './RunCounters';
import {
  cellsOf, figuresOf, headerOf, latestProgress, latestProgressEvent, standingOf, verdictFactsOf, type RunFigures,
} from './runView';
import { SituationPanel } from './SituationPanel';
import { testRunUiWords } from './testRunCopy';
import { TestVerdict } from './TestVerdict';
import { TestViewTabs, type TestViewTab } from './TestViewTabs';
import { useAutoRouteToIssues } from './useAutoRouteToIssues';
import { useFocusKeeper } from './useFocusKeeper';
import { usePanelTransition } from './usePanelTransition';

// The Test screen: while a live test runs, displays a focused viewport-centered StageLoader with real backend stage
// steps, live citizen progress, compact KPI pills, latest activity ticker, and Stop control; once finished or stopped,
// leads with a one-line verdict (what the test found, with Review issues as the primary action), then the Progress
// command card and tabbed workspace.

const RECENT_PREVIEW_COUNT = 4;
const ACTION_CONTROLS = '[data-run-actions] button:not([disabled]), [data-run-actions] a[href], [data-run-actions] [tabindex]:not([tabindex="-1"])';

export interface TestRunScreenProps {
  /** The followed job's events; empty when the screen shows a saved run. */
  events: JobEvent[];
  /** A job is being followed, even before its first event. */
  live?: boolean;
  /** The run on screen: the project's latest. */
  run?: Run;
  /** The project's test citizens, for the feed and a situation's people. */
  citizens?: Citizen[];
  /** The policy model of the run's version, for the map of a saved run. */
  model?: PolicyModel;
  /** The project's issues, counted for a saved run. */
  issues?: Issue[];
  /** The step is locked until the officer chooses who to test. */
  locked?: boolean;
  onStop?: () => void;
  stopping?: boolean;
  stopError?: string;
  onResume?: () => void;
  resuming?: boolean;
  resumeError?: string;
  onSeeIssues?: () => void;
  /** Opens the Report, offered from the verdict when the test found no issues. */
  onOpenReport?: () => void;
}

/** Hands focus to the new RunActions control when switching between the live StageLoader and the completed workspace. */
function nextActionControl(container: HTMLElement, lost: HTMLElement): HTMLElement | null {
  if (!lost.closest('[data-run-actions]')) return null;
  return container.querySelector<HTMLElement>(ACTION_CONTROLS) ?? container.querySelector<HTMLElement>('[data-run-actions]');
}

/** Shows the test run: focused live StageLoader while running, or command card + tabbed workspace once finished/stopped. */
export function TestRunScreen(props: TestRunScreenProps) {
  const screenRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<SituationKey>();
  const [activeTab, setActiveTab] = useState<TestViewTab>('overview');
  const { events, live = false, run, citizens = [], model, issues = [], locked = false } = props;
  const sources = { events, live, run, citizens, model, issues };
  const standing = standingOf(sources);
  const autoRoute = useAutoRouteToIssues(standing.phase, props.onSeeIssues);
  useFocusKeeper(screenRef, nextActionControl);

  if (locked) return <LockedTest />;

  const progress = latestProgress(events, run);
  const figures = figuresOf(sources, progress);
  const stopped = standing.phase === 'incomplete';
  const running = standing.phase === 'running';
  const showProgressBar = figures !== null || standing.phase !== 'empty';
  const lines = feedLines(run, citizens);
  const cells = cellsOf(sources, progress);
  const title = headerOf(standing, progress, run);
  const emptyText = standing.phase === 'empty' ? testRunWords.feedEmpty : testRunWords.feedWaiting;
  const onSelectCell = (cell: SituationCell) => setSelected({ income: cell.income, access: cell.access });
  const runActions = (
    <RunActions
      standing={standing}
      lastProgress={latestProgressEvent(events, run)}
      covered={figures?.coverage?.covered}
      doneReason={run?.stopReason}
      onStop={props.onStop}
      stopping={props.stopping}
      stopError={props.stopError}
      onResume={props.onResume}
      resuming={props.resuming}
      resumeError={props.resumeError}
      onSeeIssues={props.onSeeIssues}
    />
  );

  if (running) {
    const stage = buildLiveTestStage({ events, standing, progress, figures, run });
    const hasMetrics = Boolean(figures && (figures.citizensTested > 0 || (figures.coverage && figures.coverage.covered > 0)));
    return (
      <div ref={screenRef} className="flex min-w-0 flex-col gap-gutter">
        <StageLoader
          variant="stage"
          title={stage.title}
          badge={stage.badge}
          statusText={stage.statusText}
          progressPct={stage.progressPct}
          steps={stage.steps}
          metrics={hasMetrics && figures ? <LiveMetricPills figures={figures} /> : undefined}
          ticker={lines[0]?.text}
          actions={runActions}
        />
      </div>
    );
  }

  const verdict = standing.phase === 'done' && run ? verdictFactsOf(run, issues) : null;
  return (
    <div ref={screenRef} className="flex min-w-0 flex-col gap-gutter">
      {verdict && (
        <TestVerdict
          verdict={testRunUiWords.verdict(verdict)}
          hasIssues={verdict.issues > 0}
          fresh={autoRoute.active}
          onReviewIssues={props.onSeeIssues}
          onOpenReport={props.onOpenReport}
        />
      )}
      {stopped && <Banner tone="warning" title={standing.stopReason || jobWords.stoppedEarly} />}
      {showProgressBar && (
        <Pane
          aria-labelledby="test-progress"
          header={<h2 id="test-progress" className="text-title text-ink">{testRunWords.progress}</h2>}
          bodyClassName={figures ? undefined : 'hidden'}
          actions={standing.phase === 'empty' ? undefined : runActions}
        >
          {figures && <RunCounters figures={figures} />}
        </Pane>
      )}
      <CompletedWorkspace
        activeTab={activeTab}
        onTabChange={setActiveTab}
        title={title}
        cells={cells}
        runKey={run?.id ?? 'new'}
        selected={selected}
        onSelect={onSelectCell}
        citizens={citizens}
        run={run}
        model={model}
        lines={lines}
        emptyText={emptyText}
      />
    </div>
  );
}

/** Compact live KPI pills shown inside the focused StageLoader once citizens or situations have been tested. */
function LiveMetricPills({ figures }: { figures: RunFigures }) {
  const { coverage, citizensTested, issues } = figures;
  return (
    <ul aria-label={testRunWords.progress} className="flex flex-wrap gap-2">
      <li className="rounded-control border border-hairline bg-subtle px-3 py-1.5 text-meta font-semibold tabular-nums text-ink">
        {testRunWords.citizensLens(citizensTested)}
      </li>
      {coverage && (
        <li className="inline-flex flex-wrap items-center gap-1.5 rounded-control border border-hairline bg-subtle px-3 py-1.5 text-meta tabular-nums text-ink">
          <span className="font-semibold">{testRunWords.situationsTested(coverage.covered, coverage.total)}</span>
          {coverage.noData > 0 && (
            <>
              <span aria-hidden="true" className="text-ink-muted">·</span>
              <span className="text-ink-muted">{testRunWords.noData(coverage.noData)}</span>
            </>
          )}
        </li>
      )}
      <li className="rounded-control border border-hairline bg-subtle px-3 py-1.5 text-meta font-medium tabular-nums text-ink">
        {testRunWords.issues(issues.confirmed, issues.judgement)}
      </li>
    </ul>
  );
}

interface CompletedWorkspaceProps {
  activeTab: TestViewTab;
  onTabChange: (tab: TestViewTab) => void;
  title: string;
  cells: SituationCell[];
  runKey: string;
  selected?: SituationKey;
  onSelect: (cell: SituationCell) => void;
  citizens: Citizen[];
  run?: Run;
  model?: PolicyModel;
  lines: FeedLine[];
  emptyText: string;
}

/** Tabbed workspace for finished, stopped, or empty runs with smooth GSAP transitions between views. */
function CompletedWorkspace(props: CompletedWorkspaceProps) {
  const { activeTab, onTabChange, title, cells, runKey, selected, onSelect, citizens, run, model, lines, emptyText } = props;
  const panelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const citizenCount = run && citizens.length > 0 ? run.journeys.length : 0;
  const resolvedTab: TestViewTab = activeTab === 'citizens' && citizenCount === 0 ? 'overview' : activeTab;

  usePanelTransition(panelRef, resolvedTab);

  return (
    <div className="flex min-w-0 flex-col gap-gutter">
      <TestViewTabs
        activeTab={resolvedTab}
        onChange={onTabChange}
        citizenCount={citizenCount}
        activityCount={lines.length}
        panelId={panelId}
      />
      <div
        ref={panelRef}
        id={panelId}
        role="tabpanel"
        aria-labelledby={`test-tab-${resolvedTab}`}
        className="flex min-w-0 flex-col gap-gutter"
      >
        {resolvedTab === 'overview' && (
          <>
            {run?.populationImpact && (
              <PopulationImpactCard impact={run.populationImpact} delta={run.impactDelta} className="rounded-panel" />
            )}
            <SituationPanel
              title={title}
              cells={cells}
              runKey={runKey}
              selected={selected}
              onSelect={onSelect}
              citizens={citizens}
              run={run}
              headerAction={citizenCount > 0 ? (
                <Button type="button" variant="outline" size="sm" onClick={() => onTabChange('citizens')}>
                  <Users aria-hidden="true" className="size-3.5" />
                  {testRunUiWords.inspectCitizens(citizenCount)}
                </Button>
              ) : undefined}
            />
            <RecentActivityPreview
              lines={lines}
              emptyText={emptyText}
              onOpenFullLog={() => onTabChange('activity')}
            />
          </>
        )}
        {resolvedTab === 'citizens' && citizenCount > 0 && (
          <Pane
            header={
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-title text-ink">{testRunWords.citizensLens(citizenCount)}</h2>
                  <p className="mt-1 text-meta text-ink-muted">{testRunUiWords.citizensSubtitle}</p>
                </div>
              </div>
            }
          >
            <CitizenBrowser standalone citizens={citizens} run={run} model={model} />
          </Pane>
        )}
        {resolvedTab === 'activity' && (
          <Pane
            header={
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-title text-ink">{testRunWords.activity}</h2>
                {lines.length > 0 && (
                  <span className="rounded-tag bg-subtle px-2 py-0.5 font-num text-caption tabular-nums text-ink-muted">
                    {lines.length}
                  </span>
                )}
              </div>
            }
            bodyLabel={testRunWords.activity}
          >
            <ActivityFeed lines={lines} emptyText={emptyText} />
          </Pane>
        )}
      </div>
    </div>
  );
}

/** Compact overview preview showing the latest activity entries with a 1-click switch to the full Activity Log. */
function RecentActivityPreview({
  lines,
  emptyText,
  onOpenFullLog,
}: {
  lines: FeedLine[];
  emptyText: string;
  onOpenFullLog: () => void;
}) {
  const preview = lines.slice(0, RECENT_PREVIEW_COUNT);
  return (
    <Pane
      header={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-title text-ink">{testRunUiWords.recentActivity}</h2>
            {lines.length > 0 && (
              <span className="rounded-tag bg-subtle px-2 py-0.5 font-num text-caption tabular-nums text-ink-muted">
                {lines.length}
              </span>
            )}
          </div>
          {lines.length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={onOpenFullLog}>
              {testRunUiWords.viewFullLog}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Button>
          )}
        </div>
      }
    >
      <ActivityFeed lines={preview} emptyText={emptyText} />
    </Pane>
  );
}

/** The step before the officer has chosen who to test: the map's panel with the line that unlocks it. */
function LockedTest() {
  return (
    <Pane header={<h2 className="text-title text-ink">{words.situationsTested}</h2>}>
      <EmptyState title={testRunWords.locked} />
    </Pane>
  );
}
