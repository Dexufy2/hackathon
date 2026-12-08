import { OutcomeTag } from '@components/OutcomeTag/OutcomeTag';
import { outcomeIcons } from '@components/OutcomeTag/outcomeIcons';
import { outcomeWords } from '@constants/copy';
import { outcomeTones, statusClassNames } from '@constants/theme';
import type { ReportTable } from '@domain/reports';
import { outcomeOfWord } from './reportFormat';

// One report table, drawn as the API gave it: its column names and rows of text. A cell or column name that is exactly
// an outcome word also gets that outcome's sign, so the status reads by shape as well as word, on screen and in print.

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
                <td key={cellIndex} className="px-2.5 py-2 align-top text-ink">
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
  const outcome = outcomeOfWord(text);
  if (!outcome) return text;
  const Sign = outcomeIcons[outcome];
  return (
    <span className="inline-flex items-start gap-1.5">
      <Sign aria-hidden="true" className={['mt-0.5 size-4 shrink-0', statusClassNames[outcomeTones[outcome]].ink].join(' ')} />
      {outcomeWords[outcome]}
    </span>
  );
}

/** Writes a cell's text, or its outcome tag (sign plus word) when the cell is exactly an outcome word. */
function CellText({ text }: { text: string }) {
  const outcome = outcomeOfWord(text);
  return outcome ? <OutcomeTag outcome={outcome} /> : text;
}
