import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { compareVersions, fail, fixtureCitizens, fixtureModel, ok, runJourney, type Channel, type Issue, type Project, type RetestResult } from '@civic/core';
import { RetestScreen } from './RetestScreen';
import { RetestVerdict } from './RetestVerdict';
import { nothingLeftOpen, retestVerdictOf } from './retestFacts';

const KEY = '10:step:channel';

/** Replays the seven fixture households on clause 10 allowing these channels. */
function run(channels: Channel[], version: number) {
  return fixtureCitizens().map((citizen) => runJourney(fixtureModel(channels), version, citizen));
}

/** Version 2 drops the app: Siti (H7), who has no counter, loses her claim. */
function sideEffectRetest(): RetestResult {
  return compareVersions({ before: run(['app', 'counter'], 2), after: run(['counter'], 3), intents: ['add_route'] });
}

/** Version 2 adds the counter: Bob (H2) is fixed, Kong Ah Seng (H3) is still blocked. */
function fixRetest(): RetestResult {
  return compareVersions({ before: run(['app'], 1), after: run(['app', 'counter'], 2), intents: ['add_route'] });
}

/** CZ-001, the issue on clause 10, with the given witnesses. */
function issue(witnessIds: string[], status: Issue['status'] = 'open'): Issue {
  return {
    id: 'CZ-001', key: KEY, kind: 'no_route', severity: 'critical', type: 'confirmed', title: 'No way to acknowledge without the app',
    clauseId: '10', witnessIds, firstSeenVersion: 1, status, history: [],
  };
}

describe('RetestScreen', () => {
  it('puts the side effect banner above the summary and names Siti', () => {
    const run = (ch: Channel[], v: number) => fixtureCitizens().map(c => runJourney(fixtureModel(ch), v, c));
    const result = compareVersions({ before: run(['app', 'counter'], 2), after: run(['counter'], 3), intents: ['add_route'] });
    render(<RetestScreen result={result} citizens={fixtureCitizens()} />);
    const banner = screen.getByRole('alert');
    expect(banner).toHaveTextContent('This change removes 1 household that could claim before.');
    expect(within(banner).getByText(/Siti/)).toBeVisible();
  });

  it('counts Fixed, Still blocked, Side effects of your change and New issues, in that order', () => {
    render(<RetestScreen result={sideEffectRetest()} citizens={fixtureCitizens()} />);
    const counts = within(screen.getByRole('list', { name: 'What this retest found' })).getAllByRole('listitem');
    expect(counts.map((item) => item.textContent)).toEqual(['0Fixed', '1Still blocked', '1Side effects of your change', '0New issues']);
    expect(screen.queryByText(/Still broken/)).not.toBeInTheDocument();
  });

  it('lists side effects first in the table, and only counts the citizens who kept their outcome', () => {
    render(<RetestScreen result={sideEffectRetest()} citizens={fixtureCitizens()} />);
    const rows = within(screen.getByRole('table', { name: 'How each test citizen moved' })).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Siti · H7');
    expect(rows[1]).toHaveTextContent('Can claimchanged toBlockedSide effect of your change');
    expect(screen.getByText(/more test citizens kept the same outcome\./)).toBeInTheDocument();
  });

  it('counts everyone who kept their outcome without "more" when no row is listed above', () => {
    const replay = compareVersions({ before: run(['app', 'counter'], 2), after: run(['app', 'counter'], 3), intents: ['clarify_wording'] });
    const same = { ...replay, transitions: replay.transitions.filter((transition) => transition.kind === 'still_works') };
    render(<RetestScreen result={same} citizens={fixtureCitizens()} />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText(`${same.transitions.length} test citizens kept the same outcome.`)).toBeInTheDocument();
  });

  it('reads "Still fixed" for a citizen an earlier retest fixed', () => {
    const earlier = fixRetest();
    const later = compareVersions({ before: run(['app', 'counter'], 2), after: run(['app', 'counter'], 3), intents: ['clarify_wording'] });
    render(<RetestScreen result={later} earlier={[earlier]} citizens={fixtureCitizens()} />);
    const bob = within(screen.getByRole('table')).getByText('Bob').closest('tr');
    expect(bob).toHaveTextContent('Still fixed');
  });

  it('asks before recording "This is intended", then records it for Siti', async () => {
    const onDecide = vi.fn().mockResolvedValue(ok({}));
    render(<RetestScreen result={sideEffectRetest()} citizens={fixtureCitizens()} onDecide={onDecide} />);
    await userEvent.click(screen.getByRole('button', { name: 'This is intended' }));
    const question = screen.getByRole('group', { name: 'Record this as intended?' });
    expect(question).toHaveTextContent("The report will say you chose this: Siti can no longer claim. We'll record the decision and the time.");
    expect(question).not.toHaveTextContent('your name');
    expect(onDecide).not.toHaveBeenCalled();
    await userEvent.click(within(question).getByRole('button', { name: 'Record as intended' }));
    expect(onDecide).toHaveBeenCalledWith('H7', 'approve');
  });

  it('asks before "Fix this in the next version", naming the version that must put it right', async () => {
    const onDecide = vi.fn().mockResolvedValue(ok({}));
    render(<RetestScreen result={sideEffectRetest()} citizens={fixtureCitizens()} onDecide={onDecide} />);
    await userEvent.click(screen.getByRole('button', { name: 'Fix this in the next version' }));
    const question = screen.getByRole('group', { name: 'Fix this for Siti in the next version?' });
    expect(question).toHaveTextContent('version 4 will need to put it right');
    await userEvent.click(within(question).getByRole('button', { name: 'Fix this in the next version' }));
    expect(onDecide).toHaveBeenCalledWith('H7', 'reject');
  });

  it('shows the decision instead of the buttons once one is recorded', () => {
    const result = { ...sideEffectRetest(), decisions: [{ citizenId: 'H7', decision: 'approve' as const, at: '2026-12-06T06:02:00.000Z' }] };
    render(<RetestScreen result={result} citizens={fixtureCitizens()} onDecide={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'This is intended' })).not.toBeInTheDocument();
    expect(screen.getByText(/Marked as intended/)).toBeInTheDocument();
  });

  it('holds Mark fixed back while a witness is still blocked, and says why', () => {
    render(<RetestScreen result={fixRetest()} citizens={fixtureCitizens()} issues={[{ issue: issue(['H2', 'H3']) }]} onMarkFixed={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Mark fixed' })).toBeDisabled();
    expect(screen.getByText('Kong Ah Seng is blocked by this issue.')).toBeInTheDocument();
    expect(screen.getByText('Fix the clause for everyone blocked by this issue first.')).toBeInTheDocument();
  });

  it('asks before Mark fixed, names the evidence, and shows the API refusal as it is', async () => {
    const onMarkFixed = vi.fn().mockResolvedValue(fail('Retest first. Some citizens are still blocked by this clause.'));
    // Kong Ah Seng (H3) is left out of this retest, so nobody keeps the issue's key.
    const result = { ...fixRetest(), transitions: fixRetest().transitions.filter((transition) => transition.citizenId !== 'H3') };
    render(<RetestScreen result={result} citizens={fixtureCitizens()} issues={[{ issue: issue(['H2']) }]} onMarkFixed={onMarkFixed} />);
    expect(screen.getByText('The test citizen can claim now.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark fixed' }));
    const question = screen.getByRole('group', { name: 'Mark CZ-001 fixed?' });
    expect(question).toHaveTextContent('The retest of version 2 shows the test citizen can now claim: Bob.');
    await userEvent.click(within(question).getByRole('button', { name: 'Mark CZ-001 fixed' }));
    expect(onMarkFixed).toHaveBeenCalledWith('CZ-001');
    expect(await screen.findByText('Retest first. Some citizens are still blocked by this clause.')).toBeInTheDocument();
  });

  it('shows a fixed issue as Fixed with when it was marked', () => {
    const issues = [{ issue: issue(['H2'], 'fixed'), fixedAt: '2026-12-06T06:10:00.000Z' }];
    render(<RetestScreen result={fixRetest()} citizens={fixtureCitizens()} issues={issues} onMarkFixed={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Mark fixed' })).not.toBeInTheDocument();
    expect(screen.getByText(/Marked CZ-001 as fixed/)).toBeInTheDocument();
  });

  it('starts the search for new issues, and shows a used-up budget in the API words', async () => {
    const onStart = vi.fn();
    const budget = 'The AI budget for this app is used up (USD 20.00). Raise CIVIC_SPEND_LIMIT_USD in .env to continue.';
    const discovery = { status: 'failed' as const, last: { type: 'failed' as const, message: budget, kind: 'budget' }, onStart, onStop: vi.fn() };
    render(<RetestScreen result={fixRetest()} citizens={fixtureCitizens()} discovery={discovery} />);
    expect(screen.getByRole('status')).toHaveTextContent(budget);
    await userEvent.click(screen.getByRole('button', { name: 'Look for new issues' }));
    expect(onStart).toHaveBeenCalledOnce();
  });

  it('shows the change inline, with removed words struck through and added words underlined', () => {
    const change = {
      fromVersion: 1, toVersion: 2, intents: ['add_route' as const], issueIds: ['CZ-001'],
      clauses: [{ clauseId: '10', before: 'Acknowledge in the app.', after: 'Acknowledge in the app or at a counter.' }],
    };
    render(<RetestScreen result={fixRetest()} citizens={fixtureCitizens()} change={change} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Change to clause 10' })).toBeInTheDocument();
    expect(screen.getByText('Clause 10 · version 1 to 2')).toBeInTheDocument();
    expect(document.querySelector('ins')).toHaveTextContent('Added: app or at a counter.');
    expect(document.querySelector('del')).toHaveTextContent('Removed: app.');
  });

  it('surfaces weighted population impact deltas and state breakdown when impactDelta is present', async () => {
    const withDelta: RetestResult = {
      ...fixRetest(),
      impactDelta: {
        fromVersion: 1,
        toVersion: 2,
        eligibleHouseholdsDelta: 12400,
        eligiblePctDelta: 4.2,
        blockedHouseholdsDelta: -12400,
        blockedPctDelta: -4.2,
        notCoveredHouseholdsDelta: 0,
        notCoveredPctDelta: 0,
        unclearHouseholdsDelta: 0,
        unclearPctDelta: 0,
        byStateDelta: [
          { state: 'SWK', stateName: 'Sarawak', eligibleHouseholdsDelta: 8200, blockedHouseholdsDelta: -8200 },
          { state: 'SBH', stateName: 'Sabah', eligibleHouseholdsDelta: 4200, blockedHouseholdsDelta: -4200 },
        ],
      },
    };
    render(<RetestScreen result={withDelta} citizens={fixtureCitizens()} />);
    const impact = screen.getByRole('region', { name: 'Weighted population impact' });
    expect(within(impact).getByText('Change from version 1 to version 2')).toBeInTheDocument();
    expect(within(impact).getByText('+12,400 eligible households (+4.2 pp)')).toBeInTheDocument();
    expect(within(impact).getByText('-12,400 blocked households (-4.2 pp)')).toBeInTheDocument();

    await userEvent.click(within(impact).getByRole('button', { name: 'By state' }));
    expect(within(impact).getByText('Sarawak')).toBeInTheDocument();
    expect(within(impact).getByText('+8,200')).toBeInTheDocument();
    expect(within(impact).getByText('-8,200')).toBeInTheDocument();
  });

  it('computes retestVerdictOf and swaps RetestVerdict primary button when nothing is left open', async () => {
    const user = userEvent.setup();
    const result = sideEffectRetest();
    const project: Project = {
      id: 'p1', name: 'SKAS', createdAt: '2026-12-06T00:00:00.000Z', isExample: false,
      versions: [], population: { mode: 'public', states: ['SWK'] }, suite: [], runs: [],
      issues: [issue(['H2']), { ...issue(['H3']), id: 'CZ-002', status: 'fixed' }],
      retests: [result], aiLog: [], approvals: [],
    };
    const openVerdict = retestVerdictOf(project, result);
    expect(openVerdict).toEqual({ version: 3, fixed: 0, sideEffects: 1, openIssues: 1 });
    expect(nothingLeftOpen(openVerdict)).toBe(false);

    const onStartNextVersion = vi.fn();
    const onOpenReport = vi.fn();
    const { rerender } = render(
      <RetestVerdict verdict={openVerdict} onStartNextVersion={onStartNextVersion} onOpenReport={onOpenReport} />,
    );
    expect(screen.getByText("Version 3 didn't change the outcome for any blocked test citizen. 1 side effect needs your decision, and 1 issue is still open.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start version 4' })).toHaveClass('bg-primary');
    expect(screen.getByRole('button', { name: 'Go to Report' })).not.toHaveClass('bg-primary');
    await user.click(screen.getByRole('button', { name: 'Start version 4' }));
    expect(onStartNextVersion).toHaveBeenCalledOnce();

    const clearVerdict = { version: 3, fixed: 2, sideEffects: 0, openIssues: 0 };
    expect(nothingLeftOpen(clearVerdict)).toBe(true);
    rerender(<RetestVerdict verdict={clearVerdict} onStartNextVersion={onStartNextVersion} onOpenReport={onOpenReport} />);
    expect(screen.getByText('Version 3 fixed the outcome for 2 test citizens. No side effects need a decision and no issues are still open.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to Report' })).toHaveClass('bg-primary');
    expect(screen.getByRole('button', { name: 'Start version 4' })).not.toHaveClass('bg-primary');
    await user.click(screen.getByRole('button', { name: 'Go to Report' }));
    expect(onOpenReport).toHaveBeenCalledOnce();
  });
});
