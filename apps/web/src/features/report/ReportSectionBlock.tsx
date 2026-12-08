import { AiSuggestion } from '@components/AiSuggestion/AiSuggestion';
import { reportWords } from '@constants/copy';
import type { ReportSection } from '@domain/reports';
import { hasContent, paragraphsOf, readableListLines, readableReportText } from './reportFormat';
import { ReportTableView } from './ReportTableView';

// One numbered section of the A4 sheet. A section the API marks aiWritten sits inside the "Suggested by AI" frame on
// screen and prints "Written by AI from the verified results in this report" under it. The mark follows the flag only,
// never the section's name. An AI-written section with nothing in it yet shows the empty line instead of the frame,
// because there is no AI text to mark.

interface ReportSectionBlockProps {
  section: ReportSection;
  number: number;
  /** The id of the section's heading; the contents jump to it. */
  headingId: string;
  /** The summary's results changed after the AI wrote it. */
  stale: boolean;
}

/** Draws one section: its numbered heading, then its text, list and table, framed when the AI wrote them. */
export function ReportSectionBlock({ section, number, headingId, stale }: ReportSectionBlockProps) {
  return (
    <section aria-labelledby={headingId} className="mt-9 first:mt-0">
      <h3 id={headingId} tabIndex={-1} className="scroll-mt-[calc(var(--spacing-topbar)+1.5rem)] text-section text-ink">
        <span className="tabular-nums text-ink-muted">{number}</span> {section.title}
      </h3>
      <SectionBody section={section} headingId={headingId} stale={stale} />
    </section>
  );
}

/** Puts the section's content in the AI frame when the AI wrote it, or shows the empty line when there is none yet. */
function SectionBody({ section, headingId, stale }: Omit<ReportSectionBlockProps, 'number'>) {
  if (section.aiWritten && !hasContent(section)) return <NotWrittenYet />;
  if (!section.aiWritten) return <SectionContent section={section} headingId={headingId} />;
  return (
    <AiSuggestion className="mt-3">
      <SectionContent section={section} headingId={headingId} />
      {stale && <p className="mt-3 text-meta font-semibold text-ink">{reportWords.staleOnPaper}</p>}
      <p className="report-print-only mt-3 hidden text-caption text-ink-muted">{reportWords.aiPrintLine}</p>
    </AiSuggestion>
  );
}

/** Writes the section's paragraphs, list and table as the API gave them, in the app's words (readableReportText). */
function SectionContent({ section, headingId }: { section: ReportSection; headingId: string }) {
  return (
    <div className="mt-2 text-body text-ink">
      {paragraphsOf(section.body).map((paragraph, index) => (
        <p key={index} className="mt-2 whitespace-pre-line first:mt-0">
          {readableReportText(paragraph)}
        </p>
      ))}
      {section.list && (
        <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-ink-muted">
          {readableListLines(section.list).map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      )}
      {section.table && <ReportTableView table={section.table} labelledBy={headingId} />}
    </div>
  );
}

/** The summary before it is written: the layout's line on screen, and a line with nothing to press on paper. */
function NotWrittenYet() {
  return (
    <>
      <p className="report-screen-only mt-2 text-body text-ink-muted">{reportWords.notWritten}</p>
      <p className="report-print-only mt-2 hidden text-body text-ink-muted">{reportWords.notWrittenOnPaper}</p>
    </>
  );
}
