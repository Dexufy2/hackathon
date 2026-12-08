import { prepareWords } from '@constants/copy';
import { cn } from '@utils/cn';
import type { ReviewCounts } from './reviewFacts';

// The three facts at the top of the review, each counted straight off the reading: clauses identified, rules
// extracted, and the questions that still need the officer. Needs attention counts only open questions, so it never
// competes with the clause count; answers marked Not sure are noted under it as uncertainty that stays on record.

/** Shows Clauses, Rules and Needs attention as one calm strip. */
export function SummaryStrip({ counts, confirmed }: { counts: ReviewCounts; confirmed: boolean }) {
  const open = confirmed ? 0 : counts.open;
  const attentionNote = (() => {
    if (counts.questions === 0) return undefined;
    if (open === 0 && counts.uncertain > 0) return prepareWords.uncertainNote(counts.uncertain);
    return open === 0 ? prepareWords.allResolved : undefined;
  })();
  return (
    <section aria-label={prepareWords.summaryLabel} className="rounded-panel border border-hairline bg-panel">
      <dl className="grid grid-cols-3 divide-x divide-hairline">
        <Metric
          label={prepareWords.metricClauses}
          value={counts.clauses}
          words={prepareWords.clausesIdentified(counts.clauses)}
          note={counts.unread > 0 ? prepareWords.unreadNote(counts.unread) : undefined}
        />
        <Metric label={prepareWords.metricRules} value={counts.rules} words={prepareWords.rulesExtracted(counts.rules)} note={prepareWords.rulesNote} />
        <Metric
          label={prepareWords.metricAttention}
          value={open}
          words={prepareWords.questionsCount(open)}
          note={attentionNote}
          tone={open > 0 ? 'attention' : undefined}
        />
      </dl>
    </section>
  );
}

interface MetricProps {
  label: string;
  value: number;
  /** The whole value in words, as in "13 identified"; the number leads it in tabular figures. */
  words: string;
  note?: string;
  tone?: 'attention';
}

/** Draws one metric: its label, then the count and its word, then a short note when there is one. */
function Metric({ label, value, words, note, tone }: MetricProps) {
  const rest = words.slice(String(value).length);
  return (
    <div className="grid min-w-0 content-start gap-1 px-3 py-3 sm:px-5 sm:py-4 design:px-6">
      <dt className="text-meta font-semibold text-ink-muted">{label}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-1.5 max-sm:flex-col max-sm:items-start">
        <span className={cn('font-num text-section font-semibold tabular-nums text-ink', tone === 'attention' && 'text-side-effect')}>{value}</span>{' '}
        <span className="text-table text-ink sm:text-body">{rest.trim()}</span>
      </dd>
      {note && <dd className="text-meta text-ink-muted">{note}</dd>}
    </div>
  );
}
