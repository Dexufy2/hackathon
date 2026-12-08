import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Outlet, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Citizen, DataPack, ProjectResponse as Project, Result, StateData } from '@civic/core';
import type { ProjectOutletContext } from '@domain/projects';
import { checkPrivateColumns, choosePublicStates, getDataPack, mapPrivateColumns, uploadPopulationCsv } from '@services/populationApi';
import { startTestRun } from '@services/runApi';
import { PopulationRoute } from './PopulationRoute';

// Every service is mocked: these tests never reach the API, so no test run starts and no AI credit is spent.
vi.mock('@services/populationApi', () => ({
  choosePublicStates: vi.fn(), uploadPopulationCsv: vi.fn(), checkPrivateColumns: vi.fn(), mapPrivateColumns: vi.fn(), getDataPack: vi.fn(),
}));
vi.mock('@services/runApi', () => ({ startTestRun: vi.fn(), getRun: vi.fn(), startDiscovery: vi.fn() }));

const AT = '2026-12-06T09:00:00.000Z';
const SAVED_LIST = { mode: 'private', fileName: 'households.csv', rowCount: 1240, mapping: { pendapatan: 'householdIncome' } } as const;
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
    project: opened, reload, setStatusLine: vi.fn(),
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
  it('starts from the saved places, shows their profile, and leaves the top bar on the policy check\'s name', async () => {
    const { context } = openPopulation(project({ population: { mode: 'public', states: ['SWK'] } }));
    expect(screen.getByRole('button', { name: 'Sarawak' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('checkbox', { name: 'Sarawak' })).toBeChecked();
    const share = await screen.findByText('Households earning under RM4,670 a month');
    expect(share.closest('[data-figure]')).toHaveTextContent('About 46% to 47%');
    expect(share.closest('[data-figure]')).toHaveTextContent('301,898 to 308,461 households');
    expect(screen.getByText('Households').closest('[data-figure]')).toHaveTextContent('656,300');
    expect(context.setStatusLine).toHaveBeenCalledWith(null);
  });

  it('saves the chosen places, starts the run, reloads the project, then opens Test', async () => {
    const { reload } = openPopulation(project());
    await userEvent.click(screen.getByRole('button', { name: 'East Malaysia' }));
    await userEvent.click(screen.getByRole('button', { name: 'Start simulation' }));

    expect(await screen.findByText('Test screen for job-1')).toBeInTheDocument();
    expect(choosePublicStates).toHaveBeenCalledWith('p1', ['SBH', 'SWK', 'LBN']);
    expect(startTestRun).toHaveBeenCalledWith('p1');
    const order = [vi.mocked(choosePublicStates), vi.mocked(startTestRun), reload].map((mock) => mock.mock.invocationCallOrder[0]);
    expect(order).toEqual([...order].sort((a, b) => (a ?? 0) - (b ?? 0)));
  });

  it('says plainly when the run can\'t start, never the usage limit behind it, stays on Population, and reloads the places it saved', async () => {
    vi.mocked(startTestRun).mockResolvedValue({ ok: false, error: 'An AI usage limit has been reached. Try a smaller request if possible, or contact your Civic Zero administrator.' });
    const { reload } = openPopulation(project({ population: { mode: 'public', states: ['SWK'] } }));
    await userEvent.click(screen.getByRole('button', { name: 'Start simulation' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("The simulation can't start right now. Try again later, or contact your Civic Zero administrator.");
    expect(alert).not.toHaveTextContent(/usage limit|AI/);
    expect(choosePublicStates).toHaveBeenCalledWith('p1', ['SWK']);
    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(screen.queryByText(/Test screen/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start simulation' })).toBeEnabled();
  });

  it('starts no run when the chosen places can\'t be saved, and shows why', async () => {
    vi.mocked(choosePublicStates).mockResolvedValue({ ok: false, error: 'Choose at least one state.' });
    const { reload } = openPopulation(project({ population: { mode: 'public', states: ['SWK'] } }));
    await userEvent.click(screen.getByRole('button', { name: 'Start simulation' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Choose at least one state.');
    expect(startTestRun).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('asks first when the project already has test citizens from a run', async () => {
    const citizen: Citizen = { id: 'CZ-1', name: 'Aminah', story: '', facts: [], origin: 'pairwise', round: 1, createdInVersion: 1 };
    openPopulation(project({ population: { mode: 'public', states: ['SWK'] }, suite: [citizen] }));
    await userEvent.click(screen.getByRole('button', { name: 'Start simulation' }));
    expect(startTestRun).not.toHaveBeenCalled();
    const question = screen.getByRole('group', { name: 'This replaces the test citizens from the last run.' });
    await userEvent.click(within(question).getByRole('button', { name: 'Start simulation' }));
    expect(await screen.findByText('Test screen for job-1')).toBeInTheDocument();
  });

  it('tests the organisation\'s own list: upload, check without saving, use, then start without saving places', async () => {
    vi.mocked(uploadPopulationCsv).mockResolvedValue({
      ok: true, data: { headers: ['Nama', 'Pendapatan'], guessedMapping: { Pendapatan: 'householdIncome' }, preview: [['Aminah', '3900']] },
    });
    const summary = { rowCount: 1240, accepted: 1228, rejected: [{ row: 14, reason: 'Household income is blank.' }], missingByColumn: {} };
    vi.mocked(checkPrivateColumns).mockResolvedValue({ ok: true, data: summary });
    vi.mocked(mapPrivateColumns).mockResolvedValue({ ok: true, data: summary });
    const { reload } = openPopulation(project());

    await userEvent.click(screen.getByRole('radio', { name: /Upload custom population/ }));
    const file = new File(['Nama,Pendapatan\nAminah,3900'], 'households.csv', { type: 'text/csv' });
    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);

    expect(uploadPopulationCsv).toHaveBeenCalledWith('p1', file);
    expect(await screen.findByText("1,240 rows. 1 row can't be used")).toBeInTheDocument();
    expect(checkPrivateColumns).toHaveBeenLastCalledWith('p1', { Pendapatan: 'householdIncome' });
    expect(mapPrivateColumns).not.toHaveBeenCalled();
    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(screen.getByRole('button', { name: 'Start simulation' })).toHaveAccessibleDescription('Press Use this list first.');

    await userEvent.click(screen.getByRole('button', { name: 'Use this list' }));
    expect(await screen.findByText('This list is in use.')).toBeInTheDocument();
    expect(mapPrivateColumns).toHaveBeenCalledExactlyOnceWith('p1', { Pendapatan: 'householdIncome' });
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));

    await userEvent.click(screen.getByRole('button', { name: 'Start simulation' }));
    expect(await screen.findByText('Test screen for job-1')).toBeInTheDocument();
    expect(choosePublicStates).not.toHaveBeenCalled();
  });

  it('checks a list saved on an earlier visit again on arrival, saving nothing, and only then says it is in use', async () => {
    vi.mocked(checkPrivateColumns).mockResolvedValue({ ok: true, data: { rowCount: 1240, accepted: 1240, rejected: [], missingByColumn: {} } });
    openPopulation(project({ population: SAVED_LIST }));
    expect(screen.getByRole('radio', { name: /Upload custom population/ })).toBeChecked();
    expect(screen.getByText('Checking 1,240 rows')).toBeInTheDocument();
    expect(screen.queryByText('This list is in use.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start simulation' })).toHaveAccessibleDescription('Wait for the check to finish.');

    expect(await screen.findByText('1,240 rows. All of them can be used')).toBeInTheDocument();
    expect(screen.getByText('This list is in use.')).toBeInTheDocument();
    expect(checkPrivateColumns).toHaveBeenCalledWith('p1', { pendapatan: 'householdIncome' });
    expect(mapPrivateColumns).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start simulation' })).toBeEnabled();
  });

  it('never calls a saved list with no usable rows in use, and holds Start simulation back', async () => {
    vi.mocked(checkPrivateColumns).mockResolvedValue({
      ok: true, data: { rowCount: 2, accepted: 0, rejected: [{ row: 1, reason: 'Household income is blank.' }, { row: 2, reason: 'Household income is blank.' }], missingByColumn: {} },
    });
    openPopulation(project({ population: SAVED_LIST }));

    expect(await screen.findByText("2 rows. 2 rows can't be used")).toBeInTheDocument();
    expect(screen.queryByText('This list is in use.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use this list' })).toHaveAccessibleDescription('None of these rows can be used. Check what each column holds.');
    expect(screen.getByRole('button', { name: 'Start simulation' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Start simulation' })).toHaveAccessibleDescription('None of these rows can be used. Check what each column holds.');
  });

  it('keeps a saved list\'s column on show when it is set to Not used', async () => {
    vi.mocked(checkPrivateColumns).mockResolvedValue({ ok: true, data: { rowCount: 1240, accepted: 1240, rejected: [], missingByColumn: {} } });
    openPopulation(project({ population: SAVED_LIST }));
    await screen.findByText('This list is in use.');

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'What it holds: pendapatan' }), 'Not used');
    expect(screen.getByRole('combobox', { name: 'What it holds: pendapatan' })).toHaveDisplayValue('Not used');
    expect(screen.queryByText('This list is in use.')).not.toBeInTheDocument();
    expect(screen.getAllByText('Pick the column that holds household income.').length).toBeGreaterThan(0);

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'What it holds: pendapatan' }), 'Household income');
    expect(await screen.findByText('1,240 rows. All of them can be used')).toBeInTheDocument();
    expect(screen.queryByText('This list is in use.')).not.toBeInTheDocument();
    expect(mapPrivateColumns).not.toHaveBeenCalled();
  });

  it('replaces a list from the new file: a failed upload keeps the old list, a good one shows the new file', async () => {
    vi.mocked(checkPrivateColumns).mockResolvedValue({ ok: true, data: { rowCount: 1240, accepted: 1240, rejected: [], missingByColumn: {} } });
    vi.mocked(uploadPopulationCsv).mockResolvedValueOnce({ ok: false, error: 'This file is too large. The limit is 5 MB.' });
    const { reload } = openPopulation(project({ population: SAVED_LIST }));
    await screen.findByText('This list is in use.');
    const input = () => document.querySelector('input[type="file"]') as HTMLInputElement;
    const replaceWith = async (file: File) => {
      await userEvent.upload(input(), file);
      await userEvent.click(within(screen.getByRole('group', { name: 'Replace households.csv?' })).getByRole('button', { name: 'Replace the list' }));
    };

    await replaceWith(new File(['x'], 'huge.csv', { type: 'text/csv' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This file is too large. The limit is 5 MB.');
    expect(screen.getByText('households.csv')).toBeInTheDocument();
    expect(screen.getByText('This list is in use.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'What it holds: pendapatan' })).toBeEnabled();
    expect(reload).not.toHaveBeenCalled();

    vi.mocked(uploadPopulationCsv).mockResolvedValueOnce({ ok: true, data: { headers: ['Gaji'], guessedMapping: { Gaji: 'householdIncome' }, preview: [['3000']] } });
    await replaceWith(new File(['Gaji\n3000'], 'second.csv', { type: 'text/csv' }));
    expect(await screen.findByText('second.csv')).toBeInTheDocument();
    expect(screen.queryByText('households.csv')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace the list' })).toHaveFocus();
    expect(screen.queryByText('This list is in use.')).not.toBeInTheDocument();
    await waitFor(() => expect(checkPrivateColumns).toHaveBeenLastCalledWith('p1', { Gaji: 'householdIncome' }));
    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(mapPrivateColumns).not.toHaveBeenCalled();
  });

  it('keeps the list loaded when the officer switches to public data, no longer in use', async () => {
    vi.mocked(checkPrivateColumns).mockResolvedValue({ ok: true, data: { rowCount: 1240, accepted: 1240, rejected: [], missingByColumn: {} } });
    openPopulation(project({ population: SAVED_LIST }));
    await screen.findByText('This list is in use.');

    await userEvent.click(screen.getByRole('radio', { name: /Official DOSM data/ }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Switch to official DOSM data?' })).getByRole('button', { name: 'Switch to official DOSM data' }));
    expect(screen.getByRole('radio', { name: /Official DOSM data/ })).toHaveFocus();
    await userEvent.click(screen.getByRole('radio', { name: /Upload custom population/ }));

    expect(screen.getByText('households.csv')).toBeInTheDocument();
    expect(screen.queryByText('This list is in use.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start simulation' })).toHaveAccessibleDescription('Press Use this list first.');
  });

  it('shows the locked line, and reads no figures, until the reading is confirmed', async () => {
    openPopulation(project({ versions: [] }), { population: 'locked' });
    expect(screen.getByText('Confirm the reading to unlock.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to Prepare' }));
    expect(await screen.findByText('Prepare screen')).toBeInTheDocument();
    expect(getDataPack).not.toHaveBeenCalled();
  });
});
