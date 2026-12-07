import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import type { Outcome } from '@civic/core';
import { cn } from '@utils/cn';
import type { FeedLine } from './feedSentences';

gsap.registerPlugin(useGSAP);

// The activity feed: what happened to each tested citizen, newest at the top, in scannable timeline lines with subtle
// semantic outcome indicators. During live runs, highlights and gently animates each newly arrived top entry.

const DOT_CLASS: Record<Outcome, string> = {
  route_open: 'bg-can',
  blocked: 'bg-blocked',
  excluded: 'bg-not-covered',
  unknown: 'bg-unknown',
};

interface ActivityFeedProps {
  lines: FeedLine[];
  /** What to say before anyone is tested. */
  emptyText: string;
  /** Visually emphasizes and smoothly reveals the newest entry while a live run streams updates. */
  highlightLatest?: boolean;
}

/** Lists the feed's sentences newest-first with subtle outcome cues, or explains that nothing is tested yet. */
export function ActivityFeed({ lines, emptyText, highlightLatest = false }: ActivityFeedProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const newestId = lines[0]?.id ?? '';
  const prevNewestId = useRef(newestId);

  useGSAP(
    () => {
      if (!highlightLatest || !newestId || prevNewestId.current === newestId) {
        prevNewestId.current = newestId;
        return;
      }
      prevNewestId.current = newestId;
      const firstItem = listRef.current?.firstElementChild;
      if (!firstItem) return;

      gsap.fromTo(
        firstItem,
        { opacity: 0, y: -6 },
        { opacity: 1, y: 0, duration: 0.24, ease: 'power2.out', clearProps: 'transform,opacity' },
      );
    },
    { scope: listRef, dependencies: [newestId, highlightLatest] },
  );

  if (lines.length === 0) return <p className="text-table text-ink-muted">{emptyText}</p>;
  return (
    <ol ref={listRef} className="divide-y divide-hairline/70 text-table text-ink">
      {lines.map((line, index) => {
        const isLatest = highlightLatest && index === 0;
        const dotClass = line.outcome ? DOT_CLASS[line.outcome] : 'bg-control';
        return (
          <li
            key={line.id}
            className={cn(
              'flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0',
              isLatest && 'rounded-control bg-selected-soft px-2.5 py-2 font-semibold text-ink',
            )}
          >
            <span aria-hidden="true" className={cn('mt-2 size-2 shrink-0 rounded-full', dotClass)} />
            <span className="min-w-0 leading-snug text-ink-muted">{line.text}</span>
          </li>
        );
      })}
    </ol>
  );
}
