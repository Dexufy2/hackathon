import type { ReactNode } from 'react';
import { Pencil } from 'lucide-react';
import { Pane } from '@components/Pane/Pane';
import { reportWords } from '@constants/copy';
import type { NumberedSection } from './reportFormat';

// The Contents panel: the report's sections in order, each a button that jumps to its heading on the sheet. An
// AI-written section shows a pencil, with "Written by AI" for screen readers, so "Suggested by AI" appears only once
// per section, on the sheet. The pinned action bar holds Write the summary and Save as PDF.

interface ReportContentsProps {
  sections: NumberedSection[];
  /** The action bar: Write the summary, its confirmation, and Save as PDF. */
  actions: ReactNode;
}

/** Lists the sections as jump buttons above the report's actions. */
export function ReportContents({ sections, actions }: ReportContentsProps) {
  return (
    <Pane
      className="report-contents"
      header={
        <>
          <h2 className="text-title text-ink">{reportWords.contents}</h2>
          <p className="text-meta text-ink-muted">{reportWords.sectionCount(sections.length)}</p>
        </>
      }
      bodyClassName="px-2 py-2"
      actions={actions}
    >
      <nav aria-label={reportWords.contentsLabel}>
        <ol className="grid gap-0.5">
          {sections.map(({ section, number, headingId }) => (
            <li key={headingId}>
              <button
                type="button"
                onClick={() => jumpTo(headingId)}
                className="flex w-full items-start gap-2 rounded-control px-2 py-1.5 text-left text-table text-ink hover:bg-panel-hover"
              >
                {/* The spaces keep the spoken name "1 Summary Written by AI"; the flex gap does the visible spacing. */}
                <span className="w-5 flex-none tabular-nums text-ink-muted">{number}</span>{' '}
                <span className="min-w-0 flex-1">{section.title}</span>
                {section.aiWritten && (
                  <>
                    {' '}
                    <Pencil aria-hidden="true" className="mt-0.5 size-4 flex-none text-draft-violet" />
                    <span className="sr-only">{reportWords.writtenByAi}</span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </Pane>
  );
}

/** Scrolls the sheet to a section's heading and moves focus there, so the keyboard carries on reading from it. */
function jumpTo(headingId: string) {
  const heading = document.getElementById(headingId);
  if (!heading) return;
  heading.scrollIntoView?.({ block: 'start' });
  heading.focus({ preventScroll: true });
}
