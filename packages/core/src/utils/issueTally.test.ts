import { describe, expect, it } from 'vitest';
import type { Issue } from '../types/issue.js';
import { isOpenIssue, issueTally, issuesSeenIn } from './issueTally.js';

const issue = (id: string, patch: Partial<Issue>): Issue => ({
  id, key: id, kind: 'no_route', severity: 'medium', type: 'confirmed', title: id, clauseId: '4', witnessIds: [],
  firstSeenVersion: 1, status: 'open', history: [], ...patch,
});

// As on the SKAS check: version 1's test found three issues, version 2 fixed two of them and its retest found one more.
const REGISTER: Issue[] = [
  issue('CZ-001', { severity: 'critical', status: 'fixed', history: [{ version: 1, status: 'new' }, { version: 2, status: 'fixed' }] }),
  issue('CZ-002', { severity: 'critical', status: 'open', witnessIds: ['c1'], history: [{ version: 1, status: 'new' }, { version: 2, status: 'open' }] }),
  issue('CZ-003', { status: 'fixed', type: 'judgement', history: [{ version: 1, status: 'new' }, { version: 2, status: 'fixed' }] }),
  issue('CZ-004', { firstSeenVersion: 2, status: 'new', witnessIds: ['c2'], history: [{ version: 2, status: 'new' }] }),
];

describe('issueTally', () => {
  it('counts found as open plus fixed, with critical counted whether or not fixed', () => {
    expect(issueTally(REGISTER)).toEqual({ found: 4, open: 2, fixed: 2, critical: 2, criticalOpen: 1, judgement: 1 });
  });
  it('says new, open and reopened are open, and fixed is not', () => {
    expect((['new', 'open', 'reopened', 'fixed'] as const).map((status) => isOpenIssue({ status }))).toEqual([true, true, true, false]);
  });
});

describe('issuesSeenIn', () => {
  it("keeps the issues a version's test saw, even those fixed since, and leaves out ones a later retest found", () => {
    expect(issuesSeenIn(REGISTER, 1).map((i) => i.id)).toEqual(['CZ-001', 'CZ-002', 'CZ-003']);
    expect(issueTally(issuesSeenIn(REGISTER, 1))).toMatchObject({ found: 3, critical: 2, open: 1, fixed: 2 });
    expect(issuesSeenIn(REGISTER, 2).map((i) => i.id)).toEqual(['CZ-002', 'CZ-004']);
  });
  it('falls back to the first version seen for an issue saved without history', () => {
    const old = [issue('CZ-009', { firstSeenVersion: 1 }), issue('CZ-010', { firstSeenVersion: 3 })];
    expect(issuesSeenIn(old, 2).map((i) => i.id)).toEqual(['CZ-009']);
  });
});
