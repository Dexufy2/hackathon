import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Outlet, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Citizen, DataPack, Project, Result, StateData } from '@civic/core';
import type { ProjectOutletContext } from '@domain/projects';
import { choosePublicStates, getDataPack, mapPrivateColumns, uploadPopulationCsv } from '@services/populationApi';
import { startTestRun } from '@services/runApi';
import { PopulationRoute } from './PopulationRoute';

// Every service is mocked: these tests never reach the API, so no test run starts and no AI credit is spent.
vi.mock('@services/populationApi', () => ({
  choosePublicStates: vi.fn(), uploadPopulationCsv: vi.fn(), mapPrivateColumns: vi.fn(), getDataPack: vi.fn(),
}));
vi.mock('@services/runApi', () => ({ startTestRun: vi.fn(), getRun: vi.fn(), startDiscovery: vi.fn() }));

const AT = '2026-12-06T09:00:00.000Z';
const fetchGuard = vi.fn(() => Promise.reject(new Error('Tests never reach the network.')));

/** Sarawak in the data pack: 656,300 households and income bins rising by RM100 a step. */
const SARAWAK: StateData = {
  code: 'SWK', name: 'Sarawak', region: 'east', incomeYear: 2024,
  incomePercentiles: Array.from({ length: 100 }, (_, index) => ({ p: index + 1, min: index * 100, max: index === 99 ? null : (index + 1) * 100 })),
  households: { year: 2024, count: 656300 }, internetAccessPct: { year: 2025, value: 91.7 },
  sources: ['https://open.dosm.gov.my/data-catalogue/hh_profile_state (2024)'],
};

/** A project with a confirmed reading that caps household income under RM4,670, changed by the given fields. */
function project(fields: Partial<Project> = {}): Project {
  const rule = { id: 'r1', clauseId: 'c3', quote: '', source: 'document', kind: 'eligibility', category: 'a', conditions: [{ field: 'householdIncome', op: '<', value: 4670 }] };
  return {
    id: 'p1', name: 'SKAS 2026', createdAt: AT, isExample: false, suite: [], runs: [], issues: [], retests: [], aiLog: [], approvals: [],
    versions: [{ number: 1, confirmedAt: AT, editedClauseIds: [], model: { rules: [rule] } as unknown as Project['versions'][number]['model'] }],
    ...fields,
  };
}

/** The Test step's stand-in: says it opened, with the job id it was handed. */
function TestStandIn() {
  const { state } = useLocation();
  return <p>Test screen for {(state as { jobId?: string } | null)?.jobId}</p>;
}

/** Opens Population for a project inside a stand-in shell that hands down the outlet context. */
function openPopulation(opened: Project, steps: Partial<ProjectOutletContext['steps']> = {}) {
  const reload = vi.fn(async (): Promise<Result<Project>> => ({ ok: true, data: opened }));
  const context: ProjectOutletContext = {
    project: opened, reload, setStatusLine: vi.fn(), setRunCostUsd: vi.fn(),
    steps: { prepare: 'done', population: 'current', test: 'locked', issues: 'locked', refine: 'locked', retest: 'locked', report: 'locked', ...steps },
  };
  const router = createMemoryRouter([{
    path: '/projects/:id',
    element: <Outlet context={context} />,
    children: [
      { path: 'population', element: <PopulationRoute /> },
      { path: 'test', element: <TestStandIn /> },
      { path: 'prepare', element: <p>Prepare screen</p> },
    ],
  }], { initialEntries: ['/projects/p1/population'] });
  render(<RouterProvider router={router} />);
  return { context, reload };
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchGuard);
  vi.mocked(getDataPack).mockResolvedValue({ ok: true, data: { builtAt: AT, national: {} as DataPack['national'], states: [SARAWAK] } });
  vi.mocked(choosePublicStates).mockResolvedValue({ ok: true, data: { incomeLimit: { op: '<', value: 4670 }, states: [] } });
  vi.mocked(startTestRun).mockResolvedValue({ ok: true, data: { jobId: 'job-1' } });
});

afterEach(() => {
  expect(fetchGuard).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('PopulationRoute', () => {
  it('starts from the saved places, shows their figures, and sets the top bar line', async () => {
    const { context } = openPopulation(project({ population: { mode: 'public', states: ['SWK'] } }));
    expect(screen.getByRole('button', { name: 'Sarawak' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('About 5 in 10 households here earn under RM4,670 a month')).toBeInTheDocument();
    expect(screen.getByText('656,300 households')).toBeInTheDocument();
    expect(context.setStatusLine).toHaveBeenCalledWith('Choose who to test');
  });

  it('saves the chosen places, starts the run, reloads the project, then opens Test', async () => {
    const { reload } = openPopulation(project());
    await userEvent.click(screen.getByRole('button', { name: 'East' }));
    await userEvent.click(screen.getByRole('button', { name: 'Start testing' }));

    expect(await screen.findByText('Test screen for job-1')).toBeInTheDocument();
    expect(choosePublicStates).toHaveBeenCalledWith('p1', ['LBN', 'SBH', 'SWK']);
    expect(startTestRun).toHaveBeenCalledWith('p1');
    const order = [vi.mocked(choosePublicStates), vi.mocked(startTestRun), reload].map((mock) => mock.mock.invocationCallOrder[0]);
    expect(order).toEqual([...order].sort((a, b) => (a ?? 0) - (b ?? 0)));
  });

  it('shows the server\'s words when the run can\'t start, and stays on Population', async () => {
    vi.mocked(startTestRun).mockResolvedValue({ ok: false, error: 'The AI budget is used up: USD 1.00 of USD 1.00 spent. Raise the limit to test again.' });
    const { reload } = openPopulation(project({ population: { mode: 'public', states: ['SWK'] } }));
    await userEvent.click(screen.getByRole('button', { name: 'Start testing' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The AI budget is used up: USD 1.00 of USD 1.00 spent. Raise the limit to test again.');
    expect(reload).not.toHaveBeenCalled();
    expect(screen.queryByText(/Test screen/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start testing' })).toBeEnabled();
  });

  it('starts no run when the chosen places can\'t be saved, and shows why', async () => {
    vi.mocked(choosePublicStates).mockResolvedValue({ ok: false, error: 'Choose at least one state.' });
    const { reload } = openPopulation(project({ population: { mode: 'public', states: ['SWK'] } }));
    await userEvent.click(screen.getByRole('button', { name: 'Start testing' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Choose at least one state.');
    expect(startTestRun).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('asks first when the project already has test citizens from a run', async () => {
    const citizen: Citizen = { id: 'CZ-1', name: 'Aminah', story: '', facts: [], origin: 'pairwise', round: 1, createdInVersion: 1 };
    openPopulation(project({ population: { mode: 'public', states: ['SWK'] }, suite: [citizen] }));
    await userEvent.click(screen.getByRole('button', { name: 'Start testing' }));
    expect(startTestRun).not.toHaveBeenCalled();
    const question = screen.getByRole('group', { name: 'This replaces the test citizens from the last run. Citizens you added stay.' });
    await userEvent.click(within(question).getByRole('button', { name: 'Start testing' }));
    expect(await screen.findByText('Test screen for job-1')).toBeInTheDocument();
  });

  it('tests the organisation\'s own list: upload, check, use, then start without saving places', async () => {
    vi.mocked(uploadPopulationCsv).mockResolvedValue({
      ok: true, data: { headers: ['Nama', 'Pendapatan'], guessedMapping: { Pendapatan: 'householdIncome' }, preview: [['Aminah', '3900']] },
    });
    vi.mocked(mapPrivateColumns).mockResolvedValue({ ok: true, data: { rowCount: 1240, accepted: 1228, rejected: [{ row: 14, reason: 'Household income is blank.' }], missingByColumn: {} } });
    const { reload } = openPopulation(project());

    await userEvent.click(screen.getByRole('radio', { name: /Our own list/ }));
    const file = new File(['Nama,Pendapatan\nAminah,3900'], 'households.csv', { type: 'text/csv' });
    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);

    expect(uploadPopulationCsv).toHaveBeenCalledWith('p1', file);
    expect(await screen.findByText("1,240 rows. 1 row can't be used")).toBeInTheDocument();
    expect(mapPrivateColumns).toHaveBeenLastCalledWith('p1', { Pendapatan: 'householdIncome' });
    expect(screen.getByRole('button', { name: 'Start testing' })).toHaveAccessibleDescription('Press Use this list first.');

    await userEvent.click(screen.getByRole('button', { name: 'Use this list' }));
    expect(await screen.findByText('This list is in use.')).toBeInTheDocument();
    await waitFor(() => expect(reload).toHaveBeenCalled());

    await userEvent.click(screen.getByRole('button', { name: 'Start testing' }));
    expect(await screen.findByText('Test screen for job-1')).toBeInTheDocument();
    expect(choosePublicStates).not.toHaveBeenCalled();
  });

  it('checks a list saved on an earlier visit again on arrival, and keeps it in use', async () => {
    vi.mocked(mapPrivateColumns).mockResolvedValue({ ok: true, data: { rowCount: 1240, accepted: 1240, rejected: [], missingByColumn: {} } });
    openPopulation(project({ population: { mode: 'private', fileName: 'households.csv', rowCount: 1240, mapping: { pendapatan: 'householdIncome' } } }));
    expect(screen.getByRole('radio', { name: /Our own list/ })).toBeChecked();
    expect(screen.getByText('Checking 1,240 rows')).toBeInTheDocument();
    expect(await screen.findByText('1,240 rows. All of them can be used')).toBeInTheDocument();
    expect(mapPrivateColumns).toHaveBeenCalledWith('p1', { pendapatan: 'householdIncome' });
    expect(screen.getByRole('button', { name: 'Start testing' })).toBeEnabled();
  });

  it('shows the locked line, and reads no figures, until the reading is confirmed', async () => {
    openPopulation(project({ versions: [] }), { population: 'locked' });
    expect(screen.getByText('Confirm the reading to unlock.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to Prepare' }));
    expect(await screen.findByText('Prepare screen')).toBeInTheDocument();
    expect(getDataPack).not.toHaveBeenCalled();
  });
});
