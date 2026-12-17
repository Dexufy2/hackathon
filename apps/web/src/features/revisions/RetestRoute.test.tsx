import { configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyIssueOutcomes, compareVersions, fail, fixtureCitizens, fixtureModel, ok, resolveIssueOutcomes, runJourney,
  type Channel, type Issue, type PolicyVersion, type ProjectResponse as Project, type RetestResult,
} from '@civic/core';
import { decideChange, retestVersion } from '@services/revisionApi';
import { claimFinish, releaseFinish } from './jobMemory';
import { fakeBrowser, openStep, realBrowser, shell } from './routeTestKit';
import { RetestRoute } from './RetestRoute';

// Every service is mocked and EventSource is a fake the test drives, so no test ever retests or searches for real.
vi.mock('@services/runApi', () => ({ startTestRun: vi.fn(), getRun: vi.fn(), startDiscovery: vi.fn() }));
vi.mock('@services/revisionApi', () => ({
  startVersion: vi.fn(), retestVersion: vi.fn(), decideChange: vi.fn(), startAmendments: vi.fn(), approveAmendments: vi.fn(),
}));
vi.mock('@services/issueApi', () => ({ getIssue: vi.fn(), startFix: vi.fn(), markIssueFixed: vi.fn(), listIssues: vi.fn(), askAboutIssue: vi.fn() }));
vi.mock('@services/jobApi', async (importOriginal) => ({ ...(await importOriginal<typeof import('@services/jobApi')>()), cancelJob: vi.fn() }));

const SUITE = fixtureCitizens();
const V1 = fixtureModel(['app', 'counter']);
const V2 = fixtureModel(['counter']);

/** One version of clause 10, confirmed unless said otherwise. */
function version(number: number, model: typeof V1, confirmed = true): PolicyVersion {
  return {
    number, model, editedClauseIds: number > 1 ? ['10'] : [], intent: number > 1 ? ['add_route'] : undefined,
    ...(confirmed ? { confirmedAt: `2026-12-06T0${number}:00:00.000Z` } : {}),
  };
}

/** Version 2 drops the app, so Siti (H7) loses her claim. */
function retestOf(channelsBefore: Channel[], channelsAfter: Channel[]): RetestResult {
  const run = (channels: Channel[], number: number) => SUITE.map((citizen) => runJourney(fixtureModel(channels), number, citizen));
  return compareVersions({ before: run(channelsBefore, 1), after: run(channelsAfter, 2), intents: ['add_route'] });
}

const ISSUE: Issue = {
  id: 'CZ-001', key: '10:step:channel', kind: 'no_route', severity: 'critical', type: 'confirmed',
  title: 'No way to acknowledge without the app', clauseId: '10', witnessIds: ['H3'], firstSeenVersion: 1, status: 'open', history: [],
};

/** A project with versions 1 and 2 and the given retests. */
function projectWith(retests: RetestResult[], change: Partial<Project> = {}): Project {
  return {
    id: 'p1', name: 'SKAS 2026 example', createdAt: '2026-12-06T00:00:00.000Z', isExample: true,
    versions: [version(1, V1), version(2, V2)], suite: SUITE, runs: [], issues: [ISSUE], retests, aiLog: [], approvals: [], ...change,
  };
}

// Each flow chains fake jobs and reloads; under a full parallel run they need more than the 1 s default.
configure({ asyncUtilTimeout: 4000 });

beforeEach(fakeBrowser);
afterEach(realBrowser);

describe('RetestRoute', { timeout: 20000 }, () => {
  it('says what unlocks the step while it is locked', () => {
    shell.saved = projectWith([], { versions: [version(1, V1)] });
    openStep('retest', <RetestRoute />, { retest: 'locked' });
    expect(screen.getByRole('heading', { level: 2, name: 'Results' })).toBeInTheDocument();
    expect(screen.getByText('Change a clause to unlock.')).toBeInTheDocument();
  });

  it('never retests by itself, and retests the latest confirmed version once when pressed', async () => {
    shell.saved = projectWith([]);
    vi.mocked(retestVersion).mockImplementation(async () => {
      shell.saved = projectWith([retestOf(['app', 'counter'], ['counter'])]);
      return ok(shell.saved.retests[0]!);
    });
    openStep('retest', <RetestRoute />);
    expect(screen.getByText("Version 2 hasn't been retested yet.")).toBeInTheDocument();
    expect(retestVersion).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Retest version 2' }));
    expect(retestVersion).toHaveBeenCalledOnce();
    expect(retestVersion).toHaveBeenCalledWith('p1', 2);
    // More face a barrier than in version 1, so that leads, with what the version did and its regression below it.
    expect(await screen.findByRole('heading', { level: 2, name: '2 more test citizens face a barrier than in version 1' })).toBeInTheDocument();
    expect(screen.getByText('Version 2 did not fix the issue it set out to fix. CZ-001 got worse.')).toBeInTheDocument();
    expect(screen.getByText('1 regression detected. Review it below.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Siti can no longer claim.');
    await waitFor(() => expect(shell.setStatusLine).toHaveBeenLastCalledWith('Retest of version 2 · clause 10 changed'));
  });

  it('starts no second retest while the one Refine started is still on its way', async () => {
    shell.saved = projectWith([]);
    claimFinish('p1');
    try {
      openStep('retest', <RetestRoute />);
      await userEvent.click(screen.getByRole('button', { name: 'Retest version 2' }));
      expect(retestVersion).not.toHaveBeenCalled();
    } finally {
      releaseFinish('p1');
    }
  });

  it("shows the API's refusal to retest in the screen's sentence, with Try again", async () => {
    shell.saved = projectWith([]);
    vi.mocked(retestVersion).mockResolvedValue(fail('Retest the latest confirmed version.'));
    openStep('retest', <RetestRoute />);
    await userEvent.click(screen.getByRole('button', { name: 'Retest version 2' }));
    expect(await screen.findByText('The retest stopped: Retest the latest confirmed version. Press Try again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('records "This is intended" on the latest retest, then reloads', async () => {
    const latest = { ...retestOf(['app', 'counter'], ['counter']), fromVersion: 2, toVersion: 3 };
    shell.saved = projectWith([retestOf(['app'], ['app', 'counter']), latest], { versions: [version(1, V1), version(2, V1), version(3, V2)] });
    vi.mocked(decideChange).mockResolvedValue(ok(latest));
    openStep('retest', <RetestRoute />);
    await userEvent.click(screen.getByRole('button', { name: 'This is intended' }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Record this as intended?' })).getByRole('button', { name: 'Record as intended' }));
    expect(decideChange).toHaveBeenCalledWith('p1', 1, { citizenId: 'H7', decision: 'approve' });
    expect(shell.reload).toHaveBeenCalled();
  });

  it('settles issues from the evidence, with no Mark fixed button, and says no regression was found', async () => {
    // Kong Ah Seng (H3) is left out, so nobody in the retest keeps the issue's barrier.
    const retest = retestOf(['app'], ['app', 'counter']);
    const cleared = { ...retest, transitions: retest.transitions.filter((transition) => transition.citizenId !== 'H3') };
    // Saved as the API saves a retest: the outcomes worked out on the register as it stood, then the register updated.
    const before: Issue = { ...ISSUE, witnessIds: ['H2'], history: [{ version: 1, status: 'new' }] };
    const issueOutcomes = resolveIssueOutcomes({ issues: [before], previous: [before], result: cleared, model: V2 });
    shell.saved = projectWith([{ ...cleared, issueOutcomes }], { issues: applyIssueOutcomes([before], issueOutcomes, 2) });
    openStep('retest', <RetestRoute />);
    expect(screen.getByRole('heading', { level: 2, name: 'The critical issue is fixed' })).toBeInTheDocument();
    expect(screen.getByText('No regressions detected in evaluated scenarios.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark fixed' })).not.toBeInTheDocument();
    const resolution = screen.getByRole('region', { name: 'Issue resolution' });
    expect(within(resolution).getByText('Issues fixed', { selector: 'dt' }).nextElementSibling).toHaveTextContent('1');
    expect(within(resolution).getByText('Issues still open', { selector: 'dt' }).nextElementSibling).toHaveTextContent('0');
    const row = within(resolution).getByRole('link', { name: 'CZ-001' }).closest('tr')!;
    expect(within(row).getByText('Fixed')).toBeInTheDocument();
    expect(within(row).queryByText('The barrier no longer occurs in Version 2.')).not.toBeInTheDocument();
    expect(screen.queryByText('Nobody who could claim before loses the claim in this version.')).not.toBeInTheDocument();
    // Nothing is open, so the bar offers only the Report.
    const bar = screen.getByRole('region', { name: 'Next step' });
    expect(within(bar).getByText('No open issues')).toBeInTheDocument();
    expect(within(bar).queryByRole('link', { name: 'Back to Issues' })).not.toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Go to Report' })).toBeInTheDocument();
  });

  it('compares test citizens facing barriers before and after on the same citizens when no population estimate exists', () => {
    shell.saved = projectWith([retestOf(['app'], ['app', 'counter'])]);
    openStep('retest', <RetestRoute />);
    // Fewer face a barrier, so that leads the headline, and the comparison under it doesn't say it again.
    expect(screen.getByRole('heading', { level: 2, name: '1 fewer test citizen faces a barrier than in version 1' })).toBeInTheDocument();
    const comparison = screen.getByRole('heading', { level: 3, name: 'Evaluated citizen scenarios facing barriers' }).parentElement!;
    expect(within(comparison).getByText('Before · Version 1, as uploaded')).toBeInTheDocument();
    expect(within(comparison).getByText('After · Version 2, amended')).toBeInTheDocument();
    expect(within(comparison).getAllByText('of 7 evaluated scenarios')).toHaveLength(2);
    expect(within(comparison).queryByText('1 fewer scenario faces a barrier.')).not.toBeInTheDocument();
  });

  it('shows modelled households facing barriers against version 1, with the reduction, in conditional words', () => {
    const impact = (blocked: number) => ({
      sampleSize: 10000, totalHouseholds: 200000, statesIncluded: ['SWK' as const], byState: [], vulnerableGroups: [], dataYear: 2024,
      overall: { eligible: { pct: 0, households: 1000, sampleCount: 0 }, blocked: { pct: 0, households: blocked, sampleCount: 0 }, notCovered: { pct: 0, households: 0, sampleCount: 0 }, unclear: { pct: 0, households: 0, sampleCount: 0 } },
    });
    const result = { ...retestOf(['app'], ['app', 'counter']), impacts: { baseline: { version: 1, impact: impact(8000) }, before: { version: 1, impact: impact(8000) }, after: { version: 2, impact: impact(2000) } } };
    shell.saved = projectWith([result]);
    openStep('retest', <RetestRoute />);
    expect(screen.getByRole('heading', { level: 2, name: 'An estimated 6,000 fewer households face a barrier than in version 1' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Estimated households facing barriers' })).toBeInTheDocument();
    expect(screen.getByText('8,000')).toBeInTheDocument();
    expect(screen.getByText('2,000')).toBeInTheDocument();
    expect(screen.getByText('4% of modelled households')).toBeInTheDocument();
    expect(screen.getByText('A 75% reduction from version 1.')).toBeInTheDocument();
    expect(screen.getByText(/Modelled estimate, not a count: if the 10,000 synthetic OpenDOSM profiles reflect/)).toBeInTheDocument();
    expect(screen.queryByText('From data')).not.toBeInTheDocument();
  });

  it('calls the modelled households upper bounds, never a measured change, when households were assumed to qualify', () => {
    const assumedCoverage = { unchecked: ['Vehicle ownership'], households: 200000, pct: 100, blockedHouseholds: 0 };
    const impact = (blocked: number) => ({
      sampleSize: 10000, totalHouseholds: 200000, statesIncluded: ['SWK' as const], byState: [], vulnerableGroups: [], dataYear: 2024,
      overall: { eligible: { pct: 0, households: 0, sampleCount: 0 }, blocked: { pct: 0, households: blocked, sampleCount: 0 }, notCovered: { pct: 0, households: 0, sampleCount: 0 }, unclear: { pct: 0, households: 0, sampleCount: 0 } },
      assumedCoverage: { ...assumedCoverage, blockedHouseholds: blocked },
    });
    const result = { ...retestOf(['app'], ['app', 'counter']), impacts: { baseline: { version: 1, impact: impact(8000) }, before: { version: 1, impact: impact(8000) }, after: { version: 2, impact: impact(2000) } } };
    shell.saved = projectWith([result]);
    openStep('retest', <RetestRoute />);
    expect(screen.getByRole('heading', { level: 2, name: 'The upper bound of households facing a barrier is 6,000 lower than in version 1' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Upper bound of households facing barriers' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3, name: 'Estimated households facing barriers' })).not.toBeInTheDocument();
    expect(screen.getByText(/They are upper bounds: the true numbers can only be lower\./)).toBeInTheDocument();
    expect(screen.queryByText(/reduction/)).not.toBeInTheDocument();
    expect(screen.queryByText(/An estimated .* households/)).not.toBeInTheDocument();
  });

  it('pins Go to Report with the ways back, with no Version history, More checks or Fix remaining issues', async () => {
    const issue = { ...ISSUE, history: [{ version: 1, status: 'new' as const }, { version: 2, status: 'open' as const }] };
    shell.saved = projectWith([retestOf(['app', 'counter'], ['counter'])], { issues: [issue] });
    const router = openStep('retest', <RetestRoute />);
    expect(screen.queryByRole('region', { name: 'Version history' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'More checks' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Look for new issues' })).not.toBeInTheDocument();
    // The fix loop ends on Results: no Fix remaining issues. The pinned bar counts what is open as Issues does, goes
    // back to Issues, starts version 3 on Refine (where the clauses are edited in place), and goes on to the Report.
    expect(screen.queryByRole('button', { name: /Fix remaining issues/ })).not.toBeInTheDocument();
    const bar = screen.getByRole('region', { name: 'Next step' });
    expect(within(bar).getByText('1 open issue')).toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Back to Issues' })).toHaveAttribute('href', '/projects/p1/issues');
    expect(within(bar).getByRole('link', { name: 'Start version 3' })).toHaveAttribute('href', '/projects/p1/refine');
    await userEvent.click(within(bar).getByRole('button', { name: 'Go to Report' }));
    expect(router.state.location.pathname).toBe('/projects/p1/report');
  });
});
