import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { cn } from '@utils/cn';
import { EDGE_CASES_PER_ROUND, layers, overview, steps, type Layer, type LayerContent, type Part, type Step } from './intelligenceAtlasContent';
import { buildScene, cameraFor, type Card, type Scene, type StreamId } from './intelligenceAtlasScene';
import './intelligenceAtlas.css';

// Page 02 of How it works: the Intelligence Atlas, composed after the owner's reference. Institutional blue holds the
// landscape of one test run, left to right in the order the code runs it: policy and population, round 1's 100
// citizens, up to 24 AI edge cases around the call that proposes them, the findings. White holds the inspector: the two
// figures, each a layer to explore, and the purpose of what is shown, where the run can also be stepped through.
// Choosing a layer or a step moves the camera to its station, dims the rest and plays its activation once. Nothing
// loops: after the entrance the page is still until someone chooses something. No model is called.

type View = { kind: 'overview' } | { kind: 'layer'; layer: Layer } | { kind: 'step'; index: number };
type Play = Step['play'] | 'layer-citizens' | 'layer-edges';
interface Glint { x: number; y: number; r: number; delay: number; ring?: boolean }
interface Signal { stream: StreamId; line: number; delay: number }

const ENTRANCE_MS = 2400;
const delay = (ms: number) => ({ '--d': `${Math.round(ms)}ms` }) as CSSProperties;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** Figures in the platform sans: the app's faces draw a slashed zero, which reads as code (see Page 01). */
function Digits({ text, svg = false }: { text: string; svg?: boolean }) {
  return (
    <>
      {text.split(/(\d[\d,]*)/).map((part, index) => {
        if (index % 2 === 0) return part;
        return svg ? <tspan key={index} className="atlas-digits">{part}</tspan> : <span key={index} className="atlas-digits">{part}</span>;
      })}
    </>
  );
}

/** The stage's size and its header's height in CSS pixels, kept current as the window resizes. */
function useStageSize(stage: RefObject<HTMLDivElement | null>, header: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0, header: 0 });
  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () => {
      const next = { width: element.clientWidth, height: element.clientHeight, header: header.current?.offsetHeight ?? 0 };
      setSize((previous) => (previous.width === next.width && previous.height === next.height && previous.header === next.header ? previous : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (header.current) observer.observe(header.current);
    return () => observer.disconnect();
  }, [stage, header]);
  return size;
}

const signalsOn = (stream: StreamId, lines: number[], from: number, stagger = 35): Signal[] =>
  lines.map((line, index) => ({ stream, line, delay: from + index * stagger }));

/** What lights when a step or layer is chosen: white glints over its nodes and signals along its streams, played once. */
function activation(scene: Scene, play: Play): { glints: Glint[]; signals: Signal[]; scan?: boolean } {
  const { citizens, edges, unclear } = scene;
  const left = citizens.x - citizens.rx;
  const span = citizens.rx * 2;
  const wave = (from: number, length: number) => citizens.points.map((point) => ({ ...point, delay: from + ((point.x - left) / span) * length }));
  const edgeGlints = (from: number) => edges.points.map((point) => ({
    ...point, delay: from + (point.round === 3 ? 380 : 0) + (point.id % EDGE_CASES_PER_ROUND) * 30,
  }));
  switch (play) {
    case 'read': return { glints: [], signals: [] };
    case 'seed': return { glints: wave(380, 620), signals: signalsOn('inputs', [2, 6, 10, 14, 17], 0) };
    case 'rules': return { glints: wave(440, 900), signals: signalsOn('inputs', [0, 4, 8, 12, 16], 0), scan: true };
    case 'simulate': return {
      // Ten calls of ten, at most three at a time: the batches, drawn from the centre out, light in waves of three.
      glints: citizens.points.map((point) => ({ ...point, delay: 120 + Math.floor(point.batch / 3) * 430 + (point.id % 10) * 14 })),
      signals: [],
    };
    case 'edges': return { glints: edgeGlints(440), signals: signalsOn('swarm', [1, 5, 9, 13, 17], 0) };
    case 'review': return {
      glints: unclear.map((point, index) => ({ ...point, ring: true, delay: 100 + index * 110 })),
      signals: signalsOn('findings', [0, 2, 4, 6], 760, 40),
    };
    case 'findings': return { glints: [], signals: signalsOn('findings', [0, 1, 2, 3, 4, 5, 6], 0, 30) };
    case 'layer-citizens': return { glints: wave(280, 520), signals: signalsOn('inputs', [3, 9, 15], 0) };
    case 'layer-edges': return { glints: edgeGlints(380), signals: signalsOn('swarm', [2, 8, 14], 0) };
  }
}

const entranceSignals: Signal[] = [
  ...signalsOn('inputs', [1, 5, 9, 13, 16], 1400, 25),
  ...signalsOn('swarm', [2, 7, 12, 16], 1500, 25),
  ...signalsOn('findings', [1, 3, 5], 1620, 30),
];

/** The reference's document node: a card holding the policy and the population it is tested on. */
function InputsCard({ scene, tone, reading }: { scene: Scene; tone?: string; reading?: number }) {
  const { x, y, width, height } = scene.inputs;
  const u = scene.u;
  const left = x + 31 * u;
  const top = y + 11 * u;
  const right = x + 64 * u;
  const bottom = y + 44 * u;
  const fold = 10 * u;
  const lines = [y + 29 * u, y + 36 * u].map((lineY) => `M${x + 38 * u} ${lineY}H${x + 57 * u}`);
  return (
    <g className={cn('atlas-part atlas-enter', tone)} style={delay(260)}>
      <rect x={x} y={y} width={width} height={height} rx={4 * u} className="atlas-card" />
      <path d={`M${left} ${top}H${right - fold}L${right} ${top + fold}V${bottom}H${left}Z M${right - fold} ${top}V${top + fold}H${right}`} className="atlas-doc" />
      {lines.map((d) => <path key={d} d={d} className="atlas-doc-line" />)}
      {reading !== undefined && lines.map((d, index) => (
        <path key={`${reading}-${d}`} d={d} pathLength={1} className="atlas-draw atlas-doc-ink" style={delay(200 + index * 260)} />
      ))}
      <text x={x + width / 2} y={y + 56 * u} textAnchor="middle" className="atlas-card-label" style={{ fontSize: Math.max(11, 9.5 * u) }}>Policy + Population</text>
    </g>
  );
}

/** The reference's white findings card: three written lines under its name. */
function FindingsCard({ card, u, tone, writing }: { card: Card; u: number; tone?: string; writing?: number }) {
  const { x, y, width, height } = card;
  const lines = [[16, 86], [28, 76], [40, 90]].map(([lineY, end]) => `M${x + 17 * u} ${y + lineY! * u}H${x + end! * u}`);
  return (
    <g className={cn('atlas-part atlas-enter-quick', tone)} style={delay(1880)}>
      <rect x={x} y={y} width={width} height={height} rx={4 * u} className="atlas-findings" />
      {lines.map((d) => <path key={d} d={d} className="atlas-findings-line" strokeWidth={Math.max(2.5, 3 * u)} />)}
      {writing !== undefined && lines.map((d, index) => (
        <path key={`${writing}-${d}`} d={d} pathLength={1} strokeWidth={Math.max(2.5, 3 * u)} className="atlas-draw atlas-findings-ink" style={delay(420 + index * 180)} />
      ))}
      <text x={x + width / 2} y={y + 59 * u} textAnchor="middle" className="atlas-findings-label" style={{ fontSize: Math.max(12, 11 * u) }}>Policy findings</text>
    </g>
  );
}

/** Four corner marks around the station the camera is on, the landscape's one precision instrument. */
function Reticle({ x, y, rx, ry }: { x: number; y: number; rx: number; ry: number }) {
  const arm = Math.min(rx, ry) * .22;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  return (
    <g className="atlas-reticle" aria-hidden="true">
      {corners.map(([sx, sy]) => (
        <path key={`${sx}${sy}`} d={`M${x + sx * rx} ${y + sy * ry - sy * arm}V${y + sy * ry}H${x + sx * rx - sx * arm}`} />
      ))}
    </g>
  );
}

interface LandscapeProps { scene: Scene; view: View; play: number; entering: boolean; onPick: (layer: Layer) => void }

function Landscape({ scene, view, play, entering, onPick }: LandscapeProps) {
  const layer = view.kind === 'layer' ? layers.find((item) => item.id === view.layer) : undefined;
  const step = view.kind === 'step' ? steps[view.index] : undefined;
  const lit = layer ? new Set<Part>(layer.parts) : step ? new Set<Part>(step.parts) : undefined;
  const tone = (part: Part) => (!lit ? undefined : lit.has(part) ? 'is-lit' : 'is-dim');
  const focus = layer?.focus ?? step?.focus ?? 'all';
  const camera = cameraFor(scene, focus);
  const kind: Play | undefined = step?.play ?? (layer ? (`layer-${layer.id}` as Play) : undefined);
  const active = kind ? activation(scene, kind) : undefined;
  const signals = entering ? entranceSignals : active?.signals ?? [];
  const { citizens, edges, findings, inputs, u } = scene;
  const box = (card: Card) => ({ x: card.x + card.width / 2, y: card.y + card.height / 2, rx: card.width / 2 + 9 * u, ry: card.height / 2 + 9 * u });
  const reticle = focus === 'citizens' ? { x: citizens.x, y: citizens.y, rx: citizens.rx + 14 * u, ry: citizens.ry + 12 * u }
    : focus === 'edges' ? { x: edges.x, y: edges.y, rx: edges.rx + 14 * u, ry: edges.ry + 12 * u }
      : focus === 'inputs' ? box(inputs)
        : focus === 'findings' ? box(findings) : undefined;
  const streamDelay: Record<StreamId, number> = { inputs: 320, swarm: 840, findings: 1360 };

  return (
    <svg
      aria-hidden="true" focusable="false" viewBox={`0 0 ${scene.width} ${scene.height}`}
      className={cn('absolute inset-0 size-full', scene.width < 640 && 'atlas-compact')}
    >
      <g className="atlas-camera" style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})` }}>
        {/* Faint concentric ellipses: the ground the run stands on, seen in perspective. */}
        <g className="atlas-rings atlas-enter-fade" style={delay(60)}>
          {scene.rings.map((ring) => <ellipse key={ring.rx} cx={ring.x} cy={ring.y} rx={ring.rx} ry={ring.ry} />)}
        </g>

        {(Object.keys(scene.streams) as StreamId[]).map((id) => (
          <g key={id} className={cn('atlas-part atlas-streams', `atlas-streams-${id}`, tone(`stream:${id}`))}>
            {scene.streams[id].map((d, index) => (
              <path key={index} d={d} pathLength={1} className="atlas-stream atlas-enter-draw" style={delay(streamDelay[id] + index * 12)} />
            ))}
          </g>
        ))}

        <InputsCard scene={scene} tone={tone('inputs')} reading={step?.play === 'read' ? play : undefined} />

        {/* Round 1: a sunflower of 100, born from the centre out. */}
        <g className={cn('atlas-part', tone('citizens'))}>
          {citizens.points.map((point) => (
            <circle
              key={point.id} cx={point.x} cy={point.y} r={point.r} opacity={point.opacity}
              className="atlas-citizen atlas-enter" style={delay(400 + point.id * 4.6)}
            />
          ))}
        </g>

        {/* Rounds 2 and 3: up to 24 edge cases, each joined to the architect call that proposed it. */}
        <g className={cn('atlas-part', tone('edges'))}>
          {edges.points.map((point) => (
            <path
              key={point.id} d={`M${point.x} ${point.y}L${edges.x} ${edges.y}`} pathLength={1}
              className="atlas-spoke atlas-enter-draw" style={delay(900 + point.id * 20)}
            />
          ))}
          <circle cx={edges.x} cy={edges.y} r={Math.max(2.4, 2.8 * u)} className="atlas-core atlas-enter" style={delay(880)} />
          {edges.points.map((point) => (
            <circle
              key={point.id} cx={point.x} cy={point.y} r={point.r}
              className="atlas-edge atlas-enter" style={delay(900 + point.id * 20)}
            />
          ))}
        </g>

        <FindingsCard
          card={findings} u={u} tone={tone('findings')}
          writing={step?.play === 'findings' || step?.play === 'review' ? play : undefined}
        />

        <g className={cn('atlas-unclear', lit?.has('unclear') && 'is-shown')}>
          {scene.unclear.map((point, index) => (
            <g key={index}>
              <circle cx={point.x} cy={point.y} r={point.r} />
              <circle cx={point.x} cy={point.y} r={point.dot} className="atlas-unclear-dot" />
            </g>
          ))}
        </g>

        {/* The reference's names for the two clusters, each over what it counts in the code. A focused station is named
            in the Purpose column instead, so the names step aside while the camera is close. */}
        <g className={cn('atlas-stations', focus !== 'all' && 'is-hidden')}>
          <g className={cn('atlas-part', tone('citizens'))}>
            <g className="atlas-enter-fade" style={delay(700)}>
              <text x={citizens.x} y={scene.labelY} textAnchor="middle" className="atlas-station" style={{ fontSize: Math.max(11.5, 10 * u) }}>SWARM INTELLIGENCE</text>
              <text x={citizens.x} y={scene.labelY + Math.max(15, 14 * u)} textAnchor="middle" className="atlas-station-note">
                <Digits svg text="100 seeded citizens · round 1" />
              </text>
            </g>
          </g>
          <g className={cn('atlas-part', tone('edges'))}>
            <g className="atlas-enter-fade" style={delay(1150)}>
              <text x={edges.x} y={scene.labelY} textAnchor="middle" className="atlas-station" style={{ fontSize: Math.max(11.5, 10 * u) }}>SPECIALISED INTELLIGENCE</text>
              <text x={edges.x} y={scene.labelY + Math.max(15, 14 * u)} textAnchor="middle" className="atlas-station-note">
                <Digits svg text="Up to 24 edge cases · rounds 2–3" />
              </text>
            </g>
          </g>
        </g>

        {/* Pointer shortcuts to the two layers; the inspector's buttons are the keyboard's way in. */}
        <ellipse className="atlas-hit" cx={citizens.x} cy={citizens.y} rx={citizens.rx} ry={citizens.ry} onClick={() => onPick('citizens')} />
        <ellipse className="atlas-hit" cx={edges.x} cy={edges.y} rx={edges.rx} ry={edges.ry} onClick={() => onPick('edges')} />

        {reticle && <Reticle key={`${focus}-${play}`} {...reticle} />}

        {active?.scan && (
          <path
            key={`scan-${play}`} className="atlas-scan"
            style={{ ...delay(440), '--travel': `${citizens.rx * 2.1}px` } as CSSProperties}
            d={`M${citizens.x - citizens.rx * 1.05} ${citizens.y - citizens.ry}V${citizens.y + citizens.ry}`}
          />
        )}
        <g key={`signals-${entering ? 'entrance' : play}`}>
          {signals.map((signal) => (
            <path key={`${signal.stream}-${signal.line}`} d={scene.streams[signal.stream][signal.line]} pathLength={1} className="atlas-signal" style={delay(signal.delay)} />
          ))}
        </g>
        <g key={`glints-${play}`}>
          {active?.glints.map((glint, index) => (
            <circle key={index} cx={glint.x} cy={glint.y} r={glint.r} className={glint.ring ? 'atlas-glint-ring' : 'atlas-glint'} style={delay(glint.delay)} />
          ))}
        </g>
      </g>
    </svg>
  );
}

function LayerButton({ layer, pressed, onToggle }: { layer: LayerContent; pressed: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={`${layer.figure} ${layer.name}: ${layer.caption.toLowerCase()}`}
      aria-describedby={`atlas-layer-${layer.id}`}
      onClick={onToggle}
      className="atlas-layer atlas-column"
    >
      <span className="atlas-eyebrow" aria-hidden="true"><Digits text={`${layer.index} / ${layer.kicker}`} /></span>
      <span className="atlas-layer-row">
        <span className="atlas-figure">{layer.figure}</span>
        <span className="min-w-0">
          <span className="atlas-layer-name">{layer.name}</span>
          <span id={`atlas-layer-${layer.id}`} className="atlas-layer-tagline">{layer.tagline}</span>
          <span className="atlas-layer-caption"><Digits text={layer.caption} /></span>
        </span>
      </span>
      <span className="atlas-layer-action" aria-hidden="true">
        {pressed ? <>Back to overview <RotateCcw className="size-3.5" /></> : <>Explore layer <ArrowUpRight className="size-3.5" /></>}
      </span>
    </button>
  );
}

export function IntelligenceAtlas() {
  const stageRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const size = useStageSize(stageRef, headerRef);
  const scene = useMemo(
    () => buildScene(size.width || 1100, size.height || 480, size.header || undefined),
    [size.width, size.height, size.header],
  );
  const [view, setView] = useState<View>({ kind: 'overview' });
  const [play, setPlay] = useState(0);
  const [entering, setEntering] = useState(() => !prefersReducedMotion());
  const controlsRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<'start' | 'next' | null>(null);

  useEffect(() => {
    if (!entering) return;
    const timer = window.setTimeout(() => setEntering(false), ENTRANCE_MS);
    return () => window.clearTimeout(timer);
  }, [entering]);

  // A control that leaves the page as the view changes hands keyboard focus to the control that replaces it.
  useEffect(() => {
    const target = pendingFocus.current === 'start' ? startRef.current : pendingFocus.current === 'next' ? nextRef.current : null;
    pendingFocus.current = null;
    target?.focus();
  }, [view]);

  const focusInControls = () => typeof document !== 'undefined' && !!controlsRef.current?.contains(document.activeElement);
  const choose = (next: View) => {
    setEntering(false);
    setView(next);
    setPlay((value) => value + 1);
  };
  const toggleLayer = (layer: Layer) => choose(view.kind === 'layer' && view.layer === layer ? { kind: 'overview' } : { kind: 'layer', layer });
  const goStep = (index: number) => {
    if (view.kind !== 'step' && focusInControls()) pendingFocus.current = 'next';
    choose({ kind: 'step', index: Math.max(0, Math.min(steps.length - 1, index)) });
  };
  const reset = () => {
    if (focusInControls()) pendingFocus.current = 'start';
    choose({ kind: 'overview' });
  };

  const stepIndex = view.kind === 'step' ? view.index : -1;
  const onControlsKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (view.kind !== 'step') return;
    const target = event.key === 'ArrowRight' ? stepIndex + 1 : event.key === 'ArrowLeft' ? stepIndex - 1
      : event.key === 'Home' ? 0 : event.key === 'End' ? steps.length - 1 : undefined;
    if (target === undefined) return;
    event.preventDefault();
    if (target >= 0 && target < steps.length && target !== stepIndex) goStep(target);
  };
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape' && view.kind !== 'overview') {
      event.preventDefault();
      reset();
    }
  };

  const layer = view.kind === 'layer' ? layers.find((item) => item.id === view.layer) : undefined;
  const step = steps[stepIndex];
  const title = step?.title ?? layer?.purposeTitle ?? overview.title;
  const purpose = step?.purpose ?? layer?.purpose ?? overview.purpose;
  const atStart = stepIndex === 0;
  const atEnd = stepIndex === steps.length - 1;

  return (
    <section
      aria-labelledby="showcase-chapter"
      onKeyDown={onKey}
      data-entering={entering || undefined}
      className="atlas flex min-w-0 flex-1 flex-col overflow-hidden rounded-panel border border-hairline bg-panel text-ink"
    >
      <div
        ref={stageRef}
        style={{ '--head': `${size.header || 0}px` } as CSSProperties}
        className="atlas-stage relative isolate min-h-[30rem] flex-[73_1_0] overflow-hidden text-white min-[700px]:min-h-[23rem]"
      >
        <Landscape scene={scene} view={view} play={play} entering={entering} onPick={toggleLayer} />
        <div aria-hidden="true" className="atlas-scrim pointer-events-none absolute inset-0" />

        <header ref={headerRef} className="pointer-events-none relative z-10 flex flex-col gap-3 px-(--pad-x) pt-(--pad-y) min-[700px]:flex-row min-[700px]:items-start min-[700px]:justify-between min-[700px]:gap-6">
          <div className="atlas-head">
            <p className="atlas-eyebrow atlas-eyebrow-stage"><Digits text="02 / Artificial intelligence" /></p>
            <h2 id="showcase-chapter" className="atlas-headline">Intelligence, multiplied.</h2>
            <p className="atlas-subtitle">Built to explore more. Engineered to understand deeper.</p>
          </div>
          <div className="atlas-brand shrink-0 min-[700px]:text-right">
            <p className="atlas-wordmark">amazon bedrock</p>
            <p className="atlas-note">Architecture demonstration · no live model calls</p>
          </div>
        </header>
      </div>

      <div className="atlas-inspector grid flex-[27_1_0] grid-cols-1 min-[900px]:grid-cols-[minmax(0,32.3fr)_minmax(0,32.3fr)_minmax(0,35.4fr)]">
        {layers.map((item) => (
          <LayerButton key={item.id} layer={item} pressed={layer?.id === item.id} onToggle={() => toggleLayer(item.id)} />
        ))}
        <div className="atlas-purpose atlas-column">
          <div className="flex min-h-7 items-center justify-between gap-3">
            <p className="atlas-eyebrow"><Digits text="03 / Purpose" /></p>
            <div
              ref={controlsRef} role="group" aria-label="Execution sequence, from policy to findings"
              onKeyDown={onControlsKey} className="-mr-2 flex items-center gap-0.5"
            >
              {step && (
                <>
                  <button
                    type="button" className="atlas-control" aria-label="Previous step" aria-disabled={atStart || undefined}
                    onClick={() => !atStart && goStep(stepIndex - 1)}
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  </button>
                  <span className="atlas-counter" aria-hidden="true"><Digits text={`${stepIndex + 1} / ${steps.length}`} /></span>
                  <button
                    ref={nextRef} type="button" className="atlas-control" aria-label="Next step" aria-disabled={atEnd || undefined}
                    onClick={() => !atEnd && goStep(stepIndex + 1)}
                  >
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </>
              )}
              {view.kind === 'overview'
                ? (
                  <button ref={startRef} type="button" className="atlas-control atlas-control-text" onClick={() => goStep(0)}>
                    Step through the run <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                )
                : (
                  <button type="button" className="atlas-control atlas-control-text" onClick={reset}>
                    <RotateCcw className="size-3.5" aria-hidden="true" /> Show all
                  </button>
                )}
            </div>
          </div>
          <div aria-live="polite" className="atlas-purpose-body">
            <p className="atlas-purpose-title">
              {step && <span className="sr-only">Step {stepIndex + 1} of {steps.length}: </span>}
              <Digits text={title} />
            </p>
            <p className="atlas-purpose-text">
              {step && <><span className="font-semibold text-ink"><Digits text={`${step.model}.`} /></span>{' '}</>}
              <Digits text={purpose} />
            </p>
            {view.kind === 'overview' && <p className="atlas-purpose-caption">{overview.caption}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
