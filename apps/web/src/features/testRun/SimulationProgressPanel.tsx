import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Circle, CircleCheck, CircleMinus, LoaderCircle, OctagonAlert, type LucideIcon } from 'lucide-react';
import { DEFAULT_MICROSIM_COUNT, type Population, type Run } from '@civic/core';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import { EvidenceLabel, Facts } from './Step3Parts';
import { STAGE_ORDER, elapsedSeconds, type EngineStatus, type RoundStatus, type SimulationProgress, type StageStatus } from './runProgress';
import { formatCount, formatElapsed, formatUsd, plural, progressWords as w } from './testRunCopy';

// Part A: the simulation in progress. One wide panel says what Civic Zero is doing right now: the run's state, a
// progress bar that is determinate only while the backend reports a fraction (round 1's simulated journeys) and
// indeterminate otherwise, the two engines side by side (they run one after the other, so each has its own status),
// the six stages and the three rounds, and the execution details folded away. Stop asks first, inline.

export interface SimulationProgressPanelProps {
  progress: SimulationProgress;
  run?: Run;
  version?: number;
  population?: Population;
  places: string;
  models: string[];
  /** Citizens later rounds added to round 1's, read from the run's own citizens. */
  addedCitizens: number;
  /** A followed job can be stopped; without it Stop does not show. */
  onStop?: () => void;
  stopping?: boolean;
  stopError?: string;
  notice?: string;
}

const STAGE_ICONS: Record<StageStatus, { Icon: LucideIcon; className: string }> = {
  done: { Icon: CircleCheck, className: 'text-can' },
  active: { Icon: LoaderCircle, className: 'animate-spin text-signboard motion-reduce:animate-none' },
  pending: { Icon: Circle, className: 'text-control' },
  not_required: { Icon: CircleMinus, className: 'text-not-covered' },
  not_run: { Icon: CircleMinus, className: 'text-not-covered' },
  not_used: { Icon: CircleMinus, className: 'text-not-covered' },
};

/** Ticks once a second while on, for the elapsed time. */
function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [on]);
  return now;
}

/** Shows the running simulation: state, genuine progress, both engines, stages, rounds, details and Stop. */
export function SimulationProgressPanel(props: SimulationProgressPanelProps) {
  const { progress, run, onStop, stopping = false, stopError, notice } = props;
  const headingId = useId();
  const startedAt = run?.status === 'running' ? run.startedAt : undefined;
  const now = useNow(startedAt !== undefined);
  const elapsed = elapsedSeconds(startedAt, now);
  const activeStage = progress.stages.find((stage) => stage.status === 'active')?.key ?? STAGE_ORDER[0]!;
  const stageText = w.stages[activeStage].description;

  return (
    <section aria-labelledby={headingId} className="min-w-0 rounded-panel border border-hairline bg-panel">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-hairline px-5 py-5 design:px-6">
        <div className="min-w-0">
          <h2 id={headingId} className="text-section text-ink">{w.heading}</h2>
          <p className="mt-1 text-body text-ink-muted">{w.lead}</p>
        </div>
        <StatePill state={progress.state} />
      </div>

      <div className="grid gap-7 px-4 py-6 sm:px-5 design:px-6">
        <ProgressBar progress={progress} stageText={stageText} elapsed={elapsed} />
        {notice && (
          <p role="alert" className="flex items-start gap-2 rounded-control border border-side-effect/40 bg-side-effect-tint px-3 py-2.5 text-table text-side-effect">
            <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span><span className="font-semibold">{notice}</span> {w.reconnecting}</span>
          </p>
        )}
        {progress.state === 'finishing' && <p role="status" className="text-table text-ink-muted">{w.finishing}</p>}
        <EngineStrip progress={progress} population={props.population} run={run} added={props.addedCitizens} />
        <StageList progress={progress} />
        <RoundStepper rounds={progress.rounds} />
      </div>

      <PanelFooter {...props} elapsed={elapsed} onStop={onStop} stopping={stopping} stopError={stopError} />
    </section>
  );
}

/** The run's state as a small pill with a dot; the dot is the only colour, the word carries the meaning. */
function StatePill({ state }: { state: SimulationProgress['state'] }) {
  const dot = state === 'reconnecting' ? 'bg-side-effect' : 'bg-signboard';
  return (
    <span className="inline-flex h-7 items-center gap-2 rounded-full border border-hairline bg-subtle px-3 text-meta font-semibold text-ink">
      <span aria-hidden="true" className={cn('size-2 rounded-full', dot)} />
      {w.status[state]}
    </span>
  );
}

/** The bar: a real fraction while the backend reports one, an indeterminate bar otherwise, with the round and stage. */
function ProgressBar({ progress, stageText, elapsed }: { progress: SimulationProgress; stageText: string; elapsed?: number }) {
  const { measure } = progress;
  const pct = measure ? Math.round((measure.completed / measure.total) * 100) : undefined;
  return (
    <div className="grid gap-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-title text-ink">{w.roundOf(progress.round)}</p>
        {elapsed !== undefined && (
          <p className="font-num text-table tabular-nums text-ink-muted">{w.elapsed(formatElapsed(elapsed))}</p>
        )}
      </div>
      {pct === undefined ? (
        <div role="progressbar" aria-label={w.progressLabel} aria-valuetext={stageText} className="civic-progress-track h-1.5">
          <div className="civic-progress-bar motion-reduce:animate-none" />
        </div>
      ) : (
        <div
          role="progressbar"
          aria-label={w.progressLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-valuetext={w.stageMeasure(measure!.completed, measure!.total)}
          className="h-1.5 overflow-hidden rounded-full bg-selected"
        >
          <div className="h-full rounded-full bg-signboard transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} />
        </div>
      )}
      <p aria-live="polite" className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-table text-ink">
        <span>{stageText}</span>
        {measure && pct !== undefined && (
          <span className="font-num tabular-nums text-ink-muted">{`${w.stageMeasure(measure.completed, measure.total)} · ${pct}%`}</span>
        )}
      </p>
    </div>
  );
}

const ENGINE_DOT: Record<EngineStatus, string> = {
  pending: 'border border-control bg-panel',
  running: 'bg-signboard',
  done: 'bg-can',
  not_used: 'bg-not-covered',
  unavailable: 'bg-not-covered',
};

/** The two engines in one divided strip: statistical modelling and AI citizen simulation, each with its own status. */
function EngineStrip({ progress, population, run, added }: { progress: SimulationProgress; population?: Population; run?: Run; added: number }) {
  const households = run?.populationImpact?.sampleSize ?? DEFAULT_MICROSIM_COUNT;
  const { ai } = progress;
  const aiValue = ai.simulating ? w.ai.simulating(ai.simulating.completed, ai.simulating.total) : formatCount(ai.evaluated);
  const aiNote = ai.simulating ? w.ai.simulatingNote : added > 0 ? w.ai.addedNote(added) : undefined;
  return (
    <div className="grid overflow-hidden rounded-panel border border-hairline sm:grid-cols-2 sm:divide-x sm:divide-hairline max-sm:divide-y max-sm:divide-hairline">
      <Engine
        heading={w.statistical.heading}
        value={population?.mode === 'private' ? '—' : formatCount(households)}
        unit={w.statistical.unit}
        status={progress.statistical}
        source={w.statistical.source}
        method={w.statistical.method}
        note={progress.statistical === 'not_used' ? w.notUsedPrivate : undefined}
        evidence="modelled"
      />
      <Engine
        heading={w.ai.heading}
        value={aiValue}
        unit={w.ai.unit}
        status={ai.status}
        source={w.ai.source}
        method={w.ai.method}
        note={aiNote}
        evidence="simulated"
      />
    </div>
  );
}

interface EngineProps {
  heading: string;
  value: string;
  unit: string;
  status: EngineStatus;
  source: string;
  method: string;
  note?: string;
  evidence: 'modelled' | 'simulated';
}

/** One engine: its name, its live count, what the count is, its status, its infrastructure and its method. */
function Engine({ heading, value, unit, status, source, method, note, evidence }: EngineProps) {
  return (
    <section aria-label={heading} className="grid min-w-0 content-start gap-3 bg-panel px-5 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-table font-semibold text-ink">{heading}</h3>
        <EvidenceLabel kind={evidence} />
      </div>
      <div>
        <p className="font-num text-count tabular-nums text-ink">{value}</p>
        <p className="text-table text-ink-muted">{unit}</p>
        {note && <p className="mt-1 text-meta text-ink-muted">{note}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-hairline pt-3 text-meta">
        <span className="inline-flex items-center gap-2 font-semibold text-ink">
          <span aria-hidden="true" className={cn('size-2 rounded-full', ENGINE_DOT[status])} />
          {w.engineStatus[status]}
        </span>
        <span className="text-ink-muted">{source}</span>
      </div>
      <p className="text-meta text-ink-muted">{method}</p>
    </section>
  );
}

/** The six stages in the backend's own order, each with its status in words. */
function StageList({ progress }: { progress: SimulationProgress }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="grid gap-3">
      <h3 id={headingId} className="text-title text-ink">{w.stagesHeading}</h3>
      <ol className="grid divide-y divide-hairline/70 rounded-panel border border-hairline">
        {progress.stages.map(({ key, status }) => {
          const { Icon, className } = STAGE_ICONS[status];
          const stage = w.stages[key];
          return (
            <li key={key} aria-current={status === 'active' ? 'step' : undefined} className="flex items-start gap-3 px-4 py-3">
              <Icon aria-hidden="true" className={cn('mt-0.5 size-4.5 shrink-0', className)} />
              <div className="min-w-0 flex-1">
                <p className={cn('text-table font-semibold', status === 'pending' ? 'text-ink-muted' : 'text-ink')}>{stage.label}</p>
                <p className="text-meta text-ink-muted">{stage.description}</p>
              </div>
              <span className={cn('shrink-0 text-meta', status === 'active' ? 'font-semibold text-signboard' : 'text-ink-muted')}>{w.stageStatus[status]}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const ROUND_MARK: Record<RoundStatus, string> = {
  done: 'border-can bg-can text-white',
  active: 'border-signboard bg-panel text-signboard ring-2 ring-signboard/20',
  pending: 'border-control bg-panel text-ink-muted',
  not_required: 'border-not-covered/60 bg-not-covered-tint text-not-covered',
  not_run: 'border-not-covered/60 bg-not-covered-tint text-not-covered',
  stopped: 'border-side-effect bg-side-effect-tint text-side-effect',
};

/** The three rounds as a horizontal stepper; rounds the backend skipped read Not required, never as unfinished. */
export function RoundStepper({ rounds }: { rounds: RoundStatus[] }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="grid gap-3">
      <h3 id={headingId} className="text-title text-ink">{w.roundsHeading}</h3>
      <ol className="grid gap-4 sm:grid-cols-3 sm:gap-0">
        {w.rounds.map((round, index) => {
          const status = rounds[index] ?? 'pending';
          const Mark = status === 'done' ? CircleCheck : status === 'active' ? LoaderCircle : status === 'pending' ? Circle : CircleMinus;
          return (
            <li key={round.label} aria-current={status === 'active' ? 'step' : undefined} className="relative flex gap-3 sm:block sm:pr-4">
              {index < w.rounds.length - 1 && (
                <span aria-hidden="true" className={cn('absolute top-4 left-8 hidden h-px w-[calc(100%-2rem)] sm:block', status === 'done' ? 'bg-can' : 'bg-hairline')} />
              )}
              <span className={cn('relative z-10 inline-flex size-8 shrink-0 items-center justify-center rounded-full border', ROUND_MARK[status])}>
                <Mark aria-hidden="true" className={cn('size-4', status === 'active' && 'animate-spin motion-reduce:animate-none')} />
              </span>
              <div className="min-w-0 sm:mt-2.5">
                <p className="text-table font-semibold text-ink">{round.label}</p>
                <p className="text-table text-ink">{round.objective}</p>
                <p className="mt-0.5 text-meta text-ink-muted">{round.detail}</p>
                <p className={cn('mt-1 text-meta font-semibold', status === 'active' ? 'text-signboard' : 'text-ink-muted')}>{w.roundStatus[status]}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The footer: Execution details folded away on the left, Stop simulation (asked first) on the right. */
function PanelFooter(props: SimulationProgressPanelProps & { elapsed?: number }) {
  const { progress, run, version, places, models, elapsed, onStop, stopping = false, stopError } = props;
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const detailsId = useId();
  const confirmId = useId();
  const stopRef = useRef<HTMLButtonElement>(null);
  // The question closes once the job stops; it stays open (busy) while the request is on its way.
  const wasStopping = useRef(false);
  useEffect(() => {
    if (wasStopping.current && !stopping && !stopError) setAsking(false);
    wasStopping.current = stopping;
  }, [stopping, stopError]);

  const items = [
    { term: w.details.runId, value: <span className="font-num tabular-nums">{run?.status === 'running' ? run.id : w.details.notSaved}</span> },
    { term: w.details.version, value: version === undefined ? '—' : String(version) },
    { term: w.details.population, value: places || '—' },
    { term: w.details.profiles, value: props.population?.mode === 'private' ? w.notUsedPrivate : formatCount(run?.populationImpact?.sampleSize ?? DEFAULT_MICROSIM_COUNT) },
    { term: w.details.models, value: models.length > 0 ? models.join(', ') : w.details.notRecorded },
    { term: w.details.round, value: w.roundOf(progress.round) },
    { term: w.details.evaluations, value: progress.ai.simulating ? w.stageMeasure(progress.ai.simulating.completed, progress.ai.simulating.total) : plural(progress.ai.evaluated, 'citizen') },
    { term: w.details.elapsed, value: elapsed === undefined ? w.details.notSaved : formatElapsed(elapsed) },
    { term: w.details.cost, value: run?.status === 'running' ? formatUsd(run.costUsd) : w.details.notSaved },
  ];

  return (
    <div className="grid gap-4 rounded-b-panel border-t border-hairline bg-subtle/60 px-5 py-4 design:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="ghost" size="sm" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen((value) => !value)} className="-ml-2">
          {w.detailsToggle}
          <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform duration-200', open && 'rotate-180')} />
        </Button>
        {onStop && (
          <Button
            ref={stopRef}
            data-stop-action=""
            type="button"
            variant="outline"
            aria-expanded={asking}
            aria-controls={confirmId}
            onClick={() => setAsking(true)}
          >
            {w.stop}
          </Button>
        )}
      </div>
      {onStop && (
        <InlineConfirm
          id={confirmId}
          open={asking}
          tone="destructive"
          title={w.stopTitle}
          body={w.stopBody}
          confirmLabel={w.stopConfirm}
          busy={stopping}
          returnFocusRef={stopRef}
          onConfirm={() => onStop()}
          onCancel={() => setAsking(false)}
        />
      )}
      {stopError && (
        <p role="alert" className="flex items-start gap-2 text-table font-semibold text-blocked">
          <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {w.stopFailed(stopError)}
        </p>
      )}
      <div id={detailsId} hidden={!open} className="rounded-panel border border-hairline bg-panel px-4 py-4">
        <Facts items={items} />
      </div>
    </div>
  );
}
