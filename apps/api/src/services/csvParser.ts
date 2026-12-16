import Papa, { type ParseResult } from 'papaparse';
import { fail, isBlankRow, ok, type Result } from '@civic/core';
import { failFromError } from '../utils/errorParser.js';

// Reads an uploaded CSV into a header row and data rows with papaparse. Every cell stays text; the
// officer's mapping and @civic/core decide what each cell means. Blank lines between rows are kept, so data
// row N is always the Nth row after the header; @civic/core skips them. Blank lines at the end are dropped.
// A broken quote refuses the whole file, since papaparse would otherwise merge or drop the rows after it.
// A cell a spreadsheet would run as a formula, such as "=HYPERLINK(...)", is stored with a ' in front, so the rows stay
// inert if they are ever opened in a spreadsheet. The quote never changes how @civic/core reads a cell: it reads no
// sign before a number, so such a cell was never a number, and it drops punctuation from words, so "+ya" is still yes.

export interface CsvFile { name: string; bytes: Uint8Array }
export interface CsvTable { headers: string[]; rows: string[][] }

// 4 MB like every other upload: the deployed Lambda takes a 6 MB request, and the upload arrives base64-encoded.
const MAX_CSV_BYTES = 4 * 1024 * 1024;
const MAX_DATA_ROWS = 20_000;
const FORMULA_START = /^[=+\-@]/;
const NOT_CSV = 'Please upload a CSV file.';
const TOO_LARGE = 'This file is too large. The limit is 4 MB.';
const TOO_MANY_ROWS = 'This file has more than 20,000 rows. Please split it.';
const NO_ROWS = 'This file has no rows to test.';
const BROKEN_QUOTE = 'has a quote mark that is not closed. Fix it in your spreadsheet and upload again.';

/** Splits CSV text into rows of cells, keeping blank lines so every row keeps its line number. */
function parseLines(text: string): ParseResult<string[]> {
  // papaparse picks one line ending per file, so a file mixing CRLF, CR and LF would merge rows: make them all LF.
  return Papa.parse<string[]>(text.replace(/\r\n?/g, '\n'), { header: false, skipEmptyLines: false, newline: '\n' });
}

/** Names a line by its index in the parsed lines: a data row counted from 1 after the header, or the header row. */
function nameLine(index: number | undefined, headerAt: number): string {
  if (index === undefined) return 'A row';
  return index <= headerAt ? 'The header row' : `Row ${index - headerAt}`;
}

/** Drops the blank lines at the end of a file, such as the [''] papaparse reads after the last line break. */
function dropTrailingBlanks(lines: string[][]): string[][] {
  let end = lines.length;
  while (end > 0 && isBlankRow(lines[end - 1] ?? [])) end -= 1;
  return lines.slice(0, end);
}

/** Splits parsed lines into trimmed headers, from the first non-blank line, and the data rows after it; only non-blank rows count. */
function toTable(parsed: ParseResult<string[]>): Result<CsvTable> {
  const kept = dropTrailingBlanks(parsed.data);
  const headerAt = kept.findIndex((line) => !isBlankRow(line));
  // Only quote errors matter: a one-column file always reports an undetectable delimiter, and that is fine.
  const quote = parsed.errors.find((error) => error.type === 'Quotes');
  if (quote) return fail(`${nameLine(quote.row, headerAt)} ${BROKEN_QUOTE}`, 'broken_quote');
  const headerRow = kept[headerAt];
  const rows = kept.slice(headerAt + 1);
  const filled = rows.filter((row) => !isBlankRow(row)).length;
  if (!headerRow || filled === 0) return fail(NO_ROWS, 'no_rows');
  if (filled > MAX_DATA_ROWS) return fail(TOO_MANY_ROWS, 'too_many_rows');
  return ok({ headers: headerRow.map((cell) => neutraliseFormula(cell.trim())), rows: rows.map((row) => row.map(neutraliseFormula)) });
}

/** Puts a ' before a cell a spreadsheet would run as a formula, such as "=SUM(A1)"; a lone "-", a blank cell and
 * numbers such as "-50", "+12.5" or "-2,500" stay as they are. The check skips leading spaces and tabs. */
function neutraliseFormula(cell: string): string {
  const text = cell.trim();
  if (text.length < 2 || !FORMULA_START.test(text)) return cell;
  return Number.isFinite(Number(text.replace(/,/g, ''))) ? cell : `'${cell}`;
}

/** Reads an uploaded CSV; refuses other file names, files over 4 MB, broken quotes, empty files and over 20,000 rows. Never throws. */
export function parseCsv(file: CsvFile): Result<CsvTable> {
  if (!file.name.toLowerCase().endsWith('.csv')) return fail(NOT_CSV, 'not_csv');
  if (file.bytes.byteLength > MAX_CSV_BYTES) return fail(TOO_LARGE, 'too_large');
  try {
    // TextDecoder drops a leading byte-order mark, which Excel adds to CSV exports.
    return toTable(parseLines(new TextDecoder().decode(file.bytes)));
  } catch (cause) {
    return failFromError(cause);
  }
}
