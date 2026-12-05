import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MappingSummary } from '@domain/population';
import { QualityCheck } from './QualityCheck';
import type { OwnListView } from './populationTypes';

const SUMMARY: MappingSummary = {
  rowCount: 1240, accepted: 1228, missingByColumn: {},
  rejected: Array.from({ length: 12 }, (_, index) => ({ row: index + 14, reason: 'Household income is blank.' })),
};

/** A loaded own list with a household income column and spy handlers, changed by the given fields. */
function ownList(fields: Partial<OwnListView> = {}): OwnListView {
  return {
    fileName: 'households.csv', columns: ['pendapatan'], preview: null, mapping: { pendapatan: 'householdIncome' }, savedRows: null, uploading: null, uploadError: null,
    check: { status: 'done', summary: SUMMARY }, inUse: false, using: false, useError: null,
    onUpload: vi.fn(), onMappingChange: vi.fn(), onUseList: vi.fn(), onRecheck: vi.fn(), onSetAside: vi.fn(),
    ...fields,
  };
}

describe('QualityCheck', () => {
  it('sums up the rows and lists the ones that can\'t be used, with their reasons, behind a disclosure', async () => {
    render(<QualityCheck list={ownList()} />);
    expect(screen.getByText("1,240 rows. 12 rows can't be used")).toBeInTheDocument();
    expect(screen.getByText('1,228 rows become test citizens.')).toBeInTheDocument();
    expect(screen.getByText('Row 14: Household income is blank.')).not.toBeVisible();
    await userEvent.click(screen.getByText('Which rows, and why'));
    expect(screen.getByText('Row 14: Household income is blank.')).toBeVisible();
    expect(screen.getByText('Row 25: Household income is blank.')).toBeVisible();
  });

  it('makes the list the one to test with Use this list, then says it is in use', async () => {
    const list = ownList();
    const { rerender } = render(<QualityCheck list={list} />);
    await userEvent.click(screen.getByRole('button', { name: 'Use this list' }));
    expect(list.onUseList).toHaveBeenCalledOnce();
    rerender(<QualityCheck list={ownList({ inUse: true })} />);
    expect(screen.getByRole('status')).toHaveTextContent('This list is in use.');
    expect(screen.queryByRole('button', { name: 'Use this list' })).not.toBeInTheDocument();
  });

  it('holds Use this list back, saying why, until the rows can be checked', () => {
    const { rerender } = render(<QualityCheck list={ownList({ mapping: { negeri: 'state' }, check: { status: 'idle' } })} />);
    expect(screen.getAllByText('Pick the column that holds household income.')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Use this list' })).toBeDisabled();

    rerender(<QualityCheck list={ownList({ check: { status: 'checking' }, savedRows: 1240 })} />);
    expect(screen.getByText('Checking 1,240 rows')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use this list' })).toHaveAccessibleDescription('Wait for the check to finish.');

    rerender(<QualityCheck list={ownList({ uploading: 'second.csv' })} />);
    expect(screen.getByRole('button', { name: 'Use this list' })).toHaveAccessibleDescription('Wait for the upload to finish.');
  });

  it('shows a failed check in the server\'s words, with Try again', async () => {
    const list = ownList({ check: { status: 'failed', error: 'Upload the list again: this project has no uploaded rows.' } });
    render(<QualityCheck list={list} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Upload the list again: this project has no uploaded rows.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(list.onRecheck).toHaveBeenCalledOnce();
  });

  it('asks for a list before there is one', () => {
    render(<QualityCheck list={ownList({ fileName: null, mapping: {}, check: { status: 'idle' } })} />);
    expect(screen.getByText('Upload a list to check its rows.')).toBeInTheDocument();
  });
});
