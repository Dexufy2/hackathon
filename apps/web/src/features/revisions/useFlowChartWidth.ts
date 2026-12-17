import { useLayoutEffect, useState, type RefObject } from 'react';
import { FLOW_CHART_WIDTH } from './outcomeFlow';

// The "who moved" chart fills its panel by widening its coordinate space, not by scaling up: one SVG unit always
// draws at FLOW_CHART_SCALE pixels (the size it was designed at, where a 13-unit box label reads at about 15 px), so
// text, dots and height stay the same while the bands lengthen. Below 760 px it keeps 640 units and scales down.

/** Pixels per SVG unit when the chart is wide enough: 760 px for the 640-unit design width. */
export const FLOW_CHART_SCALE = 760 / FLOW_CHART_WIDTH;

/** Measures the element the chart sits in and returns the chart's width in SVG units, never below FLOW_CHART_WIDTH. */
export function useFlowChartWidth(container: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(FLOW_CHART_WIDTH);

  useLayoutEffect(() => {
    const element = container.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const fit = (pixels: number) => {
      // A hidden chart (the phone layout shows a list) measures 0 and keeps its last width.
      if (pixels > 0) setWidth(Math.max(FLOW_CHART_WIDTH, Math.round(pixels / FLOW_CHART_SCALE)));
    };
    fit(element.clientWidth);
    const observer = new ResizeObserver((entries) => fit(entries[0]?.contentRect.width ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, [container]);

  return width;
}
