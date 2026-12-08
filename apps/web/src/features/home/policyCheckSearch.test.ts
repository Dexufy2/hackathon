import { describe, expect, it } from 'vitest';
import { filterPolicyChecks } from './policyCheckSearch';
import type { TestRow } from './useTestList';

const ROWS: TestRow[] = [
  {
    id: 'p1',
    name: 'Sarawak Basic Necessities Contribution Policy (SKAS)',
    createdAt: '2026-12-06T03:00:00.000Z',
    detail: 'ready',
    facts: { step: 'issues', status: 'v1 · 2 open issues', openIssues: 2, hasReport: false, tone: 'attention', pdfName: 'skas_2026.pdf' },
  },
  {
    id: 'p2',
    name: 'Peninsular Malaysia Targeted Diesel Subsidy Policy (BUDI MADANI)',
    createdAt: '2026-12-05T03:00:00.000Z',
    detail: 'ready',
    facts: { step: 'prepare', status: 'Reading to confirm', openIssues: 0, hasReport: false, tone: 'neutral', pdfName: 'budi.pdf' },
  },
];

describe('filterPolicyChecks', () => {
  it('returns all rows for an empty or whitespace query', () => {
    expect(filterPolicyChecks(ROWS, '')).toHaveLength(2);
    expect(filterPolicyChecks(ROWS, '   ')).toHaveLength(2);
  });

  it('matches across name, pdfName, step badge, and status case-insensitively', () => {
    expect(filterPolicyChecks(ROWS, 'sarawak')).toEqual([ROWS[0]]);
    expect(filterPolicyChecks(ROWS, 'budi.pdf')).toEqual([ROWS[1]]);
    expect(filterPolicyChecks(ROWS, 'step 4')).toEqual([ROWS[0]]);
    expect(filterPolicyChecks(ROWS, 'open issues')).toEqual([ROWS[0]]);
    expect(filterPolicyChecks(ROWS, 'confirm')).toEqual([ROWS[1]]);
  });

  it('requires every word in a multi-word query to match', () => {
    expect(filterPolicyChecks(ROWS, 'skas issues')).toEqual([ROWS[0]]);
    expect(filterPolicyChecks(ROWS, 'skas prepare')).toEqual([]);
  });
});
