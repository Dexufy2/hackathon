import { describe, expect, it } from 'vitest';
import type { Issue } from '../types/issue.js';
import type { PopulationImpact } from '../types/impact.js';
import type { Project } from '../types/project.js';
import type { RetestResult } from '../types/retest.js';
import { fixtureModel } from './testFixtures.js';
import { compareBarriers, statusInVersion, versionHistory } from './versionHistory.js';

const model = fixtureModel(['app']);

function issue(id: string, severity: Issue['severity'], history: Issue['history'], firstSeenVersion = 1): Issue {
  return {
    id, key: `${id}:k`, kind: 'no_route', severity, type: 'confirmed', title: id, clauseId: '10', witnessIds: [],
    firstSeenVersion, status: history.at(-1)?.status ?? 'open', history,
  };
}

const retest = (toVersion: number, sideEffects: number): RetestResult => ({
  fromVersion: toVersion - 1, toVersion, newIssueKeys: [],
  transitions: Array.from({ length: sideEffects }, (_, i) => ({ citizenId: `S${i}`, before: 'route_open', after: 'blocked', kind: 'side_effect' })),
  counts: { fixed: 0, still_broken: 0, side_effect: sideEffects, intended_change: 0, still_works: 0, unchanged_other: 0 },
});

function project(): Project {
  return {
    id: 'p', name: 'p', createdAt: '', isExample: false, suite: [], runs: [], aiLog: [], approvals: [],
    versions: [1, 2, 3].map((number) => ({ number, model, editedClauseIds: [], confirmedAt: 'x' })),
    issues: [
      issue('CZ-001', 'critical', [{ version: 1, status: 'new' }, { version: 2, status: 'fixed' }]),
      issue('CZ-002', 'critical', [{ version: 1, status: 'new' }, { version: 2, status: 'open' }, { version: 3, status: 'fixed' }]),
      issue('CZ-003', 'medium', [{ version: 1, status: 'new' }]),
      issue('CZ-004', 'low', [{ version: 2, status: 'new' }], 2),
    ],
    retests: [retest(2, 1), retest(3, 0)],
  };
}

describe('versionHistory', () => {
  it('counts the open issues of each severity in each confirmed version, with each retest’s regressions', () => {
    expect(versionHistory(project())).toEqual([
      { version: 1, open: { critical: 2, medium: 1, low: 0 }, regressions: null },
      { version: 2, open: { critical: 1, medium: 1, low: 1 }, regressions: 1 },
      { version: 3, open: { critical: 0, medium: 1, low: 1 }, regressions: 0 },
    ]);
  });

  it('reads an issue as not yet found before its first version', () => {
    const later = project().issues[3];
    expect(later && statusInVersion(later, 1)).toBeUndefined();
    expect(later && statusInVersion(later, 3)).toBe('new');
  });
});

function impact(blocked: number, total = 1000): PopulationImpact {
  const count = (households: number) => ({ pct: 0, households, sampleCount: 0 });
  return {
    sampleSize: 10000, totalHouseholds: total, statesIncluded: ['SWK'], byState: [], vulnerableGroups: [], dataYear: 2024,
    overall: { eligible: count(100), blocked: count(blocked), notCovered: count(total - 100 - blocked), unclear: count(0) },
  };
}

describe('compareBarriers', () => {
  it('compares blocked households on the same modelled population, with the reduction', () => {
    expect(compareBarriers({ version: 1, impact: impact(80) }, { version: 2, impact: impact(20) })).toEqual({
      before: { version: 1, households: 80, pctOfModelled: 8 },
      after: { version: 2, households: 20, pctOfModelled: 2 },
      modelledHouseholds: 1000, fewerHouseholds: 60, reductionPct: 75,
    });
  });

  it('gives no reduction share when nobody faced a barrier before', () => {
    expect(compareBarriers({ version: 1, impact: impact(0) }, { version: 2, impact: impact(5) }).reductionPct).toBeNull();
  });
});
