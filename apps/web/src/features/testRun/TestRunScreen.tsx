import { useState } from 'react';
import type { Citizen, Issue, PolicyModel, Run } from '@civic/core';
import { Banner } from '@components/Banner/Banner';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { jobWords, testRunWords, words } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';
import type { SituationKey } from '@domain/situation';
import { ActivityFeed } from './ActivityFeed';
import { feedLines } from './feedSentences';
import { RunActions } from './RunActions';
import { RunCounters } from './RunCounters';
import { cellsOf, figuresOf, latestProgress, latestProgressEvent, roundOf, standingOf, TEST_ROUNDS } from './runView';
import { SituationPanel } from './SituationPanel';

// The Test screen, drawn from what it is given: the Situation Map (784 | 360 at 1440, 716 | 320 at 1280) beside the
// Progress panel's counters, activity feed and buttons. When a test stopped early, a banner across both panels gives
// the reason as the API words it. It fetches nothing; TestRunRoute hands it the job's events and the saved project.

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
}

/** Shows the test run: its map, counters, feed and buttons, or the step's Locked line. */
export function TestRunScreen(props: TestRunScreenProps) {
  const [selected, setSelected] = useState<SituationKey>();
  if (props.locked) return <LockedTest />;
  const { events, live = false, run, citizens = [], model, issues = [] } = props;
  const sources = { events, live, run, citizens, model, issues };
  const standing = standingOf(sources);
  const progress = latestProgress(events);
  const figures = figuresOf(sources, progress);
  const stopped = standing.phase === 'incomplete';

  return (
    <div className={['grid h-full min-h-0 gap-gutter', stopped ? 'grid-rows-[auto_minmax(0,1fr)]' : 'grid-rows-[minmax(0,1fr)]'].join(' ')}>
      {stopped && <Banner tone="warning" title={standing.stopReason || jobWords.stoppedEarly} />}
      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_320px] gap-gutter design:grid-cols-[minmax(0,1fr)_360px]">
        <SituationPanel
          title={testRunWords.roundHeader(roundOf(standing, progress, run), TEST_ROUNDS)}
          cells={cellsOf(sources, progress)}
          runKey={run?.id ?? 'new'}
          selected={selected}
          onSelect={(cell) => setSelected({ income: cell.income, access: cell.access })}
          citizens={citizens}
          run={run}
        />
        <Pane
          header={<RunCounters figures={figures} />}
          bodyLabel={testRunWords.activity}
          actions={standing.phase === 'empty' ? undefined : (
            <RunActions
              standing={standing}
              lastProgress={latestProgressEvent(events)}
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
          )}
        >
          <ActivityFeed lines={feedLines(run, citizens)} emptyText={standing.phase === 'empty' ? testRunWords.feedEmpty : testRunWords.feedWaiting} />
        </Pane>
      </div>
    </div>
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
