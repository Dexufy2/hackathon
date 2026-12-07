import { useId } from 'react';
import { Pencil } from 'lucide-react';
import { reportWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { jumpToSection, type NumberedSection } from './reportFormat';
import { useActiveSection } from './useActiveSection';

// Frameless editorial Contents outline: on wide viewports it sits quietly sticky beside the A4 sheet with a left rule
// and live active-section highlighting (no competing card chrome, no scrollbar clipping). On narrower viewports it
// reflows into a compact multi-column jump grid above the sheet so the report remains visible above the fold.

interface ReportContentsProps {
  sections: NumberedSection[];
}

/** Lists the report sections as quiet jump links with live active-section tracking. */
export function ReportContents({ sections }: ReportContentsProps) {
  const headingId = useId();
  const activeId = useActiveSection(sections.map((item) => item.headingId));

  return (
    <aside
      aria-labelledby={headingId}
      className="report-contents min-w-0 split:sticky split:top-[calc(var(--spacing-topbar)+1.5rem)] split:order-last split:border-l split:border-hairline split:pl-4"
    >
      <div className="flex items-baseline justify-between gap-2 pb-2.5">
        <h2 id={headingId} className="text-table font-semibold text-ink">
          {reportWords.contents}
        </h2>
        <p className="text-caption tabular-nums text-ink-muted">{reportWords.sectionCount(sections.length)}</p>
      </div>
      <nav aria-label={reportWords.contentsLabel}>
        <ol className="grid grid-cols-1 gap-x-3 gap-y-0.5 sm:grid-cols-2 md:grid-cols-3 split:grid-cols-1">
          {sections.map(({ section, number, headingId: id }) => {
            const isActive = id === activeId;
            return (
              <li key={id} className="min-w-0">
                <button
                  type="button"
                  aria-current={isActive ? 'location' : undefined}
                  onClick={() => jumpToSection(id)}
                  className={cn(
                    'flex w-full min-w-0 cursor-pointer items-start gap-2 rounded-control px-2 py-1.5 text-left text-meta leading-snug transition-colors',
                    isActive
                      ? 'bg-selected font-semibold text-signboard'
                      : 'text-ink-muted hover:bg-panel hover:text-ink',
                  )}
                >
                  {/* Spaces keep the spoken name "1 Summary Written by AI"; flex gap supplies visual spacing. */}
                  <span className={cn('w-4 flex-none font-num text-caption tabular-nums', isActive ? 'text-signboard' : 'text-ink-muted')}>
                    {number}
                  </span>{' '}
                  <span className="min-w-0 flex-1 truncate split:whitespace-normal">{section.title}</span>
                  {section.aiWritten && (
                    <>
                      {' '}
                      <Pencil aria-hidden="true" className="mt-0.5 size-3.5 flex-none text-draft-violet" />
                      <span className="sr-only">{reportWords.writtenByAi}</span>
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </aside>
  );
}
