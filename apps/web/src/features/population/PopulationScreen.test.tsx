import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { DataPack, StateCode, StateData } from '@civic/core';
import type { MappingSummary } from '@domain/population';
import { PopulationScreen, type PopulationScreenProps } from './PopulationScreen';
import type { PolicyScope } from './policyScope';
import type { OwnListView, PlaceFigures, StartView } from './populationTypes';

const SRC = 'https://open.dosm.gov.my/data-catalogue';

/** One place in the data pack, with its household count and population. */
function place(code: StateCode, households: number, people: number): StateData {
  return {
    code, name: code, region: 'west', incomeYear: 2024,
    incomePercentiles: Array.from({ length: 100 }, (_, index) => ({ p: index + 1, min: index * 100, max: index === 99 ? null : (index + 1) * 100 })),
    households: { year: 2024, count: households }, internetAccessPct: { year: 2025, value: 95 },
    sources: [`${SRC}/hh_profile_state (2024)`, `${SRC}/hh_access_internet (2025)`],
    domains: {
      demographics: { year: 2023, source: `${SRC}/population_state`, totalPopulation: people, youthSharePct: 25, workingAgeSharePct: 66, seniorSharePct: 11, femaleSharePct: 48, citizenSharePct: 90 },
      poverty: { year: 2024, source: `${SRC}/hh_poverty_state`, absolutePct: 4, hardcorePct: 0.1, relativePct: 12 },
    },
  };
}

const PACK: DataPack = {
  builtAt: '2026-12-07T00:00:00.000Z',
  national: place('SGR', 8_000_000, 33_000_000) as unknown as DataPack['national'],
  states: [place('SGR', 2_073_199, 7_000_000), place('KUL', 600_000, 2_000_000), place('SWK', 656_300, 2_500_000), place('SBH', 806_300, 3_400_000)],
};
const READY: PlaceFigures = { status: 'ready', pack: PACK, incomeLimit: null, domains: ['income_poverty', 'demographics', 'digital'] };
const SARAWAK: PolicyScope = { kind: 'regional', places: ['SWK'], evidence: [{ clauseId: '2', excerpt: 'Recipients must live in Sarawak.' }] };

/** A finished quality check of 1,240 rows, the given number of them usable. */
function checked(accepted: number): OwnListView['check'] {
  const summary: MappingSummary = { rowCount: 1240, accepted, rejected: [], missingByColumn: {} };
  return { status: 'done', summary };
}

/** An own list with nothing loaded and spy handlers, changed by the given fields. */
function ownList(fields: Partial<OwnListView> = {}): OwnListView {
  return {
    fileName: null, columns: [], preview: null, mapping: {}, savedRows: null, uploading: null, uploadError: null,
    check: { status: 'idle' }, inUse: false, using: false, useError: null,
    onUpload: vi.fn(), onMappingChange: vi.fn(), onUseList: vi.fn(), onRecheck: vi.fn(), onSetAside: vi.fn(),
    ...fields,
  };
}

/** The screen's props on official data with three places chosen, changed by the given fields. */
function props(fields: Partial<PopulationScreenProps> = {}, start: Partial<StartView> = {}, places: Partial<PopulationScreenProps['places']> = {}): PopulationScreenProps {
  return {
    locked: false,
    onOpenPrepare: vi.fn(),
    mode: 'public',
    onModeChange: vi.fn(),
    places: { selected: ['SGR', 'KUL', 'SWK'], onChange: vi.fn(), onRetryFigures: vi.fn(), figures: READY, scope: null, ...places },
    ownList: ownList(),
    start: { busy: false, error: null, replacesSuite: false, onStart: vi.fn(), ...start },
    ...fields,
  };
}

const startButton = () => screen.getByRole('button', { name: 'Start simulation' });
const plan = () => screen.getByRole('region', { name: 'Simulation plan' });
const profile = () => screen.getByRole('region', { name: 'Population profile' });

describe('PopulationScreen', () => {
  it('shows only the line that unlocks it while the reading is not confirmed', async () => {
    const view = props({ locked: true });
    render(<PopulationScreen {...view} />);
    expect(screen.getByText('Confirm the reading to unlock.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start simulation' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to Prepare' }));
    expect(view.onOpenPrepare).toHaveBeenCalledOnce();
  });

  it('leads with who the test is for, and offers official DOSM data or a custom population', () => {
    render(<PopulationScreen {...props()} />);
    expect(screen.queryByText('Choose who will be affected by your policy.')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Official DOSM data/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Upload custom population/ })).not.toBeChecked();
  });

  describe('policy-based recommendation', () => {
    it('names the detected scope with its evidence, and selects it in one press', async () => {
      const view = props({}, {}, { scope: SARAWAK });
      render(<PopulationScreen {...view} />);
      expect(screen.getByText('Policy-based recommendation')).toBeInTheDocument();
      expect(screen.getByText('The confirmed policy names Sarawak as where it applies. Test the population there first.')).toBeInTheDocument();
      expect(screen.getByText('Clause 2')).toBeInTheDocument();
      expect(screen.getByText('Recipients must live in Sarawak.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Select recommended regions' }));
      expect(view.places.onChange).toHaveBeenLastCalledWith(['SWK']);
    });

    it('says when the recommended regions are already chosen', () => {
      render(<PopulationScreen {...props({}, {}, { scope: SARAWAK, selected: ['SWK'] })} />);
      expect(screen.getByText('Recommended regions selected')).toBeInTheDocument();
    });

    it('recommends Whole Malaysia for a nationwide policy, and invents no limit when none is named', async () => {
      const view = props({}, {}, { scope: { kind: 'national', evidence: [] } });
      const { rerender } = render(<PopulationScreen {...view} />);
      expect(screen.getByText('The confirmed policy applies nationwide, so every state and federal territory is in scope.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Select recommended regions' }));
      expect(vi.mocked(view.places.onChange).mock.lastCall?.[0]).toHaveLength(16);

      rerender(<PopulationScreen {...props()} />);
      expect(screen.queryByText('Policy-based recommendation')).not.toBeInTheDocument();
      expect(screen.getByText("The confirmed policy doesn't name a geographical limit, so every state and federal territory is in scope.")).toBeInTheDocument();
      expect(screen.queryByText("Outside the policy's stated geographical scope")).not.toBeInTheDocument();
    });

    it('warns about chosen places outside the scope while Start simulation stays available', () => {
      render(<PopulationScreen {...props({}, {}, { scope: SARAWAK })} />);
      expect(screen.getByText("Outside the policy's stated geographical scope")).toBeInTheDocument();
      expect(screen.getByText(/Selangor and Kuala Lumpur are outside the policy's stated scope\./)).toBeInTheDocument();
      expect(startButton()).toBeEnabled();
    });
  });

  describe('population profile', () => {
    it('adds up every chosen place, with the policy-relevant figures first', () => {
      render(<PopulationScreen {...props()} />);
      expect(within(profile()).getByText('Official DOSM statistics for Selangor, Kuala Lumpur and Sarawak')).toBeInTheDocument();
      expect(within(profile()).getByText('Population').closest('[data-figure]')).toHaveTextContent('11,500,000');
      expect(within(profile()).getByText('Households').closest('[data-figure]')).toHaveTextContent('3,329,499');
      expect(within(profile()).getByText('Households with internet access')).toBeVisible();
      expect(within(profile()).queryByText(/Key figures/)).not.toBeInTheDocument();
      // No repeated "From data" badges.
      expect(within(profile()).queryByText('From data')).not.toBeInTheDocument();
    });

    it('keeps the remaining figures behind View all demographic data, and names its source and years', async () => {
      render(<PopulationScreen {...props()} />);
      const viewAll = within(profile()).getByText('View all demographic data');
      const disclosure = viewAll.closest('details');
      expect(disclosure).not.toHaveAttribute('open');
      expect(within(disclosure as HTMLElement).getByText('Seniors, 60 and over')).not.toBeVisible();
      await userEvent.click(viewAll);
      expect(disclosure).toHaveAttribute('open');
      expect(within(profile()).getByText('Seniors, 60 and over')).toBeVisible();
      expect(within(profile()).getByText('Source: Department of Statistics Malaysia (DOSM), OpenDOSM data catalogue')).toBeInTheDocument();
      expect(within(profile()).getByText('Reference years 2023 to 2025')).toBeInTheDocument();
      expect(within(profile()).getByRole('link', { name: 'DOSM population' })).toHaveAttribute('href', `${SRC}/population_state`);
    });

    it('asks for a place, shows loading, and offers Try again on a failure', async () => {
      const view = props();
      const { rerender } = render(<PopulationScreen {...props({}, {}, { selected: [] })} />);
      expect(screen.getByText('Select places to see their population profile.')).toBeInTheDocument();
      rerender(<PopulationScreen {...props({}, {}, { figures: { ...READY, status: 'loading', pack: null } })} />);
      expect(screen.getByText('Loading DOSM figures')).toBeInTheDocument();
      rerender(<PopulationScreen {...props({}, {}, { figures: { ...READY, status: 'failed', pack: null }, onRetryFigures: view.places.onRetryFigures })} />);
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(view.places.onRetryFigures).toHaveBeenCalledOnce();
    });
  });

  describe('simulation plan', () => {
    it('shows the two engines side by side for official data, with the honest caveat and how long it takes, and no AI-usage note', () => {
      render(<PopulationScreen {...props()} />);
      const stats = plan().querySelector('[data-engine="Statistical modelling"]') as HTMLElement;
      const ai = plan().querySelector('[data-engine="AI citizen simulation"]') as HTMLElement;
      expect(stats).toHaveTextContent('10,000 synthetic households');
      expect(stats).toHaveTextContent('Powered by DOSM statistics');
      expect(stats).toHaveTextContent('Eligibility estimation');
      expect(stats).toHaveTextContent('Drawn in proportion to the households of Selangor, Kuala Lumpur and Sarawak.');
      expect(ai).toHaveTextContent('100 detailed citizen journeys');
      expect(ai).toHaveTextContent('Powered by Amazon Bedrock');
      expect(ai).toHaveTextContent('Unintended consequences');
      expect(within(plan()).getByText(/Neither is an observed real-world outcome\./)).toBeInTheDocument();
      expect(within(plan()).getByText('Usually takes a few minutes.')).toBeInTheDocument();
      expect(within(plan()).queryByText(/Uses AI\./)).not.toBeInTheDocument();
    });

    it('opens the methodology for both engines on request', async () => {
      render(<PopulationScreen {...props()} />);
      const toggle = within(plan()).getByText('How the simulation works');
      expect(toggle.closest('details')).not.toHaveAttribute('open');
      await userEvent.click(toggle);
      expect(within(plan()).getByText(/draws 10,000 synthetic household profiles from DOSM/)).toBeVisible();
      expect(within(plan()).getByText(/Amazon Bedrock then writes their circumstances/)).toBeVisible();
    });

    it('says the 10,000-household model is skipped for a custom list, and only its rows are evaluated', () => {
      render(<PopulationScreen {...props({ mode: 'private', ownList: ownList({ fileName: 'households.csv', columns: ['pendapatan'], inUse: true, check: checked(1228) }) })} />);
      const stats = plan().querySelector('[data-engine="Statistical modelling"]') as HTMLElement;
      expect(stats).toHaveAttribute('data-skipped', 'true');
      expect(stats).toHaveTextContent('Skipped for a custom list');
      expect(stats).toHaveTextContent('Only your uploaded rows are evaluated.');
      expect(plan()).toHaveTextContent('1,228 citizen journeys');
      expect(plan()).toHaveTextContent('Rows are never sent to the AI');
      expect(plan()).not.toHaveTextContent('100 detailed citizen journeys');
    });
  });

  describe('action bar', () => {
    it('describes Start simulation by the plan, and starts at once when nothing would be replaced', async () => {
      const view = props();
      render(<PopulationScreen {...view} />);
      expect(startButton()).toHaveAccessibleDescription(/Simulation plan.*10,000 synthetic households.*Usually takes a few minutes\./);
      expect(startButton()).not.toHaveAccessibleDescription(/Uses AI/);
      await userEvent.click(startButton());
      expect(view.start.onStart).toHaveBeenCalledOnce();
    });

    it('goes Back to Prepare', async () => {
      const view = props();
      render(<PopulationScreen {...view} />);
      await userEvent.click(screen.getByRole('button', { name: 'Back' }));
      expect(view.onOpenPrepare).toHaveBeenCalledOnce();
    });

    it("asks before a run replaces the last run's test citizens, with Cancel focused", async () => {
      const view = props({}, { replacesSuite: true });
      render(<PopulationScreen {...view} />);
      await userEvent.click(startButton());
      const question = screen.getByRole('group', { name: 'This replaces the test citizens from the last run.' });
      expect(within(question).getByRole('button', { name: 'Cancel' })).toHaveFocus();
      expect(view.start.onStart).not.toHaveBeenCalled();
      await userEvent.click(within(question).getByRole('button', { name: 'Start simulation' }));
      expect(view.start.onStart).toHaveBeenCalledOnce();
    });

    it("shows a failure to start in the server's own words", () => {
      render(<PopulationScreen {...props({}, { error: 'The AI budget for this app is used up. Raise the limit to keep testing.' })} />);
      expect(screen.getByRole('alert')).toHaveTextContent('The AI budget for this app is used up. Raise the limit to keep testing.');
    });

    it('holds Start simulation back, saying why, until a place is chosen', () => {
      render(<PopulationScreen {...props({}, {}, { selected: [] })} />);
      expect(startButton()).toBeDisabled();
      expect(startButton()).toHaveAccessibleDescription('Choose a place first.');
    });
  });

  describe('switching mode', () => {
    it('asks before switching to a custom population clears the chosen places', async () => {
      const view = props();
      render(<PopulationScreen {...view} />);
      await userEvent.click(screen.getByRole('radio', { name: /Upload custom population/ }));
      const question = screen.getByRole('group', { name: 'Switch to a custom population?' });
      expect(question).toHaveAccessibleDescription('Your 3 chosen places are cleared.');
      expect(view.onModeChange).not.toHaveBeenCalled();
      await userEvent.click(within(question).getByRole('button', { name: 'Switch to a custom population' }));
      expect(view.onModeChange).toHaveBeenCalledWith('private');
      expect(screen.getByRole('radio', { name: /Upload custom population/ })).toHaveFocus();
    });

    it('switches at once when the current mode holds no choice yet', async () => {
      const view = props({}, {}, { selected: [] });
      render(<PopulationScreen {...view} />);
      await userEvent.click(screen.getByRole('radio', { name: /Upload custom population/ }));
      expect(view.onModeChange).toHaveBeenCalledWith('private');
    });

    it('says plainly what switching back to official data does to the loaded list', async () => {
      const view = props({ mode: 'private', ownList: ownList({ fileName: 'households.csv' }) });
      render(<PopulationScreen {...view} />);
      await userEvent.click(screen.getByRole('radio', { name: /Official DOSM data/ }));
      const question = screen.getByRole('group', { name: 'Switch to official DOSM data?' });
      expect(question).toHaveAttribute('data-tone', 'default');
      await userEvent.click(within(question).getByRole('button', { name: 'Switch to official DOSM data' }));
      expect(view.onModeChange).toHaveBeenCalledWith('public');
    });
  });

  it('shows the custom list with its privacy note and quality check, holding Start simulation until a checked list is in use', () => {
    const { rerender } = render(<PopulationScreen {...props({ mode: 'private' })} />);
    expect(screen.getByRole('button', { name: 'Drop your list here as a CSV, or choose a file' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Quality check' })).toBeInTheDocument();
    const privacy = screen.getByRole('region', { name: 'How your list is handled' });
    expect(privacy).toHaveTextContent('Stored with this policy check on the Civic Zero server (Amazon S3 when deployed).');
    expect(privacy).toHaveTextContent('Rows are never sent to the AI.');
    expect(screen.queryByRole('region', { name: 'Places to test' })).not.toBeInTheDocument();
    expect(startButton()).toHaveAccessibleDescription('Upload your list first.');

    const loaded = { fileName: 'households.csv', columns: ['pendapatan'] };
    const cases: [Partial<OwnListView>, string][] = [
      [{ ...loaded, uploading: 'second.csv', inUse: true, check: checked(1240) }, 'Wait for the upload to finish.'],
      [{ ...loaded, check: { status: 'idle' } }, 'Pick the column that holds household income.'],
      [{ ...loaded, check: { status: 'checking' } }, 'Wait for the check to finish.'],
      [{ ...loaded, inUse: true, check: checked(0) }, 'None of these rows can be used. Check what each column holds.'],
      [{ ...loaded, check: checked(1228) }, 'Press Use this list first.'],
      [{ ...loaded, inUse: true, check: { status: 'failed', error: 'The check failed.' } }, 'Press Use this list first.'],
    ];
    for (const [fields, reason] of cases) {
      rerender(<PopulationScreen {...props({ mode: 'private', ownList: ownList(fields) })} />);
      expect(startButton()).toBeDisabled();
      expect(startButton()).toHaveAccessibleDescription(reason);
    }
    rerender(<PopulationScreen {...props({ mode: 'private', ownList: ownList({ ...loaded, inUse: true, check: checked(1228) }) })} />);
    expect(startButton()).toBeEnabled();
  });
});
