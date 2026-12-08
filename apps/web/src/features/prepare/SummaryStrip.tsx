import { prepareWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { figureClass } from '@utils/figure';
import { prepareLocalWords } from './prepareCopy';
import type { ReviewCounts } from './reviewFacts';

// The three facts at the top of the review as three tiles, each a label over one large count: clauses, rules, and the
// questions that still need the officer. A tile says more only when it helps: clauses that couldn't be read, or answers
// of Not sure, which need nothing more and show as Unclear in the test. Counts are set as figures, never in the mono.

/** Shows Clauses, Rules and Needs attention as one calm strip. */
export function SummaryStrip({ counts, confirmed }: { counts: ReviewCounts; confirmed: boolean }) {
  const open = confirmed ? 0 : counts.open;
  const attentionNote = (() => {
    if (counts.questions === 0) return undefined;
    if (open === 0 && counts.uncertain > 0) return prepareLocalWords.notSureNote(counts.uncertain);
    return undefined;
  })();
  return (
    <section aria-label={prepareWords.summaryLabel}>
      <dl className="grid grid-cols-3 gap-3 design:gap-4">
        <Metric
          label={prepareWords.metricClauses}
          value={counts.clauses}
          words={prepareWords.clausesIdentified(counts.clauses)}
          note={counts.unread > 0 ? prepareWords.unreadNote(counts.unread) : undefined}
        />
        <Metric label={prepareWords.metricRules} value={counts.rules} words={prepareWords.rulesExtracted(counts.rules)} />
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

/** Draws one metric tile: its label, then the count large, with its word for screen readers, then a note when there is one. */
function Metric({ label, value, words, note, tone }: MetricProps) {
  const rest = words.slice(String(value).length).trim();
  return (
    <div className="grid min-w-0 content-start gap-1.5 rounded-panel border border-hairline bg-panel px-4 py-3.5 shadow-panel sm:px-5 sm:py-4">
      <dt className="text-meta font-semibold text-ink-muted">{label}</dt>
      <dd className={cn(figureClass, 'text-screen leading-none text-ink', tone === 'attention' && 'text-side-effect')}>
        {value}
        <span className="sr-only">{` ${rest}`}</span>
      </dd>
      {note && <dd className="text-meta text-ink-muted">{note}</dd>}
    </div>
  );
}
