import type { FeedLine } from './feedSentences';

// The activity feed: what happened to each tested citizen, newest at the top, in quiet muted lines. It changes without
// motion, so the Situation Map stays the one thing on the screen that moves.

interface ActivityFeedProps {
  lines: FeedLine[];
  /** What to say before anyone is tested. */
  emptyText: string;
}

/** Lists the feed's sentences, or says that nothing is tested yet. */
export function ActivityFeed({ lines, emptyText }: ActivityFeedProps) {
  if (lines.length === 0) return <p className="text-table text-ink-muted">{emptyText}</p>;
  return (
    <ol className="grid gap-1.5 text-table text-ink-muted">
      {lines.map((line) => (
        <li key={line.id}>{line.text}</li>
      ))}
    </ol>
  );
}
