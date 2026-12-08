import { describe, expect, it } from 'vitest';
import { readableCell, readableListLines, readableReportText } from './reportFormat';

describe('reportFormat', () => {
  it('folds every DOSM source line into one line of plain names, where the first stood', () => {
    const lines = readableListLines([
      'We tested 23 citizens.',
      'Data source: DOSM table hh_access_internet (2025)',
      'Data source: DOSM table population_state (2023).',
      'Data source: DOSM table hh_access_internet (2025)',
      'Data source: DOSM table some_new_table',
      'Every citizen was built by code.',
    ]);
    expect(lines).toEqual([
      'We tested 23 citizens.',
      'Data from the Department of Statistics Malaysia (DOSM): household internet access (2025); population (2023); some new table.',
      'Every citizen was built by code.',
    ]);
    expect(lines.join(' ')).not.toMatch(/DOSM table|_/);
  });

  it('says Unclear where the API counts Unknown, and names a DOSM table plainly inside a sentence', () => {
    expect(readableReportText('3 citizens (13.0%) Unknown.')).toBe('3 citizens (13.0%) Unclear.');
    expect(readableReportText('Income comes from DOSM table hies_state.')).toBe('Income comes from DOSM household income & expenditure.');
    expect(readableReportText('Unknown words at the start stay.')).toBe('Unknown words at the start stay.');
  });

  it('writes an issue title as one plain sentence and keeps its judgement note', () => {
    const cell = readableCell('Clause 4 can’t decide: no counter, helper (Needs your judgement)');
    expect(cell.endsWith(' (Needs your judgement)')).toBe(true);
    expect(readableCell('CZ-002')).toBe('CZ-002');
  });
});
