import { useCallback, useEffect, useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { motion } from '@constants/theme';
import type { FlowDot } from './outcomeFlowDots';

gsap.registerPlugin(useGSAP);

// GSAP motion for the "who moved" flow chart: one paused timeline animating only transforms (x, y) and opacity along
// precomputed band paths, total duration under 2.5 s. Runs in full motion unconditionally (matching Civic Zero's
// full-motion convention): plays once when the chart first enters the viewport and can be replayed on demand without
// React state updates per frame. Leaves dots in their settled static state until played.

const MAX_STAGGER_SPAN = 0.96;
const DOT_TRAVEL_DURATION = motion.routeReopen.lineDuration * 3; // 1.08 s; 0.96 + 1.08 = 2.04 s (< 2.5 s)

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

/**
 * Drives the flow chart's moving dots with one scoped GSAP timeline and returns a Replay callback. The timeline is
 * rebuilt whenever the dots move (a new retest or a wider chart); it plays by itself again only when the signature,
 * the retest's own identity, changes, so resizing the window never replays it.
 */
export function useOutcomeFlowMotion(
  scope: RefObject<HTMLElement | null>,
  dots: readonly FlowDot[],
  signature: string,
): () => void {
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const replayFnRef = useRef<(() => void) | null>(null);
  const playedRef = useRef(false);
  const playedSignatureRef = useRef(signature);

  useGSAP(
    (_context, contextSafe) => {
      timelineRef.current = null;
      replayFnRef.current = null;
      if (playedSignatureRef.current !== signature) {
        playedSignatureRef.current = signature;
        playedRef.current = false;
      }
      const root = scope.current;
      if (!root || dots.length === 0) return;
      timelineRef.current = buildDotTimeline(root, dots);
      replayFnRef.current = contextSafe ? contextSafe(() => timelineRef.current?.restart()) : () => timelineRef.current?.restart();
    },
    { scope, dependencies: [signature, dots], revertOnUpdate: true },
  );

  const replay = useCallback(() => {
    replayFnRef.current?.();
  }, []);

  useEffect(() => {
    const root = scope.current;
    if (!root || dots.length === 0 || typeof IntersectionObserver === 'undefined') return;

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
