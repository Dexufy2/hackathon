import type { ImpactDelta, PopulationImpact } from '@civic/core';
import { PopulationImpactCard } from '@components/PopulationImpactCard/PopulationImpactCard';
import { reportWords, shellWords, stepNames } from '@constants/copy';
import { formatWhen, type NumberedSection } from './reportFormat';
import { ReportSectionBlock } from './ReportSectionBlock';

// The report as one A4 sheet: 794 px wide (780 at 1280), white with a hairline, with 18 mm (68 px) of space inside, so a
// line on screen is as long as a printed one. print.css finds the sheet by data-report-sheet and prints only it.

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

/** Draws the sheet: the report's title, the version and when the summary was written, then every section in order. */
export function ReportSheet({ sections, projectName, versionNumber, writtenAt, stale, populationImpact, impactDelta }: ReportSheetProps) {
  const meta = metaLine(versionNumber, writtenAt);
  return (
    <article
      data-report-sheet=""
      className="mx-auto min-h-[1123px] w-[780px] border border-hairline bg-panel px-[68px] py-[68px] design:w-[794px]"
    >
      <h2 className="text-report text-ink">{projectName ? reportWords.sheetTitle(projectName) : stepNames.report}</h2>
      {meta && <p className="mt-2 text-meta text-ink-muted">{meta}</p>}
      {populationImpact && <PopulationImpactCard impact={populationImpact} delta={impactDelta} className="mt-6" />}
      <div className="mt-9">
        {sections.map(({ section, number, headingId }) => (
          <ReportSectionBlock key={headingId} section={section} number={number} headingId={headingId} stale={stale} />
        ))}
      </div>
    </article>
  );
}

/** Writes the line under the title, as in "Policy version 2 · Summary written 6 Dec 2026, 14:02"; empty with neither. */
function metaLine(versionNumber: number | undefined, writtenAt: string | undefined): string {
  const when = formatWhen(writtenAt);
  const parts = [
    versionNumber === undefined ? undefined : `${shellWords.policyVersion} ${versionNumber}`,
    when === undefined ? undefined : `${reportWords.summaryWritten} ${when}`,
  ];
  return parts.filter(Boolean).join(' · ');
}
