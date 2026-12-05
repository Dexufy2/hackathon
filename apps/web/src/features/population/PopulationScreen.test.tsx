import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { StateCode } from '@civic/core';
import { PopulationScreen, type PopulationScreenProps } from './PopulationScreen';
import type { OwnListView, PlaceEvidence, StartView } from './populationTypes';

/** One place's figures, enough for the evidence panel to name it. */
function evidence(code: StateCode, count: number): PlaceEvidence {
  return {
    code, name: code, incomeYear: 2024, households: { year: 2024, count }, shareBelow: null, householdsBelow: null,
    internetAccessPct: null, sources: [], unknowns: [],
  };
}

/** An own list with nothing loaded and spy handlers, changed by the given fields. */
function ownList(fields: Partial<OwnListView> = {}): OwnListView {
  return {
    fileName: null, preview: null, mapping: {}, savedRows: null, uploading: null, uploadError: null,
    check: { status: 'idle' }, inUse: false, using: false, useError: null,
    onUpload: vi.fn(), onMappingChange: vi.fn(), onUseList: vi.fn(), onRecheck: vi.fn(), onClear: vi.fn(),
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
    expect(screen.getByText("Upload your organisation's list as a CSV. Rows stay on this computer.")).toBeInTheDocument();
  });

  it('starts the evidence on the first chosen place, then follows the place pointed at', async () => {
    render(<PopulationScreen {...props()} />);
    expect(screen.getByRole('heading', { name: 'Selangor (SGR)' })).toBeInTheDocument();
    await userEvent.hover(screen.getByRole('button', { name: 'Sabah' }));
    expect(screen.getByRole('heading', { name: 'Sabah (SBH)' })).toBeInTheDocument();
    expect(screen.getByText('806,300 households')).toBeInTheDocument();
  });

  it('says plainly that Start testing uses AI credit, and starts at once when nothing would be replaced', async () => {
    const view = props();
    render(<PopulationScreen {...view} />);
    const start = screen.getByRole('button', { name: 'Start testing' });
    expect(start).toHaveAccessibleDescription('Uses AI credit.');
    await userEvent.click(start);
    expect(view.start.onStart).toHaveBeenCalledOnce();
  });

  it('asks before a run replaces the last run\'s test citizens, with Cancel focused', async () => {
    const view = props({}, { replacesSuite: true });
    render(<PopulationScreen {...view} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start testing' }));
    const question = screen.getByRole('group', { name: 'This replaces the test citizens from the last run. Citizens you added stay.' });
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
  });

  it('switches at once when the current mode holds no choice yet', async () => {
    const view = props();
    render(<PopulationScreen {...props({ places: { ...view.places, selected: [] }, onModeChange: view.onModeChange })} />);
    await userEvent.click(screen.getByRole('radio', { name: /Our own list/ }));
    expect(view.onModeChange).toHaveBeenCalledWith('private');
  });

  it('asks before switching back to Public data clears the loaded list', async () => {
    const view = props({ mode: 'private', ownList: ownList({ fileName: 'households.csv' }) });
    render(<PopulationScreen {...view} />);
    await userEvent.click(screen.getByRole('radio', { name: /Public data/ }));
    expect(screen.getByRole('group', { name: 'Switch to Public data?' })).toHaveAccessibleDescription('households.csv and its mapping are cleared from this project.');
  });

  it('shows the list and its quality check for Our own list, with Start testing held until the list is used', () => {
    const { rerender } = render(<PopulationScreen {...props({ mode: 'private' })} />);
    expect(screen.getByRole('button', { name: 'Drop your list here as a CSV, or choose a file' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Quality check' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start testing' })).toHaveAccessibleDescription('Upload your list first.');

    rerender(<PopulationScreen {...props({ mode: 'private', ownList: ownList({ fileName: 'households.csv' }) })} />);
    expect(screen.getByRole('button', { name: 'Start testing' })).toHaveAccessibleDescription('Press Use this list first.');

    rerender(<PopulationScreen {...props({ mode: 'private', ownList: ownList({ fileName: 'households.csv', inUse: true }) })} />);
    expect(screen.getByRole('button', { name: 'Start testing' })).toBeEnabled();
  });
});
