import { FactKeySchema, normaliseValue } from '@civic/core';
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

  it('refuses a file over 4 MB', () => {
    const bytes = new Uint8Array(4 * 1024 * 1024 + 1).fill(49);
    expect(parseCsv({ name: 'people.csv', bytes })).toEqual({ ok: false, error: 'This file is too large. The limit is 4 MB.', kind: 'too_large' });
  });

  it('puts a quote before every header or cell a spreadsheet would run as a formula', () => {
    const csv = '=SUM(A1:A2),pendapatan\n+cmd|\' /C calc\'!A0,3000\n@SUM(1+1),4000\n"-HYPERLINK(""http://x"")",5000\n" =1+1",6000\n"\t=1+1",7000\n';
    expect(parseText(csv)).toEqual({ ok: true, data: {
      headers: ["'=SUM(A1:A2)", 'pendapatan'],
      rows: [["'+cmd|' /C calc'!A0", '3000'], ["'@SUM(1+1)", '4000'], ["'-HYPERLINK(\"http://x\")", '5000'], ["' =1+1", '6000'], ["'\t=1+1", '7000']],
    } });
  });

  it('keeps numbers, a lone dash or plus, words and blank cells as they are', () => {
    const csv = 'pendapatan,negeri\n-50,Sarawak\n+12.5,-\n"-2,500","RM 2,500"\n"\t\t",\n3500,+\n';
    expect(parseText(csv)).toEqual({ ok: true, data: {
      headers: ['pendapatan', 'negeri'],
      rows: [['-50', 'Sarawak'], ['+12.5', '-'], ['-2,500', 'RM 2,500'], ['\t\t', ''], ['3500', '+']],
    } });
  });

  it('reads every fact of a quoted cell exactly as it reads the cell itself', () => {
    for (const cell of ['=SUM(A1)', '+ya', '@Sarawak', '-RM 50', '=married', '-1,200 RM', '@1', '-in window']) {
      const parsed = parseText(`x\n"${cell}"\n`);
      if (!parsed.ok) throw new Error(parsed.error);
      const quoted = parsed.data.rows[0]?.[0] ?? '';
      expect(quoted).toBe(`'${cell}`);
      for (const key of FactKeySchema.options) {
        const [before, after] = [normaliseValue(key, cell), normaliseValue(key, quoted)];
        expect(after.ok ? after.value : 'unread').toEqual(before.ok ? before.value : 'unread');
      }
    }
  });
});
