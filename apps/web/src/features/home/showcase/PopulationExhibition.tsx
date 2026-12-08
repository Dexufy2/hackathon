import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_MICROSIM_COUNT } from '@civic/core';
import { cn } from '@utils/cn';
import { DomainDetail, DomainList, FoundationHeader, type MethodNote } from './DataFoundation';
import { DataStreams, type StreamGeometry } from './DataStreams';
import { HouseholdInspector } from './HouseholdInspector';
import { PopulationField } from './PopulationField';
import { StatisticalEngine, type EngineFocus } from './StatisticalEngine';
import { POPULATION_AT, delay, emergence, startClock } from './populationEntrance';
import { layoutPopulation } from './populationLayout';
import { DOMAINS, type DomainKey, type ShowcasePopulation } from './populationShowcaseModel';
import { usePopulationShowcase } from './usePopulationShowcase';
import './populationExhibition.css';

// Page 01 of How it works, laid out as the reference draws it: Malaysia's official statistics pass through a
// statistical engine and become a population that can be simulated. White carries the data and the method (66%),
// institutional blue the result (34%), joined by measured streams:
//   13 OpenDOSM datasets in ten domains   ->   the engine: sampling, allocation, weighting   ->   10,000 synthetic profiles
// The profiles are drawn in a worker by @civic/core's own generator from the committed data pack: no API request.

const formatted = (value: number) => value.toLocaleString('en-MY');
/** The engine's outer ring, as a share of its drawn width (StatisticalEngine draws it at 96 of 200, 1.5 wide). */
const ENGINE_RING = 97 / 200;
/** How far inside the blue panel the five outflows meet, as a share of its width. */
const TARGET_INSET = 0.07;

/** The credibility strip, in the reference's words; each figure is the data pack's or the generator's own. */
const STRIP = [
  { figure: '16/16', caption: 'States and territories' },
  { figure: '100', caption: 'Income percentile bands' },
  { figure: 'Reproducible', caption: 'Same inputs. Same population.' },
];

type Method = 'sampling' | 'allocation' | 'weighting';
const METHOD_FOCUS: Record<Method, EngineFocus> = { sampling: 'strata', allocation: 'allocation', weighting: 'weighting' };

/** What each of the engine's three methods does, from the drawn population and the generator (stratifiedCitizens.ts). */
function methodNotes(population: ShowcasePopulation | null | undefined): Record<Method, MethodNote> {
  const year = (id: string) => {
    const found = population?.datasets.find((dataset) => dataset.id === id)?.year;
    return found === undefined ? id : `${id} (${found})`;
  };
  const count = formatted(population?.count ?? DEFAULT_MICROSIM_COUNT);
  const weights = population?.states.map((state) => Math.round(state.households / state.sample)) ?? [];
  const low = weights.length ? Math.min(...weights) : null;
  const high = weights.length ? Math.max(...weights) : null;
  const mean = population ? formatted(Math.round(population.households / population.count)) : null;
  return {
    sampling: {
      title: 'Sampling · middle ring',
      figure: '100 income strata',
      body: 'Each state’s profiles are spread evenly across its 100 income percentile bands.',
      source: year('hies_state_percentile'),
    },
    allocation: {
      title: 'Allocation · outer ring',
      figure: `${population?.states.length ?? 16} states`,
      body: `The ${count} profiles are shared out in proportion to each state’s households.`,
      source: year('hh_profile_state'),
    },
    weighting: {
      title: 'Weighting · inner ring',
      figure: mean ? `≈${mean} households each` : 'Households per profile',
      body: population && low !== null && high !== null
        ? `${formatted(population.households)} households ÷ ${count} profiles: ${formatted(low)} to ${formatted(high)} by state.`
        : 'Each profile stands for its state’s households divided by its profiles.',
      source: year('hh_profile_state'),
    },
  };
}

interface CaptionProps {
  method: Method | null;
  notes: Record<Method, MethodNote>;
  onMethod: (method: Method | null) => void;
}

/** Statistical engine, and its three methods. Pointing at or focusing a method lights its ring and explains it. */
function EngineCaption({ method, notes, onMethod }: CaptionProps) {
  const methods: Method[] = ['sampling', 'allocation', 'weighting'];
  return (
    <div className="pe-fade text-center" style={delay(1150)}>
      <h3 className="text-[clamp(1rem,2.2vh,1.25rem)] leading-tight font-bold text-ink">Statistical engine</h3>
      <p className="mt-0.5 text-caption whitespace-nowrap text-ink-muted" onMouseLeave={() => onMethod(null)}>
        {methods.map((key, index) => (
          <span key={key}>
            {index > 0 && <span aria-hidden="true"> · </span>}
            <button
              type="button"
              aria-describedby={`pe-method-${key}`}
              onMouseEnter={() => onMethod(key)}
              onFocus={() => onMethod(key)}
              onBlur={() => onMethod(null)}
              onClick={() => onMethod(key)}
              className={cn(
                'cursor-help rounded-[2px] underline decoration-dotted decoration-1 underline-offset-[3px] transition-colors duration-150',
                method === key ? 'text-signboard decoration-signboard' : 'decoration-hairline hover:text-signboard',
              )}
            >
              {key[0]!.toUpperCase() + key.slice(1)}
            </button>
            <span id={`pe-method-${key}`} hidden>{`${notes[key].title}. ${notes[key].figure}. ${notes[key].body} Source: ${notes[key].source}.`}</span>
          </span>
        ))}
      </p>
    </div>
  );
}

export function PopulationExhibition() {
  const population = usePopulationShowcase();
  const [selected, setSelected] = useState<DomainKey>('income');
  const [preview, setPreview] = useState<DomainKey | null>(null);
  const [method, setMethod] = useState<Method | null>(null);
  const [pulse, setPulse] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [geometry, setGeometry] = useState<StreamGeometry | null>(null);

  const section = useRef<HTMLElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const engine = useRef<SVGSVGElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const clock = useRef<number | null>(null);

  const shown = preview ?? selected;
  const domain = DOMAINS.find((item) => item.key === shown)!;
  const layout = useMemo(() => (population ? layoutPopulation(population) : null), [population]);
  const shares = useMemo(() => population?.states.map((state) => state.sample / population.count) ?? null, [population]);
  const notes = useMemo(() => methodNotes(population), [population]);
  const profile = population ? chosen ?? population.representatives[4]! : null;

  const select = (key: DomainKey) => {
    setSelected(key);
    setPreview(null);
    setPulse((count) => count + 1);
  };

  // The count climbs with the population's emergence, then stays at 10,000. It writes straight to the text node, so
  // the page does not re-render sixty times a second.
  useEffect(() => {
    const element = counter.current;
    if (!element) return;
    const start = startClock(clock);
    let request = 0;
    const tick = (now: number) => {
      const progress = emergence(now, start);
      element.textContent = formatted(Math.round(progress * DEFAULT_MICROSIM_COUNT));
      if (progress < 1) request = requestAnimationFrame(tick);
    };
    tick(performance.now());
    return () => cancelAnimationFrame(request);
  }, []);

  // Parts that arrive with the population (the engine's state arcs, the field, the inspector) start their entrance late.
  // Moving their CSS animations back to the page's opening keeps every part on the one schedule.
  useLayoutEffect(() => {
    const root = section.current;
    if (!population || !root || typeof root.getAnimations !== 'function') return;
    const opened = startClock(clock) - POPULATION_AT;
    for (const animation of root.getAnimations({ subtree: true })) {
      if (!(animation instanceof CSSAnimation) || animation.animationName === 'pe-pulse') continue;
      if (animation.startTime === null || Number(animation.startTime) > opened) animation.startTime = opened;
    }
  }, [population]);

  // Measures where the streams start and end. Side by side only: when the parts stack, the streams step aside.
  useEffect(() => {
    const root = section.current;
    if (!root) return;
    let live = true;
    const measure = () => {
      if (!live) return;
      // The overlay sits in the section's padding box, so positions are taken from inside its border.
      const outer = root.getBoundingClientRect();
      const base = { left: outer.left + root.clientLeft, top: outer.top + root.clientTop, width: root.clientWidth, height: root.clientHeight };
      const engineBox = engine.current?.getBoundingClientRect();
      const panelBox = panel.current?.getBoundingClientRect();
      const boxes = tabs.current.flatMap((tab) => (tab ? [tab.getBoundingClientRect()] : []));
      const listRight = Math.max(...boxes.map((box) => box.right));
      if (!engineBox || !panelBox || boxes.length !== DOMAINS.length || engineBox.left < listRight + 24 || panelBox.left < engineBox.right) {
        setGeometry(null);
        return;
      }
      // Ten streams leave the list's right edge, evenly spaced: in each row, the first column's above the second's.
      const pitch = boxes[1]!.top - boxes[0]!.top;
      const rows = DOMAINS.length / 2;
      const fieldBox = field.current?.getBoundingClientRect();
      setGeometry({
        width: base.width,
        height: base.height,
        ports: boxes.map((box, index) => ({
          x: listRight - base.left + 6,
          y: box.top + box.height / 2 + (index < rows ? -pitch / 4 : pitch / 4) - base.top,
        })),
        engine: { x: engineBox.left + engineBox.width / 2 - base.left, y: engineBox.top + engineBox.height / 2 - base.top, r: engineBox.width * ENGINE_RING },
        edge: panelBox.left - base.left,
        target: {
          x: panelBox.left + panelBox.width * TARGET_INSET - base.left,
          y: (fieldBox && fieldBox.height > 0 ? fieldBox.top + fieldBox.height / 2 : engineBox.top + engineBox.height / 2) - base.top,
        },
      });
    };
    const observer = new ResizeObserver(measure);
    for (const element of [root, band.current, engine.current, detail.current, panel.current, field.current]) {
      if (element) observer.observe(element);
    }
    void document.fonts?.ready.then(measure);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [population]);

  const focus: EngineFocus | null = method ? METHOD_FOCUS[method] : shown === 'income' ? 'strata' : shown === 'households' ? 'allocation' : null;

  return (
    <section
      ref={section}
      aria-labelledby="showcase-chapter"
      className="pe-section relative isolate flex min-w-0 flex-1 flex-col overflow-hidden rounded-panel border border-hairline bg-panel text-ink [--pe-gap:clamp(0.25rem,0.8vh,0.5rem)] [--pe-pill:clamp(1.375rem,3.1vh,1.75rem)] [--pe-pills:calc(5*var(--pe-pill)+4*var(--pe-gap))] min-[900px]:grid min-[900px]:grid-cols-[minmax(0,66fr)_minmax(0,34fr)]"
    >
      <div className="flex min-h-0 min-w-0 flex-col px-[clamp(1.25rem,3.7%,2.5rem)] pt-[clamp(1rem,2.6vh,1.75rem)] pb-[clamp(1rem,2.6vh,1.75rem)]">
        <p className="pe-fade text-[0.6875rem] leading-4 font-semibold tracking-[0.16em] text-signboard uppercase" style={delay(0)}>
          01 / Mathematical intelligence
        </p>
        <h2 id="showcase-chapter" className="pe-rise mt-[clamp(0.375rem,1.2vh,0.75rem)] text-[clamp(2.25rem,min(3.4vw,5.4vh),3.25rem)] leading-[1.12] font-bold tracking-[-0.03em]" style={delay(40)}>
          <span className="block">Real data.</span>
          <span className="block text-signboard">Mathematical precision.</span>
        </h2>
        <p className="pe-rise mt-[clamp(0.25rem,0.9vh,0.625rem)] text-[clamp(0.8125rem,1.75vh,0.9375rem)] leading-snug text-ink-muted" style={delay(80)}>
          From Malaysia’s official statistics to a population we can simulate.
        </p>

        <div ref={band} className="@container/band flex min-h-0 flex-1 flex-col justify-center py-[clamp(0.5rem,1.6vh,1rem)]">
          <div className="flex flex-col gap-6 [--pe-engine:min(28cqw,23vh,15rem)] @min-[34rem]/band:grid @min-[34rem]/band:grid-cols-[203fr_83fr_146fr_67fr] @min-[34rem]/band:gap-0">
            <div className="@min-[34rem]/band:col-span-2 @min-[34rem]/band:col-start-1 @min-[34rem]/band:row-start-1 @min-[34rem]/band:mb-[clamp(0.875rem,2.8vh,1.5rem)]">
              <FoundationHeader />
            </div>
            <div className="@min-[34rem]/band:col-start-1 @min-[34rem]/band:row-start-2">
              <DomainList selected={selected} shown={shown} onSelect={select} onPreview={setPreview} tabs={tabs} />
            </div>
            <div ref={detail} className="h-[calc(3*1rem+0.125rem)] @min-[34rem]/band:col-span-2 @min-[34rem]/band:col-start-1 @min-[34rem]/band:row-start-3 @min-[34rem]/band:mt-[clamp(0.625rem,1.8vh,1rem)]">
              <DomainDetail domain={domain} population={population} note={method ? notes[method] : null} />
            </div>
            {/* The engine is centred on the list of domains and may reach past it, so it sits out of the grid's flow. */}
            <div className="relative h-(--pe-engine) @min-[34rem]/band:col-start-3 @min-[34rem]/band:row-start-2 @min-[34rem]/band:h-auto">
              <div className="absolute top-1/2 left-1/2 size-(--pe-engine) -translate-1/2">
                <StatisticalEngine
                  ref={engine}
                  shares={shares}
                  activeState={population && profile !== null ? population.stateIndex[profile]! : null}
                  focus={focus}
                />
              </div>
            </div>
            <div className="@min-[34rem]/band:col-start-3 @min-[34rem]/band:row-start-3 @min-[34rem]/band:mt-[max(0.5rem,calc(var(--pe-engine)/2-var(--pe-pills)/2+0.5rem))]">
              <EngineCaption method={method} notes={notes} onMethod={setMethod} />
            </div>
          </div>
        </div>

        {/* Three figures on one baseline: each pair is laid into the strip's two rows, figure above caption. */}
        <dl className="pe-fade grid grid-flow-col grid-cols-3 grid-rows-[auto_auto] gap-x-4 gap-y-[clamp(0.5rem,1.2vh,0.75rem)] border-t border-hairline pt-[clamp(0.75rem,2vh,1.125rem)]" style={delay(1500)}>
          {STRIP.map((item) => (
            <div key={item.figure} className="contents">
              <dt className={cn('pe-figure self-end text-signboard', item.figure === 'Reproducible' ? 'text-[clamp(1.125rem,3vh,1.625rem)] tracking-[-0.02em]' : 'text-[clamp(1.5rem,3.9vh,2.125rem)]')}>{item.figure}</dt>
              <dd className="text-caption text-ink-muted">{item.caption}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div
        ref={panel}
        data-surface="rail"
        className="@container/panel relative flex min-h-[36rem] min-w-0 flex-col items-center bg-[#123F69] px-[8%] pt-[clamp(1.25rem,4.2vh,2.25rem)] pb-[clamp(1rem,3.2vh,1.75rem)] text-center text-white min-[900px]:min-h-0"
      >
        <p className="pe-fade text-[0.6875rem] leading-4 font-semibold tracking-[0.16em] text-rail-soft uppercase" style={delay(1300)}>
          Simulated population
        </p>
        <h3 className="pe-fade mt-[clamp(1rem,3.6vh,2rem)]" style={delay(1350)}>
          <span ref={counter} aria-hidden="true" className="pe-figure block text-[min(10.3vh,23cqi)]">
            {formatted(DEFAULT_MICROSIM_COUNT)}
          </span>
          <span className="sr-only">{formatted(DEFAULT_MICROSIM_COUNT)} </span>
          <span className="mt-[clamp(0.625rem,2vh,1.125rem)] block text-[clamp(1.125rem,2.6vh,1.5rem)] leading-tight font-bold">Synthetic profiles</span>
        </h3>
        <p className="pe-fade mt-1 text-caption text-rail-soft" style={delay(1350)}>Mathematically generated.</p>

        {population && layout && profile !== null ? (
          <>
            <PopulationField
              ref={field}
              population={population}
              layout={layout}
              highlight={domain.highlight ?? null}
              guide={domain.guide ?? null}
              selected={profile}
              onSelect={setChosen}
              clock={clock}
            />
            <HouseholdInspector population={population} index={profile} />
          </>
        ) : (
          <p className="grid flex-1 place-items-center text-center text-caption text-rail-soft">
            {population === null ? 'This browser can’t draw the population here. The figures above still hold.' : ''}
          </p>
        )}
      </div>

      {geometry && <DataStreams geometry={geometry} shown={shown} pulse={pulse} />}
    </section>
  );
}
