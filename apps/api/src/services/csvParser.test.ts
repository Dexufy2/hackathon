import { describe, expect, it } from 'vitest';
import { parseCsv } from './csvParser.js';

/** Parses CSV text as an uploaded people.csv. */
function parseText(text: string) {
  return parseCsv({ name: 'people.csv', bytes: new TextEncoder().encode(text) });
}

/** The refusal for a quote mark that is not closed, on the line named. */
function brokenQuote(line: string) {
  return { ok: false, error: `${line} has a quote mark that is not closed. Fix it in your spreadsheet and upload again.`, kind: 'broken_quote' };
}

describe('parseCsv', () => {
  it('refuses a quoted cell with text after its closing quote, naming the data row', () => {
    expect(parseText('pendapatan,nama\n3000,"Mat" Ali\n4000,Siti\n5000,Abu\n')).toEqual(brokenQuote('Row 1'));
  });

  it('refuses a quote that never closes instead of merging the rows after it', () => {
    expect(parseText('pendapatan,umur\n3000,40\n"4000,50\n5000,60\n6000,70\n')).toEqual(brokenQuote('Row 2'));
  });

  it('counts the row from the header, past blank lines before and after it', () => {
    expect(parseText('\n\npendapatan,umur\n3000,40\n\n"4000,50\n5000,60\n')).toEqual(brokenQuote('Row 3'));
  });

  it('names the header row when the broken quote is in it', () => {
    expect(parseText('"pendapatan,umur\n3000,40\n')).toEqual(brokenQuote('The header row'));
  });

  it('reads every row of a file that mixes line endings', () => {
    const parsed = parseText('pendapatan,umur\r\n3000,40\n4000,50\n5000,60\r\n6000,70\r\n');
    expect(parsed).toEqual({ ok: true, data: { headers: ['pendapatan', 'umur'], rows: [['3000', '40'], ['4000', '50'], ['5000', '60'], ['6000', '70']] } });
    expect(parseText('income\r3000\r4000\r')).toEqual({ ok: true, data: { headers: ['income'], rows: [['3000'], ['4000']] } });
  });

  it('reads a one-column file, whose delimiter papaparse cannot detect', () => {
    expect(parseText('income\n3000\n4000\n')).toEqual({ ok: true, data: { headers: ['income'], rows: [['3000'], ['4000']] } });
  });
});
