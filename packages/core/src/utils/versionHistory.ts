import type { Issue, IssueStatus, Severity } from '../types/issue.js';
import type { Project } from '../types/project.js';
import type { PopulationImpact } from '../types/impact.js';
import type { RetestResult } from '../types/retest.js';
import { countRegressions } from './issueResolution.js';

// The version progression the results screen tabulates (V1, V2, V3…): how many issues of each severity were still open
// in each confirmed version, read from each issue's history, and how many regressions its retest found. Plus the
// before-and-after barrier comparison, from two modelled population outcomes on the same synthetic households.

export interface VersionRow {
  version: number;
  open: Record<Severity, number>;
  /** Regressions the retest into this version found; null for the baseline or a version not yet retested. */
  regressions: number | null;
}

/** Households facing a barrier to claiming in one version, out of the same modelled households. */
export interface BarrierSide { version: number; households: number; pctOfModelled: number }

export interface BarrierComparison {
  before: BarrierSide;
  after: BarrierSide;
  modelledHouseholds: number;
  /** before − after; positive means fewer households face a barrier. */
  fewerHouseholds: number;
  /** The share of the before count that no longer faces a barrier, 0–100; null when nobody did before. */
  reductionPct: number | null;
}

const OPEN: readonly IssueStatus[] = ['new', 'open', 'reopened'];

/** Gives an issue's status in a version: its last history entry at or before it, or undefined before it was found. */
export function statusInVersion(issue: Issue, version: number): IssueStatus | undefined {
  if (issue.firstSeenVersion > version) return undefined;
  return issue.history.filter((entry) => entry.version <= version).at(-1)?.status;
}

/** Lists each confirmed version with its open issues by severity and its retest's regressions, oldest first. */
export function versionHistory(project: Pick<Project, 'versions' | 'issues' | 'retests'>): VersionRow[] {
  const confirmed = project.versions.filter((version) => version.confirmedAt).map((version) => version.number);
  return confirmed.map((version) => {
    const open: Record<Severity, number> = { critical: 0, medium: 0, low: 0 };
    for (const issue of project.issues) {
      const status = statusInVersion(issue, version);
      if (status && OPEN.includes(status)) open[issue.severity] += 1;
    }
    const retest: RetestResult | undefined = project.retests.filter((r) => r.toVersion === version).at(-1);
    return { version, open, regressions: retest ? countRegressions(retest) : null };
  });
}

/** Rounds a share to one decimal place. */
function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
}

/** Compares the households modelled as blocked from claiming in two versions; same households, same weights. */
export function compareBarriers(before: { version: number; impact: PopulationImpact }, after: { version: number; impact: PopulationImpact }): BarrierComparison {
  const modelledHouseholds = after.impact.totalHouseholds;
  const side = ({ version, impact }: typeof before): BarrierSide => {
    const households = Math.round(impact.overall.blocked.households);
    return { version, households, pctOfModelled: pct(households, impact.totalHouseholds) };
  };
  const b = side(before);
  const a = side(after);
  const fewerHouseholds = b.households - a.households;
  return {
    before: b, after: a, modelledHouseholds, fewerHouseholds,
    reductionPct: b.households > 0 ? Math.round((fewerHouseholds / b.households) * 1000) / 10 : null,
  };
}
