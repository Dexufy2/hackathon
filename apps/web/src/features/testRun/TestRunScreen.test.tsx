import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtureCitizens, fixtureModel, runJourney, type Citizen, type Issue, type Run } from '@civic/core';
import { motionQueries } from '@constants/theme';
import type { JobEvent } from '@domain/jobs';
import type { SituationCell } from '@domain/situation';
import { TestRunScreen } from './TestRunScreen';

// jsdom has no matchMedia, and the Situation Map's motion needs one when a cell changes (task-16d-report.md §8).
const realMatchMedia = window.matchMedia;

/** Makes window.matchMedia match only the given motion query. */
function stubMotion(mode: 'full' | 'reduced'): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query === motionQueries[mode],
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

const MODEL = fixtureModel(['app']);
const AUTH_EXPIRED = 'Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume.';
// The API's own words (apps/api/src/services/bedrockService.ts), saved as the run's stop reason when the budget runs out.
const BUDGET_USED_UP = 'The AI budget for this app is used up (USD 20.00). Raise CIVIC_SPEND_LIMIT_USD in .env to continue.';
const CONNECTION_LOST: JobEvent = {
  type: 'failed', kind: 'connection_lost', message: "Lost touch with the server, so this job stopped updating. Check that it's running, then reload the page.",
};

/** The seven fixture households, each given an age so the feed can say it. */
function citizens(): Citizen[] {
  return fixtureCitizens().map((citizen, index) => ({
    ...citizen,
    facts: [...citizen.facts, { key: 'age', value: 60 + index, source: 'assumed' }],
  }));
}

/** One of the aged fixture households, by id. */
function household(id: string): Citizen {
  const found = citizens().find((citizen) => citizen.id === id);
  if (!found) throw new Error(`No household ${id}`);
  return found;
}

/** One test issue with the given witness ids. */
function issueOf(id: string, witnessIds: string[]): Issue {
  return {
    id, key: `10:${id}`, kind: 'no_route', severity: 'critical', type: 'confirmed',
    title: `Issue ${id}`, clauseId: '10', witnessIds, firstSeenVersion: 1, status: 'new',
    history: [{ version: 1, status: 'new' }],
  };
}

/** A saved run of version 1 over the given citizens, with the counts the API keeps. */
function runOf(people: Citizen[], change: Partial<Run> = {}): Run {
  return {
    id: 'run-1', version: 1, status: 'done', rounds: 1, journeys: people.map((citizen) => runJourney(MODEL, 1, citizen)),
    coverage: { total: 52, covered: 46, noData: 5, uncovered: [] }, stopReason: 'All situations tested',
    startedAt: '2026-12-06T09:00:00.000Z', costUsd: 0.12, ...change,
  };
}

/** One round's progress event, as the API's run loop sends it. */
function progress(round: number, cells: SituationCell[], citizensTested = 38): JobEvent {
  return {
    type: 'progress',
    message: `Round ${round} done: ${citizensTested} citizens tested.`,
    data: { round, citizensTested, issues: { confirmed: 3, judgement: 1 }, coverage: { total: 52, covered: 46, noData: 5, uncovered: [] }, situationCells: cells },
  };
}

const blockedCell: SituationCell = { income: 'below', access: 'none', count: 2, worst: 'blocked', citizenIds: ['H3'] };

describe('TestRunScreen', () => {
  beforeEach(() => stubMotion('full'));
  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: realMatchMedia });
    vi.restoreAllMocks();
  });

  it('shows the sign-in message and Resume when a run is incomplete', () => {
    render(<TestRunScreen events={[{ type: 'failed', kind: 'auth_expired', message: 'Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume.' }]} />);
    expect(screen.getByText(/aws sso login --profile civic-zero/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeEnabled();
  });

  it('shows a run saved incomplete in one banner, with Resume and what Resume costs', async () => {
    const onResume = vi.fn();
    const people = citizens();
    render(<TestRunScreen events={[]} run={runOf(people, { status: 'incomplete', stopReason: AUTH_EXPIRED })} citizens={people} model={MODEL} onResume={onResume} />);
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_EXPIRED);
    expect(screen.getAllByText(/aws sso login/)).toHaveLength(1);
    const resume = screen.getByRole('button', { name: 'Resume' });
    expect(resume).toHaveAccessibleDescription('Resume runs the rest of the test as a new run. Uses AI · adds to Spent so far (USD).');
    await userEvent.click(resume);
    expect(onResume).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'See issues' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Test stopped in round 2 of 3' })).toBeInTheDocument();
  });

  it("shows a run the AI budget stopped in the API's own words, with Resume", () => {
    const people = citizens();
    render(<TestRunScreen events={[]} run={runOf(people, { status: 'incomplete', rounds: 2, stopReason: BUDGET_USED_UP })} citizens={people} model={MODEL} onResume={() => {}} />);
    expect(screen.getByRole('alert')).toHaveTextContent(BUDGET_USED_UP);
    expect(screen.getByRole('button', { name: 'Resume' })).toBeEnabled();
    expect(screen.getByRole('heading', { level: 2, name: 'Test stopped in round 3 of 3' })).toBeInTheDocument();
  });

  it("shows a refused Resume in the server's own words", () => {
    const people = citizens();
    const refusal = 'A test is already running. Wait for it to finish.';
    render(<TestRunScreen events={[]} run={runOf(people, { status: 'incomplete', stopReason: 'Cancelled' })} citizens={people} resumeError={refusal} />);
    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain(refusal);
  });

  it('goes by the saved run when a replayed round is behind it, so the counts never go backwards', () => {
    const people = citizens();
    render(<TestRunScreen events={[progress(1, [blockedCell], 10)]} live run={runOf(people, { status: 'running', rounds: 2 })} citizens={people} model={MODEL} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Round 3 of 3: looking for edge cases' })).toBeInTheDocument();
    expect(screen.getByText('7 simulated citizens (detailed journeys)')).toBeInTheDocument();
    expect(screen.queryByText('Round 1 done: 10 citizens tested.')).not.toBeInTheDocument();
  });

  it('keeps a run going when the connection is lost: no stop banner, no Resume, no Stop, and a line saying so', () => {
    const people = citizens();
    render(<TestRunScreen events={[progress(1, [blockedCell]), CONNECTION_LOST]} live run={runOf(people, { status: 'running' })} citizens={people} model={MODEL} onStop={() => {}} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Lost touch with the server');
    expect(screen.getByRole('heading', { level: 2, name: 'Round 2 of 3: looking for edge cases' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop test' })).not.toBeInTheDocument();
  });

  it('names the round being played and shows the counters from the latest round', () => {
    const people = citizens();
    render(
      <TestRunScreen
        events={[progress(1, [blockedCell])]}
        live
        run={runOf(people, { status: 'running', costUsd: 0.12 })}
        citizens={people}
        model={MODEL}
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Round 2 of 3: looking for edge cases' })).toBeInTheDocument();
    for (const line of ['46 of 52 situations tested', '5 with no data', '38 simulated citizens (detailed journeys)', 'Issues: 3 confirmed, 1 needs your judgement']) {
      expect(screen.getByText(line)).toBeInTheDocument();
    }
    expect(screen.getByText('Round 1 done: 38 citizens tested.')).toBeInTheDocument();
  });

  it('names the first round while it runs', () => {
    render(<TestRunScreen events={[]} live run={runOf([], { status: 'running', rounds: 0, journeys: [] })} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 of 3: checking every combination' })).toBeInTheDocument();
  });

  it('shows what the run spent in USD, matching the top bar currency', () => {
    const people = citizens();
    render(<TestRunScreen events={[]} run={runOf(people, { costUsd: 0.12 })} citizens={people} model={MODEL} />);
    const spent = screen.getByText('USD 0.12').closest('li');
    expect(spent).toHaveTextContent('This run USD 0.12');
    expect(spent).toHaveTextContent('Part of Spent so far in the top bar.');
    expect(screen.queryByText(/RM\s*0\.56/)).not.toBeInTheDocument();
  });

  it('writes one plain sentence per tested citizen, newest first, in the Activity Log tab', async () => {
    const user = userEvent.setup();
    const people = citizens();
    render(<TestRunScreen events={[]} run={runOf(people)} citizens={people} model={MODEL} />);
    await user.click(screen.getByRole('tab', { name: /Activity Log/ }));
    const feed = screen.getByRole('region', { name: 'Activity' });
    const lines = within(feed).getAllByRole('listitem').map((item) => item.textContent);
    expect(lines).toHaveLength(7);
    expect(lines[0]).toMatch(/^Siti, 66, Sarawak: /);
    expect(lines).toContain('Kong Ah Seng, 62, Sarawak: Blocked at clause 10.');
    expect(lines.at(-1)).toMatch(/^Faridah, 60, Sarawak: /);
  });

  it('keeps only the last 50 sentences in the Activity Log tab and previews recent ones on Overview', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 60 }, (_, index) => ({ ...household('H3'), id: `CZ-${index}`, name: `Person ${index}` }));
    render(<TestRunScreen events={[]} run={runOf(many)} citizens={many} model={MODEL} />);
    await user.click(screen.getByRole('button', { name: 'View full log' }));
    const lines = within(screen.getByRole('region', { name: 'Activity' })).getAllByRole('listitem');
    expect(lines).toHaveLength(50);
    expect(lines[0]).toHaveTextContent('Person 59');
    expect(lines.at(-1)).toHaveTextContent('Person 10');
  });

  it("lists a chosen situation's citizens, each with their outcome", async () => {
    const people = citizens();
    render(<TestRunScreen events={[]} run={runOf(people)} citizens={people} model={MODEL} />);
    expect(screen.getByText("Choose a situation on the map to see who's in it.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Under the income line, No app, no counter: 1 citizen, Blocked/ }));
    const chosen = screen.getByRole('region', { name: 'Under the income line · No app, no counter · 1 citizen' });
    expect(within(chosen).getByText('Kong Ah Seng')).toBeInTheDocument();
    expect(within(chosen).getByText('Blocked')).toBeInTheDocument();
  });

  it('renders focused StageLoader stages without below-the-fold map clutter while running', () => {
    const people = citizens();
    const simulatingEvent: JobEvent = {
      type: 'progress',
      message: 'Simulating 25 of 100 citizens…',
      data: { stage: 'simulating', completed: 25, total: 100 },
    };
    const { rerender } = render(
      <TestRunScreen
        events={[simulatingEvent]}
        live
        run={runOf([], { status: 'running', rounds: 0, journeys: [] })}
        citizens={people}
        model={MODEL}
        onStop={() => {}}
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 of 3: checking every combination' })).toBeInTheDocument();
    expect(screen.getByText('Simulating 25 of 100 citizens…')).toBeInTheDocument();
    expect(screen.getByText('25 / 100 citizens simulated')).toBeInTheDocument();
    expect(screen.getByText('23%')).toBeInTheDocument();
    expect(screen.getByText('Round 1 of 3 · OpenDOSM + Nova 2 Lite')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Situations tested' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop test' })).toBeInTheDocument();

    rerender(
      <TestRunScreen
        events={[
          simulatingEvent,
          { type: 'progress', message: 'Simulating 100 of 100 citizens…', data: { stage: 'simulating', completed: 100, total: 100 } },
        ]}
        live
        run={runOf([], { status: 'running', rounds: 0, journeys: [] })}
        citizens={people}
        model={MODEL}
        onStop={() => {}}
      />,
    );
    expect(screen.getByText('Evaluating 10,000 weighted households and reviewing unclear clauses')).toBeInTheDocument();
    expect(screen.getByText('62%')).toBeInTheDocument();

    rerender(
      <TestRunScreen
        events={[progress(1, [blockedCell])]}
        live
        run={runOf(people, { status: 'running' })}
        citizens={people}
        model={MODEL}
        onStop={() => {}}
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Round 2 of 3: looking for edge cases' })).toBeInTheDocument();
    expect(screen.getByText('Probing gaps — Round 2 of 3')).toBeInTheDocument();
    expect(screen.getByText(/^Siti, 66, Sarawak: /)).toBeInTheDocument();
    expect(screen.getByText('72%')).toBeInTheDocument();
  });

  it('asks before stopping, in the layout words, and holds the question while the stop is on its way', async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    const people = citizens();
    const shown = (stopping: boolean) => (
      <TestRunScreen events={[progress(1, [blockedCell])]} live run={runOf(people, { status: 'running' })} citizens={people} model={MODEL} onStop={onStop} stopping={stopping} />
    );
    const { rerender } = render(shown(false));
    await user.click(screen.getByRole('button', { name: 'Stop test' }));
    const question = screen.getByRole('group', { name: 'Stop the test?' });
    expect(question).toHaveAccessibleDescription('The 46 situations tested so far are kept, and you can resume later.');
    expect(within(question).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(within(question).getByRole('button', { name: 'Stop the test' }));
    expect(onStop).toHaveBeenCalledOnce();
    rerender(shown(true));
    expect(screen.getByRole('group', { name: 'Stop the test?' })).toBeInTheDocument();
  });

  it('says "1 situation" in the stop question when one is tested', async () => {
    const oneTested: JobEvent = {
      type: 'progress',
      message: 'Round 1 done: 1 citizen tested.',
      data: { round: 1, citizensTested: 1, issues: { confirmed: 0, judgement: 0 }, coverage: { total: 52, covered: 1, noData: 0, uncovered: [] }, situationCells: [blockedCell] },
    };
    render(<TestRunScreen events={[oneTested]} live run={runOf([], { status: 'running', rounds: 0, journeys: [] })} onStop={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Stop test' }));
    expect(screen.getByRole('group', { name: 'Stop the test?' })).toHaveAccessibleDescription('The 1 situation tested so far is kept, and you can resume later.');
  });

  it('offers See issues, and no Stop, once the test is done', async () => {
    const onSeeIssues = vi.fn();
    const people = citizens();
    render(<TestRunScreen events={[]} run={runOf(people)} citizens={people} model={MODEL} onSeeIssues={onSeeIssues} onStop={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Stop test' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
    expect(screen.getByText('Test finished. All situations tested.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Test finished' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'See issues' }));
    expect(onSeeIssues).toHaveBeenCalledOnce();
  });

  it('waits for the saved run before offering See issues when the job has just ended', () => {
    const people = citizens();
    render(<TestRunScreen events={[progress(1, [blockedCell]), { type: 'done', data: { runId: 'run-1' } }]} live run={runOf(people, { status: 'running' })} citizens={people} onStop={() => {}} />);
    expect(screen.queryByRole('button', { name: 'See issues' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop test' })).not.toBeInTheDocument();
  });

  it('shows every situation as not tested yet before any run', () => {
    render(<TestRunScreen events={[]} />);
    expect(screen.getAllByText('Not tested yet')).toHaveLength(12);
    expect(screen.getByText('Nothing tested yet. Go to Population and press Start simulation.')).toBeInTheDocument();
  });

  it('says what unlocks the step when it is locked', () => {
    render(<TestRunScreen events={[]} locked />);
    expect(screen.getByText('Choose who to test to unlock.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Situations tested' })).not.toBeInTheDocument();
  });

  it('renders PopulationImpactCard on Overview and CitizenBrowser in the All Citizens tab', async () => {
    const user = userEvent.setup();
    const people = citizens();
    const run = runOf(people, {
      populationImpact: {
        sampleSize: people.length,
        totalHouseholds: 500_000,
        statesIncluded: ['SWK'],
        dataYear: 2024,
        overall: {
          eligible: { pct: 60, households: 300_000, sampleCount: 4 },
          blocked: { pct: 40, households: 200_000, sampleCount: 3 },
          notCovered: { pct: 0, households: 0, sampleCount: 0 },
          unclear: { pct: 0, households: 0, sampleCount: 0 },
        },
        byState: [],
        vulnerableGroups: [],
      },
    });
    render(<TestRunScreen events={[]} run={run} citizens={people} model={MODEL} />);
    expect(screen.getByRole('region', { name: 'Weighted population impact' })).toBeInTheDocument();
    expect(screen.getByText('300,000 households')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'All tested citizens' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: `Inspect all ${people.length} citizens` }));
    expect(screen.getByRole('heading', { level: 2, name: `${people.length} simulated citizens (detailed journeys)` })).toBeInTheDocument();
    expect(screen.getByText('Each simulated citizen walks through every step of the policy, from DOSM-based profiles')).toBeInTheDocument();
    expect(screen.getByText(`Showing 1–${people.length} of ${people.length} citizens`)).toBeInTheDocument();
  });

  it('announces the verdict banner when a live test finishes without auto-redirecting, and opens Issues on click', async () => {
    const user = userEvent.setup();
    const onSeeIssues = vi.fn();
    const people = citizens();
    const issues = [issueOf('i-1', ['H1']), { ...issueOf('i-2', ['H2']), severity: 'medium' as const }];
    const { rerender } = render(
      <TestRunScreen events={[progress(1, [blockedCell])]} live run={runOf(people, { status: 'running' })} citizens={people} issues={issues} model={MODEL} onSeeIssues={onSeeIssues} />,
    );
    expect(screen.getByText(/^Siti, 66, Sarawak: /)).toBeInTheDocument();
    expect(screen.queryByText(/Version 1:/)).not.toBeInTheDocument();

    rerender(
      <TestRunScreen events={[progress(1, [blockedCell]), { type: 'done', data: { runId: 'run-1' } }]} live run={runOf(people, { status: 'done' })} citizens={people} issues={issues} model={MODEL} onSeeIssues={onSeeIssues} />,
    );
    expect(screen.getByText('Version 1: 2 issues found (1 critical).').closest('[role="status"]')).not.toBeNull();
    expect(onSeeIssues).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Review issues' }));
    expect(onSeeIssues).toHaveBeenCalledOnce();
  });

  it('shows the verdict on saved runs without announcing it, with microsim blocked share, none-critical, or Go to Report when clear', async () => {
    const user = userEvent.setup();
    const onOpenReport = vi.fn();
    const people = citizens();
    const { rerender } = render(
      <TestRunScreen
        events={[]}
        run={runOf(people, {
          status: 'done',
          populationImpact: {
            sampleSize: 10_000,
            method: 'statistical_microsimulation',
            totalHouseholds: 500_000,
            statesIncluded: ['SWK'],
            dataYear: 2024,
            overall: {
              eligible: { pct: 82, households: 410_000, sampleCount: 8200 },
              blocked: { pct: 18.2, households: 90_000, sampleCount: 1800 },
              notCovered: { pct: 0, households: 0, sampleCount: 0 },
              unclear: { pct: 0, households: 0, sampleCount: 0 },
            },
            byState: [],
            vulnerableGroups: [],
          },
        })}
        citizens={people}
        issues={[{ ...issueOf('i-1', ['H1']), severity: 'medium' }]}
        model={MODEL}
        onSeeIssues={vi.fn()}
        onOpenReport={onOpenReport}
      />,
    );
    expect(screen.getByText('Version 1: about 18% of households would be blocked. 1 issue found, none critical.').closest('[role="status"]')).toBeNull();
    expect(screen.getByText('Version 1: about 18% of households would be blocked. 1 issue found, none critical.')).toBeInTheDocument();
    expect(screen.getByText('Each box is an income level × how people can access the service.')).toBeInTheDocument();

    rerender(
      <TestRunScreen events={[]} run={runOf(people, { status: 'done' })} citizens={people} issues={[]} model={MODEL} onOpenReport={onOpenReport} />,
    );
    expect(screen.getByText('Version 1: No issues found in what we tested.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go to Report' }));
    expect(onOpenReport).toHaveBeenCalledOnce();
  });
});
