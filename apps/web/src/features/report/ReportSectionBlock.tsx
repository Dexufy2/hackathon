import { AiSuggestion } from '@components/AiSuggestion/AiSuggestion';
import type { ReportSection } from '@domain/reports';
import { hasContent, paragraphsOf } from './reportFormat';
import { useReportLanguage } from './reportLanguage';
import { ReportTableView } from './ReportTableView';

// One numbered section of the A4 sheet. A section the API marks aiWritten sits inside the "Suggested by AI" frame on
// screen and prints "Written by AI from the verified results in this report" under it. The mark follows the flag only,
// never the section's name. An AI-written section with nothing in it yet shows the empty line instead of the frame,
// because there is no AI text to mark. Headings and the API's text read in the report's language (reportLanguage.ts).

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
  const { title } = useReportLanguage();
  return (
    <section aria-labelledby={headingId} className="mt-9 first:mt-0">
      <h3 id={headingId} tabIndex={-1} className="scroll-mt-[calc(var(--spacing-topbar)+1.5rem)] text-section text-ink">
        <span className="tabular-nums text-ink-muted">{number}</span> {title(section.title)}
      </h3>
      <SectionBody section={section} headingId={headingId} stale={stale} />
    </section>
  );
}

/** Puts the section's content in the AI frame when the AI wrote it, or shows the empty line when there is none yet. */
function SectionBody({ section, headingId, stale }: Omit<ReportSectionBlockProps, 'number'>) {
  const { words } = useReportLanguage();
  if (section.aiWritten && !hasContent(section)) return <NotWrittenYet />;
  if (!section.aiWritten) return <SectionContent section={section} headingId={headingId} />;
  return (
    <AiSuggestion className="mt-3" label={words.aiLabel}>
      <SectionContent section={section} headingId={headingId} />
      {stale && <p className="mt-3 text-meta font-semibold text-ink">{words.staleOnPaper}</p>}
      <p className="report-print-only mt-3 hidden text-caption text-ink-muted">{words.aiPrintLine}</p>
    </AiSuggestion>
  );
}

/** Writes the section's paragraphs, list and table as the API gave them, in the app's words in the report's language.
 * A Bahasa Malaysia AI summary is already in Bahasa Malaysia, so it is never put through the fixed-word tables. */
function SectionContent({ section, headingId }: { section: ReportSection; headingId: string }) {
  const { language, text, list } = useReportLanguage();
  const asWritten = section.aiWritten && language === 'ms';
  const read = asWritten ? (line: string) => line : text;
  const lines = section.list && (asWritten ? section.list : list(section.list));
  return (
    <div className="mt-2 text-body text-ink">
      {paragraphsOf(section.body).map((paragraph, index) => (
        <p key={index} className="mt-2 whitespace-pre-line first:mt-0">
          {read(paragraph)}
        </p>
      ))}
      {lines && (
        <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-ink-muted">
          {lines.map((line, index) => (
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
  const { words } = useReportLanguage();
  return (
    <>
      <p className="report-screen-only mt-2 text-body text-ink-muted">{words.notWritten}</p>
      <p className="report-print-only mt-2 hidden text-body text-ink-muted">{words.notWrittenOnPaper}</p>
    </>
  );
}
