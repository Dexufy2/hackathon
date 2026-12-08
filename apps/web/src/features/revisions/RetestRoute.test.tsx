import { configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  compareVersions, fail, fixtureCitizens, fixtureModel, ok, runJourney,
  type Channel, type Issue, type PolicyVersion, type Project, type RetestResult,
} from '@civic/core';
import { startDiscovery } from '@services/runApi';
import { decideChange, retestVersion } from '@services/revisionApi';
import { claimFinish, releaseFinish } from './jobMemory';
import { fakeBrowser, openStep, openStream, realBrowser, shell } from './routeTestKit';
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
    expect(await screen.findByRole('heading', { level: 2, name: 'Version 2 did not resolve the targeted issues' })).toBeInTheDocument();
    expect(screen.getByText('1 regression detected. Review it below.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Siti can no longer claim.');
    await waitFor(() => expect(shell.setStatusLine).toHaveBeenLastCalledWith('Clause 10 changed'));
    await waitFor(() => expect(shell.setRunCostUsd).toHaveBeenLastCalledWith(0, 'This retest'));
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
    shell.saved = projectWith([cleared], { issues: [{ ...ISSUE, witnessIds: ['H2'] }] });
    openStep('retest', <RetestRoute />);
    expect(screen.getByRole('heading', { level: 2, name: 'The critical issue is resolved' })).toBeInTheDocument();
    expect(screen.getByText('No regressions detected in evaluated scenarios.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark fixed' })).not.toBeInTheDocument();
    const resolution = screen.getByRole('region', { name: 'Issue resolution' });
    expect(within(resolution).getByText('Resolved').nextElementSibling).toHaveTextContent('1');
    const row = within(resolution).getByRole('link', { name: 'CZ-001' }).closest('tr')!;
    expect(within(row).getByText('Fixed')).toBeInTheDocument();
    expect(within(row).getByText('The barrier no longer occurs in Version 2.')).toBeInTheDocument();
    expect(screen.getByText('Nobody who could claim before loses the claim in this version.')).toBeInTheDocument();
  });

  it('compares test citizens facing barriers before and after on the same citizens when no population estimate exists', () => {
    shell.saved = projectWith([retestOf(['app'], ['app', 'counter'])]);
    openStep('retest', <RetestRoute />);
    const comparison = screen.getByRole('heading', { level: 3, name: 'Evaluated citizen scenarios facing barriers' }).parentElement!;
    expect(within(comparison).getByText('Before · Version 1')).toBeInTheDocument();
    expect(within(comparison).getByText('After · Version 2')).toBeInTheDocument();
    expect(within(comparison).getAllByText('of 7 evaluated scenarios')).toHaveLength(2);
    expect(within(comparison).getByText('1 fewer scenario faces a barrier.')).toBeInTheDocument();
  });

  it('shows modelled households facing barriers against version 1, with the reduction, in conditional words', () => {
    const impact = (blocked: number) => ({
      sampleSize: 10000, totalHouseholds: 200000, statesIncluded: ['SWK' as const], byState: [], vulnerableGroups: [], dataYear: 2024,
      overall: { eligible: { pct: 0, households: 1000, sampleCount: 0 }, blocked: { pct: 0, households: blocked, sampleCount: 0 }, notCovered: { pct: 0, households: 0, sampleCount: 0 }, unclear: { pct: 0, households: 0, sampleCount: 0 } },
    });
    const result = { ...retestOf(['app'], ['app', 'counter']), impacts: { baseline: { version: 1, impact: impact(8000) }, before: { version: 1, impact: impact(8000) }, after: { version: 2, impact: impact(2000) } } };
    shell.saved = projectWith([result]);
    openStep('retest', <RetestRoute />);
    expect(screen.getByRole('heading', { level: 3, name: 'Estimated households facing barriers' })).toBeInTheDocument();
    expect(screen.getByText('8,000')).toBeInTheDocument();
    expect(screen.getByText('2,000')).toBeInTheDocument();
    expect(screen.getByText('4% of modelled households')).toBeInTheDocument();
    expect(screen.getByText('6,000 fewer households are estimated to face a barrier (75% reduction).')).toBeInTheDocument();
    expect(screen.getByText(/Modelled estimate, not a count: if the 10,000 synthetic OpenDOSM profiles reflect/)).toBeInTheDocument();
    expect(screen.queryByText('From data')).not.toBeInTheDocument();
  });

  it('tabulates the version history and offers Fix remaining issues and Generate report', async () => {
    const issue = { ...ISSUE, history: [{ version: 1, status: 'new' as const }, { version: 2, status: 'open' as const }] };
    shell.saved = projectWith([retestOf(['app', 'counter'], ['counter'])], { issues: [issue] });
    const router = openStep('retest', <RetestRoute />);
    const history = screen.getByRole('region', { name: 'Version history' });
    const rows = within(history).getAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual([
      'VersionCritical openMedium openLow openRegressionsvs Version 1vs previous',
      'V1100–Baseline–',
      'V21001No changeNo change',
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Fix remaining issues (1)' }));
    expect(router.state.location.pathname).toBe('/projects/p1/issues');
    expect(router.state.location.state).toEqual({ select: ['CZ-001'] });
    await router.navigate('/projects/p1/retest');
    await userEvent.click(await screen.findByRole('button', { name: 'Generate report' }));
    expect(router.state.location.pathname).toBe('/projects/p1/report');
  });

  it('looks for new issues on the retested version, then says what it found and what it cost', async () => {
    shell.saved = projectWith([retestOf(['app', 'counter'], ['counter'])]);
    vi.mocked(startDiscovery).mockResolvedValue(ok({ jobId: 'job-9' }));
    openStep('retest', <RetestRoute />);
    await userEvent.click(screen.getByRole('button', { name: 'More checks' }));
    await userEvent.click(screen.getByRole('button', { name: 'Look for new issues' }));
    expect(startDiscovery).toHaveBeenCalledWith('p1', 2);
    const stream = openStream();
    stream.send({ type: 'progress', message: 'Looking for new issues.' });
    expect(screen.getByText('Looking for new issues.')).toBeInTheDocument();

    const found: Issue = { ...ISSUE, id: 'CZ-002', clauseId: '4' };
    const run = { id: 'run-2', version: 2, status: 'done' as const, rounds: 1, journeys: [], coverage: { total: 0, covered: 0, noData: 0, uncovered: [] }, stopReason: '', startedAt: '', costUsd: 0.04 };
    shell.saved = { ...shell.saved, issues: [ISSUE, found], runs: [run] };
    stream.send({ type: 'done', data: { runId: 'run-2' } });
    expect(await screen.findByText('Found 1 new issue. Open Issues to see it.')).toBeInTheDocument();
    await waitFor(() => expect(shell.setRunCostUsd).toHaveBeenLastCalledWith(0.04, 'This search'));
  });

  it('shows a used-up AI budget in the API words', async () => {
    shell.saved = projectWith([retestOf(['app', 'counter'], ['counter'])]);
    vi.mocked(startDiscovery).mockResolvedValue(ok({ jobId: 'job-9' }));
    openStep('retest', <RetestRoute />);
    await userEvent.click(screen.getByRole('button', { name: 'More checks' }));
    await userEvent.click(screen.getByRole('button', { name: 'Look for new issues' }));
    const budget = 'The AI budget for this app is used up (USD 20.00). Raise CIVIC_SPEND_LIMIT_USD in .env to continue.';
    openStream().send({ type: 'failed', message: budget, kind: 'budget' });
    expect(await screen.findByText(budget)).toBeInTheDocument();
  });

  it('shows what a stopped search cost, since its AI calls are logged without a run', async () => {
    shell.saved = projectWith([retestOf(['app', 'counter'], ['counter'])]);
    vi.mocked(startDiscovery).mockResolvedValue(ok({ jobId: 'job-9' }));
    openStep('retest', <RetestRoute />);
    await userEvent.click(screen.getByRole('button', { name: 'More checks' }));
    await userEvent.click(screen.getByRole('button', { name: 'Look for new issues' }));
    const spent = { id: 'c7', purpose: 'discover', modelId: 'm', inputTokens: 1, outputTokens: 1, latencyMs: 1, costUsd: 0.02, output: null, at: '' };
    shell.saved = { ...shell.saved, aiLog: [spent as Project['aiLog'][number]] };
    openStream().send({ type: 'failed', message: 'Cancelled', kind: 'cancelled' });
    expect(await screen.findByText('Stopped looking. Nothing was added.')).toBeInTheDocument();
    await waitFor(() => expect(shell.setRunCostUsd).toHaveBeenLastCalledWith(0.02, 'This search'));
  });
});
