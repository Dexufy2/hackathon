import { useId, useRef } from 'react';
import { OctagonAlert } from 'lucide-react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { Button } from '@components/ui/button';
import { confirmWords, testRunWords } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';
import type { RunStanding } from './runView';
import { useFocusKeeper } from './useFocusKeeper';

// The Progress panel's action bar, one state at a time: the running line with "Stop test" (asked first), "See issues"
// once the test is done, or "Resume" with what it costs when the test stopped early. The reason an incomplete test
// stopped shows only in the banner above the panels, never again here. When a state's buttons give way to the next
// state's, as after Resume or a confirmed Stop, focus moves to the new state's first control; while a state has none,
// focus waits on the bar itself.

/** The controls focus can land on in the bar. */
const CONTROLS = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export interface RunActionsProps {
  standing: RunStanding;
  /** The job's latest progress event, for the running line. */
  lastProgress?: JobEvent;
  /** Situations tested so far, for the stop question. */
  covered?: number;
  /** The finished run's own reason, such as "All situations tested". */
  doneReason?: string;
  /** Given, "Stop test" shows while the followed job runs. */
  onStop?: () => void;
  /** While the stop request is on its way; the question stays open and busy. */
  stopping?: boolean;
  stopError?: string;
  onResume?: () => void;
  resuming?: boolean;
  /** Why the API refused a new run, in its own words. */
  resumeError?: string;
  onSeeIssues?: () => void;
}

/** Shows the buttons for where the run stands, keeping focus in the bar as one state gives way to the next. */
export function RunActions(props: RunActionsProps) {
  const barRef = useRef<HTMLDivElement>(null);
  useFocusKeeper(barRef, firstControl);
  return (
    <div ref={barRef} data-run-actions="" tabIndex={-1} className="flex w-full flex-wrap items-center gap-3 outline-none">
      <ActionsFor {...props} />
    </div>
  );
}

/** Finds the bar's first control, or the bar itself to hold focus until one appears. */
function firstControl(bar: HTMLElement): HTMLElement {
  return bar.querySelector<HTMLElement>(CONTROLS) ?? bar;
}

/** Picks the buttons for the run's phase. */
function ActionsFor(props: RunActionsProps) {
  const { standing } = props;
  if (standing.phase === 'running') return <RunningActions {...props} />;
  if (standing.phase === 'done') return <DoneActions {...props} />;
  return <ResumeActions {...props} />;
}

/** The running line, with "Stop test" while a followed job runs, and why updates stopped if the stream was lost. */
function RunningActions({ standing, lastProgress, covered, onStop, stopping, stopError }: RunActionsProps) {
  const stopConfirm = {
    title: testRunWords.stopTitle,
    body: testRunWords.stopBody(covered),
    confirmLabel: testRunWords.stopConfirm,
    cancelLabel: confirmWords.cancel,
  };
  return (
    <>
      <JobProgressLine
        status="running"
        last={lastProgress}
        runningText={testRunWords.running}
        onStop={standing.jobRunning ? onStop : undefined}
        stopLabel={testRunWords.stopTest}
        stopConfirm={stopConfirm}
        stopping={stopping}
        className="w-full"
      />
      {standing.notice && <ErrorLine text={standing.notice} />}
      {stopError && <ErrorLine text={testRunWords.stopFailed(stopError)} />}
    </>
  );
}

/** The finished line and "See issues". */
function DoneActions({ doneReason = '', onSeeIssues }: RunActionsProps) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
      <JobProgressLine status="done" runningText={testRunWords.running} doneText={testRunWords.finished(doneReason)} className="min-w-0 flex-1" />
      <Button variant="outline" onClick={onSeeIssues}>{testRunWords.seeIssues}</Button>
    </div>
  );
}

/** "Resume", with the plain cost of a new run beside it, and the API's refusal when it gives one. */
function ResumeActions({ onResume, resuming, resumeError }: RunActionsProps) {
  const noteId = useId();
  return (
    <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2">
      <ActionWithReason label={testRunWords.resume} onClick={() => onResume?.()} busy={resuming} aria-describedby={noteId} />
      <p id={noteId} className="text-table text-ink-muted">
        {testRunWords.resumeNote}
      </p>
      {resumeError && <ErrorLine text={resumeError} />}
    </div>
  );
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
