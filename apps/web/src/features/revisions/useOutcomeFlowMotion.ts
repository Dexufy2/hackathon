import { useCallback, useEffect, useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { motion } from '@constants/theme';
import type { FlowDot } from './outcomeFlow';

gsap.registerPlugin(useGSAP);

// GSAP motion for the "who moved" flow chart: one paused timeline animating only transforms (x, y) and opacity along
// precomputed band paths, total duration under 2.5 s. Plays once when the chart first enters the viewport and can be
// replayed on demand without React state updates per frame. Leaves dots in their settled static state until played.

const MAX_STAGGER_SPAN = 0.96;
const DOT_TRAVEL_DURATION = motion.routeReopen.lineDuration * 3; // 1.08 s; 0.96 + 1.08 = 2.04 s (< 2.5 s)

/** Checks whether the user prefers reduced motion in the current browser environment. */
function isReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Builds a single paused GSAP timeline that moves every dot from its before box along its band to (0, 0). */
function buildDotTimeline(root: HTMLElement, dots: readonly FlowDot[]): gsap.core.Timeline | null {
  const nodes = new Map<string, Element>();
  for (const el of root.querySelectorAll('[data-dot-id]')) {
    const id = el.getAttribute('data-dot-id');
    if (id) nodes.set(id, el);
  }
  if (nodes.size === 0) return null;

  const tl = gsap.timeline({ paused: true });
  const segment = DOT_TRAVEL_DURATION / 4;

  for (const dot of dots) {
    const el = nodes.get(dot.id);
    if (!el || dot.deltas.length < 5) continue;
    const [d0, d1, d2, d3] = dot.deltas;
    if (!d0 || !d1 || !d2 || !d3) continue;
    const delay = dot.stagger * MAX_STAGGER_SPAN;

    tl.fromTo(
      el,
      { x: d0.x, y: d0.y, opacity: 0.15 },
      {
        keyframes: [
          { x: d1.x, y: d1.y, opacity: 0.95, duration: segment, ease: 'none' },
          { x: d2.x, y: d2.y, opacity: 0.95, duration: segment, ease: 'none' },
          { x: d3.x, y: d3.y, opacity: 0.95, duration: segment, ease: 'none' },
          { x: 0, y: 0, opacity: 0.88, duration: segment, ease: motion.routeReopen.lineEase },
        ],
        immediateRender: false,
      },
      delay,
    );
  }
  return tl;
}

/** Drives the flow chart's moving dots with one scoped GSAP timeline and returns a Replay callback. */
export function useOutcomeFlowMotion(
  scope: RefObject<HTMLElement | null>,
  dots: readonly FlowDot[],
  signature: string,
): () => void {
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const replayFnRef = useRef<(() => void) | null>(null);
  const playedRef = useRef(false);

  useGSAP(
    (_context, contextSafe) => {
      timelineRef.current = null;
      replayFnRef.current = null;
      playedRef.current = false;
      const root = scope.current;
      if (!root || dots.length === 0 || isReducedMotion()) return;
      timelineRef.current = buildDotTimeline(root, dots);
      replayFnRef.current = contextSafe ? contextSafe(() => timelineRef.current?.restart()) : () => timelineRef.current?.restart();
    },
    { scope, dependencies: [signature], revertOnUpdate: true },
  );

  const replay = useCallback(() => {
    if (isReducedMotion()) return;
    replayFnRef.current?.();
  }, []);

  useEffect(() => {
    const root = scope.current;
    if (!root || dots.length === 0 || isReducedMotion() || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (playedRef.current) return;
        if (!entries.some((entry) => entry.isIntersecting)) return;
        playedRef.current = true;
        observer.disconnect();
        replay();
      },
      { threshold: 0.25 },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [scope, dots.length, signature, replay]);

  return replay;
}
