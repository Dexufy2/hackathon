import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { BrandMark } from '@components/BrandMark/BrandMark';
import { Landscape } from './HumanTransformationArt';
import { barriers, equation, eyebrow, headline, honesty, sides, subtitle, type Side } from './humanTransformationContent';
import { buildScene, sceneHeight, SCENE_WIDTH, type Scene } from './humanTransformationScene';
import './humanTransformation.css';

// Page 03 of How it works: what the mathematics of Page 01 and the AI of Page 02 are for. One row of people, drawn
// twice: left of the divider after policy refinement, in the institutional blue; right of it before, grey, where three
// of them meet a barrier nobody has seen. Dragging the divider, or moving it with the keyboard, changes which side
// each person is seen on. The transformation is illustrative, and the page says so. After a 2.8 s entrance
// (particles, then nodes, converging into the land) nothing moves until someone moves the divider.

const ENTRANCE_MS = 2900;
const KEY_STEP = 2;
const PAGE_STEP = 10;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** The stage's size in CSS pixels, kept current as the window resizes. */
function useStageSize(ref: RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const width = Math.round(element.clientWidth);
      const height = Math.round(element.clientHeight);
      setSize((previous) => (previous.width === width && previous.height === height ? previous : { width, height }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

const clampSplit = (value: number) => Math.min(100, Math.max(0, Math.round(value * 10) / 10));
const listOf = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Which drawing a point is seen in: left of the divider is after refinement, right of it before. */
function sideOf(x: number, split: number): Side {
  return (x / SCENE_WIDTH) * 100 < split ? 'after' : 'before';
}

/** A scene point as a position inside the stage, which shares the scene's proportions exactly. */
const place = (scene: Scene, x: number, y: number) => ({ left: `${(x / scene.width) * 100}%`, top: `${(y / scene.height) * 100}%` });

function Operator({ kind }: { kind: 'plus' | 'equals' }) {
  return (
    <span className="ht-operator">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-full">
        {kind === 'plus' ? <path d="M12 5v14M5 12h14" /> : <path d="M5 9h14M5 15h14" />}
      </svg>
      <span className="sr-only">{kind === 'plus' ? 'plus' : 'equals'}</span>
    </span>
  );
}

/** Small marks that tie each term to the landscape: a particle disc, a network node, the Civic Zero mark. */
function TermMark({ index }: { index: number }) {
  if (index === 2) return <BrandMark size={12} className="ht-term-mark text-signboard" />;
  return (
    <svg aria-hidden="true" viewBox="0 0 14 14" className="ht-term-mark">
      {index === 0
        ? [[7, 7, 1.7], [3.4, 5.2, 1.1], [10.4, 4.6, 1.1], [4.6, 10.6, 1.1], [10.2, 10.2, 1.1], [7, 2.2, .9], [7, 12, .9]].map(([cx, cy, r]) => (
          <circle key={`${cx}${cy}`} cx={cx} cy={cy} r={r} />
        ))
        : (
          <>
            <circle cx="7" cy="7" r="5" fill="none" strokeWidth="1.4" />
            <circle cx="7" cy="7" r="1.9" />
          </>
        )}
    </svg>
  );
}

/** The words that belong to one drawing: its name and note at the top, its statement at the bottom, and what each
 * barrier marker says. They sit inside that drawing's layer, so the divider cuts them with it. A marker's words appear
 * only on the side its person stands on, so a label never contradicts the figure beneath it. */
function LayerWords({ side, scene, split }: { side: Side; scene: Scene; split: number }) {
  const words = sides[side];
  return (
    <>
      <p className="ht-side-label">
        <span className="block">{words.label}</span>
        <span className="ht-side-note">{words.note}</span>
      </p>
      <p className="ht-side-statement">{words.statement}</p>
      {scene.people.filter((person) => person.marker && person.barrier && sideOf(person.x, split) === side).map((person) => {
        const { dot, toward } = person.marker!;
        return (
          <span
            key={person.index}
            className="ht-mark-label"
            data-toward={toward < 0 ? 'left' : 'right'}
            style={place(scene, dot.x + 6.5 * toward, dot.y)}
          >
            {barriers[person.barrier!][side]}
          </span>
        );
      })}
    </>
  );
}

export function HumanTransformation() {
  const stageRef = useRef<HTMLDivElement>(null);
  const gripRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const size = useStageSize(stageRef);
  const height = sceneHeight(size.width, size.height);
  const scene = useMemo(() => buildScene(height), [height]);
  const [split, setSplit] = useState(50);
  const [glide, setGlide] = useState(false);
  const [entering, setEntering] = useState(() => !prefersReducedMotion());
  const describedBy = useId();

  useEffect(() => {
    if (!entering) return;
    const timer = window.setTimeout(() => setEntering(false), ENTRANCE_MS);
    return () => window.clearTimeout(timer);
  }, [entering]);

  const fromPointer = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return split;
    return clampSplit(((clientX - rect.left) / rect.width) * 100);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    // Keeps focus off the showcase region, whose arrow keys change page, and on the divider, whose arrow keys move it.
    event.preventDefault();
    gripRef.current?.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragging.current = true;
    setEntering(false);
    setGlide(true);
    setSplit(fromPointer(event.clientX));
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    setGlide(false);
    setSplit(fromPointer(event.clientX));
  };
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? PAGE_STEP : KEY_STEP;
    const next = {
      ArrowLeft: split - step, ArrowDown: split - step, ArrowRight: split + step, ArrowUp: split + step,
      PageDown: split - PAGE_STEP, PageUp: split + PAGE_STEP, Home: 0, End: 100,
    }[event.key];
    if (next === undefined) return;
    // The showcase listens for arrow keys to change page; the divider keeps its own.
    event.preventDefault();
    event.stopPropagation();
    setEntering(false);
    setGlide(true);
    setSplit(clampSplit(next));
  };

  const marked = scene.people.filter((person) => person.barrier);
  const named = (side: Side) => listOf(marked.filter((person) => sideOf(person.x, split) === side).map((person) => barriers[person.barrier!].role.toLowerCase()));
  const valueText = `Divider at ${Math.round(split)}%. After policy refinement: ${named('after') || 'no one marked'}. Before: ${named('before') || 'no one marked'}.`;

  return (
    <section
      aria-labelledby="showcase-chapter"
      data-entering={entering || undefined}
      className="ht flex min-w-0 flex-1 flex-col overflow-hidden rounded-panel border border-hairline bg-panel text-ink"
    >
      <header className="ht-head">
        <p className="ht-eyebrow">{eyebrow}</p>
        <h2 id="showcase-chapter" className="ht-title">
          {headline.lead} <span className="text-signboard">{headline.emphasis}</span>
        </h2>
        <p className="ht-subtitle">{subtitle}</p>
      </header>

      <div
        ref={stageRef}
        className="ht-stage"
        data-glide={glide || undefined}
        style={{ '--split': `${split}%`, '--split-n': split } as CSSProperties}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="ht-layer ht-layer-before" aria-hidden="true">
          <Landscape side="before" scene={scene} entering={entering} />
          <LayerWords side="before" scene={scene} split={split} />
        </div>
        <div className="ht-layer ht-layer-after" aria-hidden="true">
          <Landscape side="after" scene={scene} entering={entering} />
          <LayerWords side="after" scene={scene} split={split} />
        </div>

        <div className="ht-divider">
          <span className="ht-divider-line" />
          <div
            ref={gripRef}
            role="slider"
            tabIndex={0}
            aria-label="Compare after and before policy refinement"
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(split)}
            aria-valuetext={valueText}
            aria-describedby={describedBy}
            onKeyDown={onKeyDown}
            className="ht-grip"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5">
              <path d="M3.5 12h17M7.5 8l-4 4 4 4M16.5 8l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </div>

      <div id={describedBy} className="ht-changes">
        <p className="sr-only">
          An illustration of nine people in one community. Left of the divider, {sides.after.label.toLowerCase()}:{' '}
          {sides.after.statement} Right of it, {sides.before.label.toLowerCase()}: {sides.before.statement} Three of
          them meet a barrier. {honesty}
        </p>
        <ul>
          {marked.map((person) => {
            const barrier = barriers[person.barrier!];
            return (
              <li key={barrier.id}>
                <span className="font-semibold text-ink">{barrier.role}.</span>{' '}
                <span className="sr-only">Before: {barrier.before}. After: {barrier.after}. </span>
                <span>{barrier.detail}</span>
              </li>
            );
          })}
        </ul>
        <p className="ht-changes-note">{honesty}</p>
      </div>

      <div className="ht-equation">
        {equation.map((item, index) => (
          <div key={item.term} className="contents">
            {index > 0 && <Operator kind={index === 1 ? 'plus' : 'equals'} />}
            <p className="ht-term" style={{ '--d': `${2420 + index * 90}ms` } as CSSProperties}>
              <span className="ht-term-name"><TermMark index={index} />{item.term}</span>
              <span className="ht-term-line">{item.line}</span>
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
