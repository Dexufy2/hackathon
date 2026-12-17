import type { ImpactDelta, PopulationImpact } from '@civic/core';
import { Info } from 'lucide-react';
import { PopulationImpactCard } from '@components/PopulationImpactCard/PopulationImpactCard';
import { reportWords, stepNames } from '@constants/copy';
import { reportUiWords } from './reportCopy';
import { formatWhen, type NumberedSection } from './reportFormat';
import { ReportSectionBlock } from './ReportSectionBlock';

// The report as one A4 sheet: fluid up to 794 px wide with 18 mm (68 px) desktop padding that adapts cleanly on
// narrower viewports without horizontal overflow. print.css targets data-report-sheet so only the sheet prints.

export interface ReportSheetProps {
  /** The sections in order, each with the heading id the contents jump to. */
  sections: NumberedSection[];
  projectName?: string;
  versionNumber?: number;
  writtenAt?: string;
  stale: boolean;
  populationImpact?: PopulationImpact;
  impactDelta?: ImpactDelta;
}

/** Draws the sheet: the report's title, the version and when the summary was written, the officer-review line, then
 * every section in order, closing with the review line again. */
export function ReportSheet({ sections, projectName, versionNumber, writtenAt, stale, populationImpact, impactDelta }: ReportSheetProps) {
  const meta = metaLine(versionNumber, writtenAt);
  return (
    <article
      data-report-sheet=""
      className="mx-auto min-h-[1123px] w-full min-w-0 max-w-[794px] rounded-panel border border-hairline bg-panel px-5 py-7 sm:px-8 sm:py-10 design:px-14 design:py-14"
    >
      <h2 className="text-report text-ink">{projectName ? reportWords.sheetTitle(projectName) : stepNames.report}</h2>
      {meta && <p className="mt-2 text-meta text-ink-muted">{meta}</p>}
      <ReviewLine className="mt-4" />
      {populationImpact && <PopulationImpactCard impact={populationImpact} delta={impactDelta} className="mt-6" />}
      <div className="mt-9">
        {sections.map(({ section, number, headingId }) => (
          <ReportSectionBlock key={headingId} section={section} number={number} headingId={headingId} stale={stale} />
        ))}
      </div>
      <ReviewLine className="mt-10 border-t border-hairline pt-4" />
    </article>
  );
}

/** Says on screen and on paper that the whole report is an AI-assisted draft an authorised officer must check and sign off. */
function ReviewLine({ className }: { className: string }) {
  return (
    <p className={`flex gap-2 text-meta text-ink-muted ${className}`}>
      <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" strokeWidth={2.25} />
      <span>
        <strong className="font-semibold text-ink">{reportWords.reviewLead}</strong> {reportWords.reviewNote}
      </span>
    </p>
  );
}

/** Writes the line under the title, as in "Covers policy version 2, the latest confirmed reading · Summary written 6 Dec
 * 2026, 14:02"; empty with neither. */
function metaLine(versionNumber: number | undefined, writtenAt: string | undefined): string {
  const when = formatWhen(writtenAt);
  const parts = [
    versionNumber === undefined ? undefined : reportUiWords.coversVersion(versionNumber),
    when === undefined ? undefined : `${reportWords.summaryWritten} ${when}`,
  ];
  return parts.filter(Boolean).join(' · ');
}
