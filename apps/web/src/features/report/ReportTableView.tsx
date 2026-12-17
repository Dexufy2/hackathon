import { OutcomeTag } from '@components/OutcomeTag/OutcomeTag';
import { outcomeIcons } from '@components/OutcomeTag/outcomeIcons';
import { outcomeTones, statusClassNames } from '@constants/theme';
import { cn } from '@utils/cn';
import { figureTextClass } from '@utils/figure';
import type { ReportTable } from '@domain/reports';
import { outcomeOfWord } from './reportFormat';
import { useReportLanguage } from './reportLanguage';

// One report table, drawn as the API gave it: its column names and rows of text. A cell or column name that is exactly
// an outcome word shows the app's word for it with that outcome's sign, so the status reads by shape as well as word,
// on screen and in print. A short cell, such as "CZ-002", "Clause 4" or "Critical", never breaks across lines; the
// longer text columns take the narrowing instead. A cell that is only figures, such as "11" or "9, 10", is set as
// figures are on every step, without the slashed zero. Words read in the report's language (reportLanguage.ts); a
// Bahasa Malaysia cell keeps every figure of the English one.

interface ReportTableViewProps {
  table: ReportTable;
  /** The id of the section heading that names the table. */
  labelledBy: string;
}

/** Draws a report table inside a horizontally safe wrapper on screen, expanding fully in print. */
export function ReportTableView({ table, labelledBy }: ReportTableViewProps) {
  return (
    <div className="report-table-wrap mt-3 overflow-x-auto">
      <table aria-labelledby={labelledBy} className="w-full border-collapse border border-hairline text-left text-table">
        <thead>
          <tr>
            {table.columns.map((column, index) => (
              <th key={index} scope="col" className="border-b border-hairline bg-subtle px-2.5 py-2 align-bottom font-semibold text-ink-muted">
                <ColumnName text={column} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b border-hairline last:border-b-0">
              {row.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className={cn('px-2.5 py-2 align-top text-ink', isShortCell(cell) && 'whitespace-nowrap', isFigureCell(cell) && figureTextClass)}
                >
                  <CellText text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Writes a column name, with the outcome's sign before it when it names an outcome, such as "Can claim". */
function ColumnName({ text }: { text: string }) {
  const { outcomes, title } = useReportLanguage();
  const outcome = outcomeOfWord(text);
  if (!outcome) return title(text);
  const Sign = outcomeIcons[outcome];
  return (
    <span className="inline-flex items-start gap-1.5">
      <Sign aria-hidden="true" className={['mt-0.5 size-4 shrink-0', statusClassNames[outcomeTones[outcome]].ink].join(' ')} />
      {outcomes[outcome]}
    </span>
  );
}

/** Writes a cell's text in the app's words, or its outcome tag (sign plus word) when the cell is exactly an outcome word. */
function CellText({ text }: { text: string }) {
  const { outcomes, cell } = useReportLanguage();
  const outcome = outcomeOfWord(text);
  return outcome ? <OutcomeTag outcome={outcome} label={outcomes[outcome]} /> : cell(text);
}

/** Says whether a cell is a short label that reads wrongly split, such as an ID, "Clause 4" or a count: two words or
 * fewer and at most 16 characters. */
function isShortCell(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length <= 16 && trimmed.split(/\s+/).length <= 2;
}

/** Says whether a cell holds only figures, such as "11", "15.4%" or "9, 10". */
function isFigureCell(text: string): boolean {
  return /^\d[\d.,%\s]*$/.test(text.trim());
}
