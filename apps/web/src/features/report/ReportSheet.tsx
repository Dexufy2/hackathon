import type { ImpactDelta, PopulationImpact } from '@civic/core';
import { PopulationImpactCard } from '@components/PopulationImpactCard/PopulationImpactCard';
import type { NumberedSection } from './reportFormat';
import { useReportLanguage, type ReportLanguagePack } from './reportLanguage';
import { ReportSectionBlock } from './ReportSectionBlock';

// The report as one A4 sheet: fluid up to 794 px wide with 18 mm (68 px) desktop padding that adapts cleanly on
// narrower viewports without horizontal overflow. print.css targets data-report-sheet so only the sheet prints. The
// sheet carries the report's language as its lang, so print, hyphenation and screen readers follow it.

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
  const pack = useReportLanguage();
  const meta = metaLine(pack, versionNumber, writtenAt);
  return (
    <article
      data-report-sheet=""
      lang={pack.language}
      className="mx-auto min-h-[1123px] w-full min-w-0 max-w-[794px] rounded-panel border border-hairline bg-panel px-5 py-7 sm:px-8 sm:py-10 design:px-14 design:py-14"
    >
      <h2 className="text-report text-ink">{projectName ? pack.words.sheetTitle(projectName) : pack.words.untitledSheet}</h2>
      {meta && <p className="mt-2 text-meta text-ink-muted">{meta}</p>}
      {populationImpact && (
        <PopulationImpactCard impact={populationImpact} delta={impactDelta} words={pack.population} assumedWords={pack.assumed} className="mt-6" />
      )}
      <div className="mt-9">
        {sections.map(({ section, number, headingId }) => (
          <ReportSectionBlock key={headingId} section={section} number={number} headingId={headingId} stale={stale} />
        ))}
      </div>
    </article>
  );
}

/** Writes the line under the title, as in "Covers policy version 2, the latest confirmed reading · Summary written 6 Dec
 * 2026, 14:02"; empty with neither. */
function metaLine({ ui, words, when: formatWhen }: ReportLanguagePack, versionNumber: number | undefined, writtenAt: string | undefined): string {
  const when = formatWhen(writtenAt);
  const parts = [
    versionNumber === undefined ? undefined : ui.coversVersion(versionNumber),
    when === undefined ? undefined : `${words.summaryWritten} ${when}`,
  ];
  return parts.filter(Boolean).join(' · ');
}
