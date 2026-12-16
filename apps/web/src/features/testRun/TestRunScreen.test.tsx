import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  fixtureCitizens, fixtureModel, runJourney,
  type AiCallResponse as AiCall, type Citizen, type Issue, type OutcomeBreakdown, type PopulationImpact, type RunResponse as Run,
} from '@civic/core';
import type { JobEvent } from '@domain/jobs';
import { aiNoticeWords } from '@constants/copy';
import { TestRunScreen, type TestRunScreenProps } from './TestRunScreen';

// The Test screen on its own: the simulation-in-progress panel and the completed overview with its five tabs. The
// job lifecycle (following, Stop, Resume, reloads) is covered by TestRunRoute.test.tsx.

const MODEL = fixtureModel(['app']);
MODEL.readings = [
  ...MODEL.readings,
  { clauseId: '2', status: 'unclear', plainSummary: 'Recipients must be citizens living in the state.', quotes: [], ruleIds: [] },
];
const CONNECTION_LOST: JobEvent = { type: 'failed', kind: 'connection_lost', message: 'Lost touch with the server.' };

/** The fixture households, each with an age and a state, the later ones added in round 2 as AI edge cases. */
function citizens(): Citizen[] {
  return fixtureCitizens().map((citizen, index) => ({
    ...citizen,
    round: index < 5 ? 1 : 2,
    origin: index < 5 ? citizen.origin : 'architect',
    facts: [
      ...citizen.facts.filter((fact) => fact.key !== 'state' && fact.key !== 'age'),
      { key: 'state', value: index % 2 === 0 ? 'SBH' : 'SWK', source: 'data' },
      { key: 'age', value: 40 + index, source: 'assumed' },
    ],
  }));
}

/** A breakdown with the given shares of 1,000 households. */
function breakdown(can: number, blocked: number, notCovered: number, unclear: number): OutcomeBreakdown {
  const count = (pct: number) => ({ pct, households: pct * 10, sampleCount: pct });
  return { eligible: count(can), blocked: count(blocked), notCovered: count(notCovered), unclear: count(unclear) };
}

const IMPACT: PopulationImpact = {
  sampleSize: 10_000, totalHouseholds: 1_000, statesIncluded: ['SBH', 'SWK'], dataYear: 2024, method: 'statistical_microsimulation',
  overall: breakdown(80, 15, 0, 5),
  byState: [
    { state: 'SBH', stateName: 'Sabah', totalHouseholds: 600, sampleSize: 6000, outcomes: breakdown(75, 20, 0, 5) },
    { state: 'SWK', stateName: 'Sarawak', totalHouseholds: 400, sampleSize: 4000, outcomes: breakdown(88, 7, 0, 5) },
  ],
  vulnerableGroups: [
    { key: 'senior', label: 'Seniors (60+)', labelBm: 'Warga Emas', sampleSize: 900, projectedHouseholds: 120, outcomes: breakdown(50, 30, 0, 20) },
    { key: 'no_internet', label: 'No internet access', labelBm: 'Tiada Internet', sampleSize: 500, projectedHouseholds: 60, outcomes: breakdown(10, 60, 0, 30) },
    { key: 'unemployed', label: 'Unemployed', labelBm: 'Penganggur', sampleSize: 0, projectedHouseholds: 0, outcomes: breakdown(0, 0, 0, 0) },
  ],
  caveat: 'Population estimates are modelled from 10,000 OpenDOSM synthetic profiles.',
};

/** A saved run over the citizens. */
function runOf(people: Citizen[], change: Partial<Run> = {}): Run {
  return {
    id: 'run-1', version: 1, status: 'done', rounds: 2, journeys: people.map((citizen) => runJourney(MODEL, 1, citizen)),
    coverage: { total: 20, covered: 12, noData: 5, uncovered: [{ a: { factor: 'appAccess', level: 'not_usable' }, b: { factor: 'counterReachable', level: 'false' } }] },
    stopReason: 'All situations tested', startedAt: '2026-12-06T09:00:00.000Z', ...change,
  };
}

/** A confirmed critical issue naming the given citizens. */
function issueOf(id: string, witnessIds: string[], type: Issue['type'] = 'confirmed'): Issue {
  return {
    id, key: `10:${id}`, kind: 'no_route', severity: 'critical', type, title: `Issue ${id}`, clauseId: '10', witnessIds,
    firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }],
  };
}

const CALLS: AiCall[] = [
  { id: 'c1', purpose: 'citizen simulation', modelId: 'global.amazon.nova-2-lite-v1:0', inputTokens: 1, outputTokens: 1, latencyMs: 1, output: null, at: '2026-12-06T09:00:05.000Z' },
  { id: 'c2', purpose: 'test architect', modelId: 'global.anthropic.claude-sonnet-4-6', inputTokens: 1, outputTokens: 1, latencyMs: 1, output: null, at: '2026-12-06T09:01:00.000Z' },
  { id: 'c3', purpose: 'policy reading', modelId: 'global.anthropic.claude-haiku-4-5', inputTokens: 1, outputTokens: 1, latencyMs: 1, output: null, at: '2026-12-06T09:00:30.000Z' },
];

/** Renders the screen with a finished run by default. */
function renderScreen(change: Partial<TestRunScreenProps> = {}) {
  const people = citizens();
  const props: TestRunScreenProps = {
    events: [], run: runOf(people), citizens: people, model: MODEL, issues: [], version: 1,
    population: { mode: 'public', states: ['SBH', 'SWK'] }, aiLog: CALLS, ...change,
  };
  return render(<TestRunScreen {...props} />);
}

/** A round 1 simulation progress event. */
function simulating(completed: number, total = 100): JobEvent {
  return { type: 'progress', message: `Simulating ${completed} of ${total} citizens…`, data: { stage: 'simulating', completed, total } };
}

describe('TestRunScreen while a simulation runs', () => {
  it('shows real round 1 progress, both engines with their own status, the stages and the rounds', () => {
    const run = runOf([], { status: 'running', rounds: 0, journeys: [], startedAt: new Date().toISOString() });
    renderScreen({ live: true, run, events: [simulating(70)], onStop: vi.fn() });
    expect(screen.getByRole('heading', { level: 2, name: 'Evaluating your policy' })).toBeInTheDocument();
    expect(screen.getByText('Simulation running')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Simulation progress' })).toHaveAttribute('aria-valuenow', '70');
    const ai = screen.getByRole('region', { name: 'AI citizen simulation' });
    expect(within(ai).getByText('70 / 100')).toBeInTheDocument();
    expect(within(ai).getByText('In progress')).toBeInTheDocument();
    const stats = screen.getByRole('region', { name: 'Statistical modelling' });
    expect(within(stats).getByText('10,000')).toBeInTheDocument();
    expect(within(stats).getByText('Pending')).toBeInTheDocument();
    const stages = screen.getByRole('heading', { name: 'Simulation stages' }).parentElement!;
    expect(within(stages).getByText('Initial citizen testing').closest('li')).toHaveAttribute('aria-current', 'step');
    expect(screen.getAllByText('Round 1 of up to 3')[0]).toBeInTheDocument();
  });

  it('uses an indeterminate bar when the backend reports no fraction, never an invented percentage', () => {
    renderScreen({ live: true, run: undefined, events: [] });
    const bar = screen.getByRole('progressbar', { name: 'Simulation progress' });
    expect(bar).not.toHaveAttribute('aria-valuenow');
    expect(screen.getByText('Preparing simulation')).toBeInTheDocument();
  });

  it('moves to round 2 after round 1 is saved, with the statistical estimate done', () => {
    const people = citizens();
    const run = runOf(people, { status: 'running', rounds: 1, populationImpact: IMPACT });
    renderScreen({ live: true, run, events: [] });
    expect(screen.getAllByText('Round 2 of up to 3')[0]).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Statistical modelling' })).getByText('Complete')).toBeInTheDocument();
    expect(screen.getByText(/Includes 2 AI-proposed edge cases from later rounds/)).toBeInTheDocument();
  });

  it('keeps the run going when the connection is lost, saying it is reconnecting, with no Stop', () => {
    const run = runOf(citizens(), { status: 'running', rounds: 1 });
    renderScreen({ live: true, run, events: [CONNECTION_LOST], onStop: vi.fn() });
    expect(screen.getByText('Reconnecting')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/does not start another run/);
    expect(screen.queryByRole('button', { name: 'Stop simulation' })).not.toBeInTheDocument();
  });

  it('asks before stopping and holds the question busy while the stop is on its way', async () => {
    const onStop = vi.fn();
    const run = runOf(citizens(), { status: 'running', rounds: 1 });
    const { rerender } = renderScreen({ live: true, run, events: [], onStop });
    await userEvent.click(screen.getByRole('button', { name: 'Stop simulation' }));
    const question = screen.getByRole('group', { name: 'Stop the simulation?' });
    expect(onStop).not.toHaveBeenCalled();
    await userEvent.click(within(question).getByRole('button', { name: 'Stop simulation' }));
    expect(onStop).toHaveBeenCalledTimes(1);
    rerender(<TestRunScreen events={[]} live run={run} citizens={citizens()} model={MODEL} onStop={onStop} stopping />);
    expect(within(screen.getByRole('group', { name: 'Stop the simulation?' })).getByRole('button', { name: 'Stop simulation' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('folds the execution details away until asked, then shows the run, population, and models', async () => {
    const people = citizens();
    const run = runOf(people, { status: 'running', rounds: 1 });
    renderScreen({ live: true, run, events: [] });
    const toggle = screen.getByRole('button', { name: 'Execution details' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('run-1')).toBeVisible();
    expect(screen.getByText('Sabah and Sarawak')).toBeVisible();
    expect(screen.getByText('Amazon Nova 2 Lite, Claude Sonnet 4.6')).toBeVisible();
    expect(screen.queryByText(/USD|Current run cost/)).not.toBeInTheDocument();
  });
});

describe('TestRunScreen once the simulation has finished', () => {
  it('leads with the executive summary and the critical findings, then opens on the Overview tab', () => {
    const people = citizens();
    // Counted as every step counts them: the issues version 1's test saw, including one a later version has fixed,
    // and not one that only version 2's retest found.
    const fixedLater: Issue = { ...issueOf('CZ-003', []), status: 'fixed', history: [{ version: 1, status: 'new' }, { version: 2, status: 'fixed' }] };
    const foundLater: Issue = { ...issueOf('CZ-004', []), firstSeenVersion: 2, history: [{ version: 2, status: 'new' }] };
    const issues = [issueOf('CZ-001', [people[0]!.id]), issueOf('CZ-002', [], 'judgement'), fixedLater, foundLater];
    renderScreen({ issues, run: runOf(people, { populationImpact: IMPACT }), onSeeIssues: vi.fn() });
    expect(screen.getByRole('heading', { level: 2, name: '3 potential issues found in version 1' })).toBeInTheDocument();
    expect(screen.getByText('3 critical findings require attention.')).toBeInTheDocument();
    expect(screen.getByText('1 fixed since in a later version.')).toBeInTheDocument();
    expect(screen.getByText('Simulation completed')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tab')).toHaveLength(5);
    expect(screen.getAllByRole('button', { name: 'Review issues' }).length).toBeGreaterThan(0);
  });

  it('labels the population figures as a modelled estimate in conditional words, and never says "From data"', () => {
    renderScreen({ run: runOf(citizens(), { populationImpact: IMPACT }) });
    expect(screen.getByText('Of 1,000 households in Sabah and Sarawak · DOSM 2024')).toBeInTheDocument();
    expect(screen.getAllByText('Modelled estimate').length).toBeGreaterThan(0);
    expect(screen.getByText('An estimated 150 households (15.0%) could face barriers under the current simulation assumptions.')).toBeInTheDocument();
    expect(screen.queryByText('From data')).not.toBeInTheDocument();
  });

  it('ranks the affected groups by blocked share, leaves out empty groups and never adds them up', () => {
    renderScreen({ run: runOf(citizens(), { populationImpact: IMPACT }) });
    const heading = screen.getByRole('heading', { name: 'Most affected groups' });
    const list = within(heading.closest('section')!).getAllByRole('listitem').map((item) => item.textContent);
    expect(list[0]).toMatch(/^No internet access.*60\.0% could face barriers/);
    expect(list[1]).toMatch(/^Seniors \(60\+\)/);
    expect(list).toHaveLength(2);
    expect(screen.getByText('Groups overlap, so their figures are not added together.')).toBeInTheDocument();
  });

  it('shows simulated outcomes as a count of scenarios when there is no population estimate', () => {
    renderScreen();
    expect(screen.getByRole('heading', { name: 'Outcomes across simulated citizens' })).toBeInTheDocument();
    expect(screen.getByText(/A count of scenarios, not a population estimate/)).toBeInTheDocument();
  });

  it('counts coverage against testable scenarios only and discloses what was not modelled', () => {
    renderScreen();
    // Tested counts every scenario with a citizen; those whose citizens all came out Unclear are named, so this agrees
    // with the Scenario coverage tab's 'Tested, clear outcome' figure.
    expect(screen.getByText('12 of 15 testable scenarios tested, 1 with only Unclear outcomes')).toBeInTheDocument();
    expect(screen.getByText('5 scenarios cannot be measured with the available data')).toBeInTheDocument();
    expect(screen.getByText(/Clause 2: Recipients must be citizens living in the state\./)).toBeInTheDocument();
    expect(screen.queryByText(/Citizenship and place of residence cannot be written as checkable rules/)).not.toBeInTheDocument();
  });

  it('opens the methodology on the Population impact tab, with a sortable group table', async () => {
    renderScreen({ run: runOf(citizens(), { populationImpact: IMPACT }) });
    await userEvent.click(screen.getByRole('button', { name: 'View methodology' }));
    expect(screen.getByRole('tab', { name: 'Population impact' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Methodology and denominators' })).toBeInTheDocument();
    expect(screen.getByText(/No confidence intervals are shown/)).toBeInTheDocument();
    const table = screen.getByRole('columnheader', { name: /Population group/ }).closest('table')!;
    const firstGroup = () => within(table).getAllByRole('rowheader')[0]!.textContent;
    expect(firstGroup()).toBe('No internet access');
    await userEvent.click(screen.getByRole('button', { name: 'Sort by Population group' }));
    expect(firstGroup()).toBe('No internet access');
    await userEvent.click(screen.getByRole('button', { name: 'Sort by Population group' }));
    expect(firstGroup()).toBe('Seniors (60+)');
    expect(screen.getByRole('heading', { name: 'Geographic analysis' })).toBeInTheDocument();
  });

  it('moves between tabs with the arrow keys', async () => {
    renderScreen();
    screen.getByRole('tab', { name: 'Overview' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Population impact' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Population impact' })).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Run details' })).toHaveAttribute('aria-selected', 'true');
  });

  it('says in the drawer that a simulated story is written by AI and may be wrong, and not for other citizens', async () => {
    const people = citizens();
    const run = runOf(people);
    const simulation = { practicalBarriers: ['No phone signal at home'], clauseIds: [], flag: 'procedural_barrier' as const };
    const [first, ...others] = run.journeys;
    renderScreen({ run: { ...run, journeys: [{ ...first!, simulation }, ...others] } });
    await userEvent.click(screen.getByRole('tab', { name: /Citizen journeys/ }));
    const nameOf = (id: string) => people.find((citizen) => citizen.id === id)!.name;
    await userEvent.click(screen.getByRole('button', { name: `View ${nameOf(first!.citizenId)}` }));
    expect(within(screen.getByRole('dialog')).getByText(aiNoticeWords.simulation)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: `View ${nameOf(others[0]!.citizenId)}` }));
    expect(within(screen.getByRole('dialog')).queryByText(aiNoticeWords.simulation)).not.toBeInTheDocument();
  });

  it('lists synthetic citizens with search and filters, and opens one in a side drawer with its related issue', async () => {
    const people = citizens();
    const onOpenIssue = vi.fn();
    const run = runOf(people);
    const blocked = run.journeys.find((journey) => journey.outcome === 'blocked')!;
    renderScreen({ run, issues: [issueOf('CZ-001', [blocked.citizenId])], onOpenIssue });
    await userEvent.click(screen.getByRole('tab', { name: /Citizen journeys/ }));
    expect(screen.getAllByText('Simulated scenario').length).toBeGreaterThan(0);
    await userEvent.selectOptions(screen.getByLabelText('Outcome'), 'blocked');
    const blockedRows = screen.getAllByRole('button', { name: /^View / });
    expect(blockedRows.length).toBe(run.journeys.filter((journey) => journey.outcome === 'blocked').length);
    await userEvent.type(screen.getByLabelText('Search citizens'), 'no such person');
    expect(screen.getByText('No citizens match these filters.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    const name = people.find((citizen) => citizen.id === blocked.citizenId)!.name;
    const view = screen.getByRole('button', { name: `View ${name}` });
    await userEvent.click(view);
    const drawer = screen.getByRole('dialog', { name: name });
    expect(within(drawer).getByText('Synthetic citizen')).toBeInTheDocument();
    expect(within(drawer).getByRole('heading', { name: 'Blocking clause' })).toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole('button', { name: 'View source passage' }));
    expect(within(drawer).getByRole('blockquote')).toBeInTheDocument();
    expect(within(drawer).getByText(/despite meeting the eligibility conditions as modelled/)).toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole('button', { name: 'View related issue CZ-001' }));
    expect(onOpenIssue).toHaveBeenCalledWith('CZ-001');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(view).toHaveFocus();
  });

  it('shows a policy-aware scenario matrix from the run’s own dimensions, with exclusive statuses', async () => {
    renderScreen();
    await userEvent.click(screen.getByRole('tab', { name: 'Scenario coverage' }));
    const summary = screen.getByLabelText('Scenario coverage summary');
    expect(within(summary).getByText('of 15 testable')).toBeInTheDocument();
    expect(within(summary).getByText('Insufficient data')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Scenario matrix' })).toBeInTheDocument();
    expect(screen.getByLabelText('Rows')).toHaveDisplayValue('Household income');
    expect(screen.getByLabelText('Columns')).toHaveDisplayValue('App access');
    expect(screen.getByText('Cannot use the app · Cannot reach a counter')).toBeInTheDocument();
  });

  it('puts run metadata, the run’s own AI calls, and the limitations in Run details', async () => {
    renderScreen();
    await userEvent.click(screen.getByRole('tab', { name: 'Run details' }));
    expect(screen.getByText('run-1')).toBeInTheDocument();
    const log = screen.getByRole('region', { name: 'Execution log' });
    expect(within(log).getByText('Citizen journeys simulated')).toBeInTheDocument();
    expect(within(log).getByText('Edge cases proposed')).toBeInTheDocument();
    expect(within(log).queryByText('policy reading')).not.toBeInTheDocument();
    expect(screen.queryByText(/USD|^Cost$/)).not.toBeInTheDocument();
    expect(screen.getByText(/All citizens are synthetic scenarios/)).toBeInTheDocument();
    expect(screen.getByText('Round 3').closest('li')).toHaveTextContent('Not required');
  });

  it('explains a run stopped by the budget, keeps its results, and offers Resume', async () => {
    const onResume = vi.fn();
    const run = runOf(citizens(), { status: 'incomplete', rounds: 1, stoppedRound: 2, stopReason: 'Cost limit reached' });
    renderScreen({ run, events: [], onResume });
    expect(screen.getByRole('alert')).toHaveTextContent('The simulation stopped before it finished.');
    expect(screen.getByRole('alert')).not.toHaveTextContent(/budget|cost limit|AI/i);
    expect(screen.getByText(/Results from 1 completed round are kept below/)).toBeInTheDocument();
    expect(screen.getByText('Partially completed')).toBeInTheDocument();
    expect(screen.queryByText(/No potential issues identified/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Testing stopped before it finished" })).toBeInTheDocument();
    expect(screen.getByText(/Resume the run before relying on these results/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(onResume).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('tab', { name: 'Run details' }));
    expect(screen.getByText('Round 2').closest('li')).toHaveTextContent('Stopped');
    expect(screen.getByText('Round 3').closest('li')).toHaveTextContent('Not run');
  });

  it('shows a failed job that saved no run with its reason and Resume', () => {
    renderScreen({ run: undefined, live: true, events: [{ type: 'failed', kind: 'unknown', message: 'The run could not start.' }] });
    expect(screen.getByRole('alert')).toHaveTextContent('The run could not start.');
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  });

  it('says what to do before any run, and what unlocks a locked step', () => {
    const { unmount } = renderScreen({ run: undefined, onOpenPopulation: vi.fn() });
    expect(screen.getByText('Go to Population and press Start simulation.')).toBeInTheDocument();
    unmount();
    renderScreen({ locked: true });
    expect(screen.getByText('Choose who to test to unlock.')).toBeInTheDocument();
  });
});
