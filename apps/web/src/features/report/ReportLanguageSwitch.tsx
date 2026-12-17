import { useId } from 'react';
import { REPORT_LANGUAGES, type ReportLanguage } from '@civic/core';
import { reportLanguageNames } from '@constants/copy';
import { useReportLanguage } from './reportLanguage';

// The report's language switch: English or Bahasa Malaysia, as two radio buttons drawn as one segmented control. It sits
// in the strip above the A4 sheet, which never prints, so the printed report carries only the language it is in. Each
// language is named in its own language and marked with its lang, so a screen reader says it right.

interface ReportLanguageSwitchProps {
  language: ReportLanguage;
  onChange: (language: ReportLanguage) => void;
}

const SEGMENT =
  'inline-flex min-h-9 cursor-pointer items-center px-3 text-meta font-semibold text-ink-muted transition-colors hover:bg-panel-hover hover:text-ink has-checked:bg-selected has-checked:text-signboard has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-signboard';

/** Shows the two languages, the one on screen checked; picking the other calls onChange. */
export function ReportLanguageSwitch({ language, onChange }: ReportLanguageSwitchProps) {
  const { words } = useReportLanguage();
  const labelId = useId();
  const name = useId();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span id={labelId} className="text-meta text-ink-muted">
        {words.languageLabel}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="inline-flex overflow-hidden rounded-control border border-hairline bg-panel divide-x divide-hairline"
      >
        {REPORT_LANGUAGES.map((option) => (
          <label key={option} lang={option} className={SEGMENT}>
            <input
              type="radio"
              name={name}
              value={option}
              checked={language === option}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {reportLanguageNames[option]}
          </label>
        ))}
      </div>
    </div>
  );
}
