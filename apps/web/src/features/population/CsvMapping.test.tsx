import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CsvMapping } from './CsvMapping';
import type { OwnListView } from './populationTypes';

/** An own list with nothing loaded and spy handlers, changed by the given fields. */
function ownList(fields: Partial<OwnListView> = {}): OwnListView {
  return {
    fileName: null, columns: [], preview: null, mapping: {}, savedRows: null, uploading: null, uploadError: null,
    check: { status: 'idle' }, inUse: false, using: false, useError: null,
    onUpload: vi.fn(), onMappingChange: vi.fn(), onUseList: vi.fn(), onRecheck: vi.fn(), onSetAside: vi.fn(),
    ...fields,
  };
}

const LOADED = ownList({
  fileName: 'households.csv',
  columns: ['Nama', 'Pendapatan isi rumah', 'Negeri'],
  preview: {
    headers: ['Nama', 'Pendapatan isi rumah', 'Negeri'],
    guessedMapping: { 'Pendapatan isi rumah': 'householdIncome', Negeri: 'state' },
    preview: [['Aminah', '3900', 'Sarawak'], ['Kong Ah Seng', '', 'Sabah'], ['Siti', '4200', 'Sarawak']],
  },
  mapping: { 'Pendapatan isi rumah': 'householdIncome', Negeri: 'state' },
  check: { status: 'done', summary: { rowCount: 1240, accepted: 1228, rejected: [], missingByColumn: {} } },
});

describe('CsvMapping', () => {
  it('takes a CSV from the drop zone, and refuses another file type with the plain line', async () => {
    const list = ownList();
    const { container } = render(<CsvMapping list={list} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toHaveAttribute('accept', '.csv');

    await userEvent.upload(input, new File(['a'], 'notes.txt', { type: 'text/plain' }), { applyAccept: false });
    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't read this file as a CSV. Save it as CSV and upload it again.");
    expect(list.onUpload).not.toHaveBeenCalled();

    const csv = new File(['Nama,Pendapatan\nAminah,3900'], 'households.csv', { type: 'text/csv' });
    await userEvent.upload(input, csv);
    expect(list.onUpload).toHaveBeenCalledWith(csv);
  });

  it('says what it is uploading, and shows the server\'s words when the upload fails', () => {
    const { rerender } = render(<CsvMapping list={ownList({ uploading: 'households.csv' })} />);
    expect(screen.getByText('Uploading households.csv')).toBeInTheDocument();
    rerender(<CsvMapping list={ownList({ uploadError: 'This file is too large. The limit is 5 MB.' })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('This file is too large. The limit is 5 MB.');
  });

  it('lists each column with sample values and a dropdown of fact names, pre-filled with the guessed mapping', async () => {
    render(<CsvMapping list={LOADED} />);
    const table = screen.getByRole('table', { name: 'What each column holds' });
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Column', 'Sample values', 'What it holds']);
    expect(within(table).getByText('3900, 4200')).toBeInTheDocument();

    expect(screen.getByRole('combobox', { name: 'What it holds: Pendapatan isi rumah' })).toHaveDisplayValue('Household income');
    expect(screen.getByRole('combobox', { name: 'What it holds: Negeri' })).toHaveDisplayValue('State');
    expect(screen.getByRole('combobox', { name: 'What it holds: Nama' })).toHaveDisplayValue('Not used');

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'What it holds: Nama' }), 'Age');
    expect(LOADED.onMappingChange).toHaveBeenLastCalledWith('Nama', 'age');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'What it holds: Negeri' }), 'Not used');
    expect(LOADED.onMappingChange).toHaveBeenLastCalledWith('Negeri', null);
  });

  it('collapses the drop zone to a file line; Replace the list takes the new file first, then asks before uploading it', async () => {
    const list = ownList({ ...LOADED, onUpload: vi.fn() });
    const { container } = render(<CsvMapping list={list} />);
    expect(screen.queryByRole('button', { name: 'Drop your list here as a CSV, or choose a file' })).not.toBeInTheDocument();
    expect(screen.getByText('households.csv')).toBeInTheDocument();

    const replace = screen.getByRole('button', { name: 'Replace the list' });
    await userEvent.click(replace);
    expect(screen.queryByRole('group', { name: 'Replace households.csv?' })).not.toBeInTheDocument();
    const second = new File(['Gaji\n3000'], 'second.csv', { type: 'text/csv' });
    await userEvent.upload(container.querySelector('input[type="file"]') as HTMLInputElement, second);

    const question = screen.getByRole('group', { name: 'Replace households.csv?' });
    expect(question).toHaveAccessibleDescription('Its 1,240 rows and your column mapping are removed from this policy check.');
    expect(within(question).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(list.onUpload).not.toHaveBeenCalled();
    await userEvent.click(within(question).getByRole('button', { name: 'Replace the list' }));
    expect(list.onUpload).toHaveBeenCalledExactlyOnceWith(second);
    expect(replace).toHaveFocus();
  });

  it('drops the new file on Cancel, and refuses a file that is not a CSV without asking', async () => {
    const list = ownList({ ...LOADED, onUpload: vi.fn() });
    const { container } = render(<CsvMapping list={list} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, new File(['a'], 'second.csv', { type: 'text/csv' }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Replace households.csv?' })).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Replace the list' })).toHaveFocus();

    await userEvent.upload(input, new File(['a'], 'notes.txt', { type: 'text/plain' }), { applyAccept: false });
    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't read this file as a CSV. Save it as CSV and upload it again.");
    expect(screen.queryByRole('group', { name: /Replace/ })).not.toBeInTheDocument();
    expect(list.onUpload).not.toHaveBeenCalled();
  });

  it('keeps the loaded list on show while a new file uploads, holding its mapping, and says when the upload fails', () => {
    const { rerender } = render(<CsvMapping list={ownList({ ...LOADED, uploading: 'second.csv' })} />);
    expect(screen.getByRole('status')).toHaveTextContent('Uploading second.csv');
    expect(screen.getByRole('combobox', { name: 'What it holds: Negeri' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Replace the list' })).toHaveAttribute('aria-busy', 'true');

    rerender(<CsvMapping list={ownList({ ...LOADED, uploadError: 'This file is too large. The limit is 5 MB.' })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('This file is too large. The limit is 5 MB.');
    expect(screen.getByText('households.csv')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'What it holds: Negeri' })).toBeEnabled();
  });

  it('shows a list saved on an earlier visit by its columns, without samples, keeping a column set to Not used', () => {
    render(<CsvMapping list={ownList({ fileName: 'households.csv', columns: ['pendapatan', 'umur'], savedRows: 1240, mapping: { pendapatan: 'householdIncome' } })} />);
    expect(screen.getByText('1,240 rows saved for this policy check.')).toBeInTheDocument();
    expect(screen.getByText('Sample values show only right after an upload.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'What it holds: pendapatan' })).toHaveDisplayValue('Household income');
    expect(screen.getByRole('combobox', { name: 'What it holds: umur' })).toHaveDisplayValue('Not used');
    expect(screen.queryByRole('columnheader', { name: 'Sample values' })).not.toBeInTheDocument();
  });
});
