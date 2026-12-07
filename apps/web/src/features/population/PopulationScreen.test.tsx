import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { StateCode } from '@civic/core';
import { PopulationScreen, type PopulationScreenProps } from './PopulationScreen';
import type { MappingSummary } from '@domain/population';
import type { OwnListView, PlaceEvidence, StartView } from './populationTypes';

/** One place's figures, enough for the evidence panel to name it. */
function evidence(code: StateCode, count: number): PlaceEvidence {
  return {
    code, name: code, incomeYear: 2024, households: { year: 2024, count }, shareBelow: null, householdsBelow: null,
    internetAccessPct: null, sources: [], unknowns: [],
  };
}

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

/** The screen's props in public mode with three places chosen, changed by the given fields. */
function props(fields: Partial<PopulationScreenProps> = {}, start: Partial<StartView> = {}): PopulationScreenProps {
  return {
    locked: false,
    mode: 'public',
    onModeChange: vi.fn(),
    places: {
      selected: ['SGR', 'KUL', 'SWK'], onChange: vi.fn(), onRetryFigures: vi.fn(),
      figures: { status: 'ready', incomeLimit: null, byPlace: { SGR: evidence('SGR', 2073199), SBH: evidence('SBH', 806300) } },
    },
    ownList: ownList(),
    start: { busy: false, error: null, replacesSuite: false, onStart: vi.fn(), ...start },
    ...fields,
  };
}

describe('PopulationScreen', () => {
  it('shows only the line that unlocks it while the reading is not confirmed', async () => {
    const onOpenPrepare = vi.fn();
    render(<PopulationScreen {...props({ locked: true, onOpenPrepare })} />);
    expect(screen.getByText('Confirm the reading to unlock.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start testing' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to Prepare' }));
    expect(onOpenPrepare).toHaveBeenCalledOnce();
  });

  it('offers the two ways to choose who to test, each with its line', () => {
    render(<PopulationScreen {...props()} />);
    expect(screen.getByRole('radio', { name: /Public data/ })).toBeChecked();
    expect(screen.getByText('Test against official DOSM statistics for the places you choose.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Our own list/ })).not.toBeChecked();
    expect(screen.getByText("Upload your organisation's list as a CSV. It is saved with this policy check, and its rows are never sent to the AI.")).toBeInTheDocument();
  });

  it('starts the evidence on the first chosen place, then follows the place pointed at', async () => {
    render(<PopulationScreen {...props()} />);
    expect(screen.getByRole('heading', { name: 'Selangor (SGR)' })).toBeInTheDocument();
    await userEvent.hover(screen.getByRole('button', { name: /Sabah/ }));
    expect(screen.getByRole('heading', { name: 'Sabah (SBH)' })).toBeInTheDocument();
    expect(screen.getByText('806,300 households')).toBeInTheDocument();
  });

  it('forgets the place pointed at when Clear empties the choice, so the panel asks for a place again', async () => {
    const view = props();
    const { rerender } = render(<PopulationScreen {...view} />);
    await userEvent.hover(screen.getByRole('button', { name: /Sabah/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(view.places.onChange).toHaveBeenLastCalledWith([]);
    rerender(<PopulationScreen {...props({ places: { ...view.places, selected: [] } })} />);
    expect(screen.getByText('Point at a place to see its official figures.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sabah (SBH)' })).not.toBeInTheDocument();
  });

  it('says plainly that Start testing uses AI credit, and starts at once when nothing would be replaced', async () => {
    const view = props();
    render(<PopulationScreen {...view} />);
    const start = screen.getByRole('button', { name: 'Start testing' });
    expect(start).toHaveAccessibleDescription(/Uses AI · adds to Spent so far \(USD\)\./);
    await userEvent.click(start);
    expect(view.start.onStart).toHaveBeenCalledOnce();
  });

  it('asks before a run replaces the last run\'s test citizens, with Cancel focused', async () => {
    const view = props({}, { replacesSuite: true });
    render(<PopulationScreen {...view} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start testing' }));
    const question = screen.getByRole('group', { name: 'This replaces the test citizens from the last run.' });
    expect(within(question).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(view.start.onStart).not.toHaveBeenCalled();

    await userEvent.click(within(question).getByRole('button', { name: 'Start testing' }));
    expect(view.start.onStart).toHaveBeenCalledOnce();
    expect(screen.queryByRole('group', { name: /This replaces/ })).not.toBeInTheDocument();
  });

  it('shows a failure to start in the server\'s own words', () => {
    render(<PopulationScreen {...props({}, { error: 'The AI budget for this app is used up. Raise the limit to keep testing.' })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('The AI budget for this app is used up. Raise the limit to keep testing.');
  });

  it('holds Start testing back, saying why, until a place is chosen', () => {
    const view = props();
    render(<PopulationScreen {...props({ places: { ...view.places, selected: [] } })} />);
    expect(screen.getByRole('button', { name: 'Start testing' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Start testing' })).toHaveAccessibleDescription('Choose a place first.');
    expect(screen.getByText('No places selected. Choose places on the map, or press Whole Malaysia.')).toBeInTheDocument();
    expect(screen.getByText('Point at a place to see its official figures.')).toBeInTheDocument();
  });

  it('asks before switching to Our own list clears the chosen places', async () => {
    const view = props();
    render(<PopulationScreen {...view} />);
    await userEvent.click(screen.getByRole('radio', { name: /Our own list/ }));
    const question = screen.getByRole('group', { name: 'Switch to Our own list?' });
    expect(question).toHaveAccessibleDescription('Your 3 chosen places are cleared.');
    expect(screen.getByRole('radio', { name: /Public data/ })).toBeChecked();
    expect(view.onModeChange).not.toHaveBeenCalled();

    await userEvent.click(within(question).getByRole('button', { name: 'Switch to Our own list' }));
    expect(view.onModeChange).toHaveBeenCalledWith('private');
    expect(screen.getByRole('radio', { name: /Our own list/ })).toHaveFocus();
  });

  it('switches at once when the current mode holds no choice yet', async () => {
    const view = props();
    render(<PopulationScreen {...props({ places: { ...view.places, selected: [] }, onModeChange: view.onModeChange })} />);
    await userEvent.click(screen.getByRole('radio', { name: /Our own list/ }));
    expect(view.onModeChange).toHaveBeenCalledWith('private');
  });

  it('says plainly what switching back to Public data does to the loaded list, then focuses Public data', async () => {
    const view = props({ mode: 'private', ownList: ownList({ fileName: 'households.csv' }) });
    render(<PopulationScreen {...view} />);
    await userEvent.click(screen.getByRole('radio', { name: /Public data/ }));
    const question = screen.getByRole('group', { name: 'Switch to Public data?' });
    expect(question).toHaveAccessibleDescription(
      'The places you choose replace households.csv for the next test. The file stays saved with this policy check until you upload another.',
    );
    expect(question).toHaveAttribute('data-tone', 'default');
    await userEvent.click(within(question).getByRole('button', { name: 'Switch to Public data' }));
    expect(view.onModeChange).toHaveBeenCalledWith('public');
    expect(screen.getByRole('radio', { name: /Public data/ })).toHaveFocus();
  });

  it('shows the list and its quality check for Our own list, with Start testing held until a checked list with usable rows is in use', () => {
    const { rerender } = render(<PopulationScreen {...props({ mode: 'private' })} />);
    expect(screen.getByRole('button', { name: 'Drop your list here as a CSV, or choose a file' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Quality check' })).toBeInTheDocument();
    const start = () => screen.getByRole('button', { name: 'Start testing' });
    expect(start()).toHaveAccessibleDescription('Upload your list first.');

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
      expect(start()).toBeDisabled();
      expect(start()).toHaveAccessibleDescription(reason);
    }

    rerender(<PopulationScreen {...props({ mode: 'private', ownList: ownList({ ...loaded, inUse: true, check: checked(1228) }) })} />);
    expect(start()).toBeEnabled();
  });

  it('shows the pre-launch summary for public data, skips microsim truthfully for own lists, and hides it while disabled', () => {
    const { rerender } = render(<PopulationScreen {...props()} />);
    expect(screen.getByText('When you start testing, Civic Zero will:')).toBeInTheDocument();
    expect(screen.getByText('Simulate 100 citizens from Selangor, Kuala Lumpur and Sarawak, each walking through every step of the policy (detailed journeys).')).toBeInTheDocument();
    expect(screen.getByText('Estimate the effect on 10,000 households in Selangor, Kuala Lumpur and Sarawak, built from DOSM data (statistical estimate).')).toBeInTheDocument();
    expect(screen.getByText('Run up to 3 rounds. The last 2 look for edge cases the first round missed.')).toBeInTheDocument();

    rerender(<PopulationScreen {...props({ places: { ...props().places, selected: [] } })} />);
    expect(screen.queryByText('When you start testing, Civic Zero will:')).not.toBeInTheDocument();

    rerender(
      <PopulationScreen
        {...props({
          mode: 'private',
          ownList: ownList({ fileName: 'households.csv', columns: ['pendapatan'], inUse: true, check: checked(1228) }),
        })}
      />,
    );
    expect(screen.getByText('Simulate 1,228 rows of your list as citizens, each walking through every step of the policy (detailed journeys).')).toBeInTheDocument();
    expect(screen.getByText('Skip the 10,000-household statistical estimate, which needs public DOSM data rather than your own list.')).toBeInTheDocument();
  });
});
