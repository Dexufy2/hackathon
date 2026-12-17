import { useEffect, useRef } from 'react';
import { ChevronUp } from 'lucide-react';
import { cn } from '@utils/cn';
import type { WorldEngine } from '../engine';
import { DEFAULT_INSETS, placeCue } from './cuePlacement';

// A quiet compass chevron at the edge of the town that points to the next stop while that stop is out of view, so the
// officer never walks the wrong way after a card closes. It reads the engine's minimap snapshot (player, stops and the
// camera's facing) each frame and moves itself, with no React render per frame. Desktop only; hidden while a card,
// the pause menu or the ending is open, and once the stop is in view or close by.

interface NextStopCueProps {
  engine: WorldEngine | null;
  /** True while the officer is walking: no card, pause menu, ending or conversation open. */
  active: boolean;
  /** Extra room on the left, as when the policy panel floats over the town in full screen. */
  leftInset?: number;
  className?: string;
}

/** The compass chevron to the next stop, drawn over the town. */
export function NextStopCue({ engine, active, leftInset, className }: NextStopCueProps) {
  const frame = useRef<HTMLDivElement>(null);
  const cue = useRef<HTMLDivElement>(null);
  const arrow = useRef<SVGSVGElement>(null);
  const number = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const box = frame.current;
    const dot = cue.current;
    if (!box || !dot) return undefined;
    const hide = () => { dot.dataset.shown = 'false'; };
    if (!engine || !active) {
      hide();
      return undefined;
    }
    const insets = { ...DEFAULT_INSETS, ...(leftInset === undefined ? {} : { left: leftInset }) };
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const width = box.clientWidth;
      const place = width > 520 ? placeCue(engine.getMinimap(), width, box.clientHeight, insets) : null;
      if (!place) {
        hide();
        return;
      }
      dot.style.transform = `translate(${place.left.toFixed(1)}px, ${place.top.toFixed(1)}px) translate(-50%, -50%)`;
      if (arrow.current) arrow.current.style.transform = `rotate(${place.rotate.toFixed(1)}deg)`;
      if (number.current && number.current.textContent !== String(place.stop)) number.current.textContent = String(place.stop);
      dot.dataset.shown = 'true';
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      hide();
    };
  }, [engine, active, leftInset]);

  return (
    <div ref={frame} aria-hidden="true" className={cn('pointer-events-none absolute inset-0 z-20 overflow-hidden max-sm:hidden', className)}>
      <div
        ref={cue}
        data-testid="next-stop-cue"
        data-shown="false"
        className="absolute top-0 left-0 grid size-10 place-items-center rounded-full border border-white/20 bg-[rgb(21_32_46/0.84)] text-white shadow-overlay transition-opacity duration-200 data-[shown=false]:opacity-0"
      >
        <ChevronUp ref={arrow} strokeWidth={2.75} className="size-6" />
        <span
          ref={number}
          className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-[#FFD34D] font-num text-[11px] leading-none font-extrabold text-[#15202E] tabular-nums"
        />
      </div>
    </div>
  );
}
