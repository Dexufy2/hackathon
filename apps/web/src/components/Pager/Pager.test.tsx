import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Pager } from './Pager';

// The paging itself (usePaged) is tested in hooks; here a plain slice drives the pager, since components may not
// import from hooks.

const ITEMS = Array.from({ length: 23 }, (_, index) => `Item ${index + 1}`);
const SIZE = 8;

function Paged({ items = ITEMS }: { items?: string[] }) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(items.length / SIZE));
  const shown = items.slice((page - 1) * SIZE, page * SIZE);
  const first = (page - 1) * SIZE + 1;
  return (
    <>
      <ul>{shown.map((item) => <li key={item}>{item}</li>)}</ul>
      <Pager page={page} pageCount={pageCount} first={first} last={first + shown.length - 1} total={items.length} onPage={setPage} label="Things" />
    </>
  );
}

describe('Pager', () => {
  it('shows one page at a time and moves between pages', async () => {
    const user = userEvent.setup();
    render(<Paged />);
    expect(screen.getAllByRole('listitem').filter((item) => item.textContent?.startsWith('Item'))).toHaveLength(8);
    expect(screen.getByText('1–8 of 23')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Item 9')).toBeInTheDocument();
    expect(screen.queryByText('Item 1')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Page 3' }));
    expect(screen.getByText('17–23 of 23')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('is hidden when everything fits on one page', () => {
    render(<Paged items={['Only one']} />);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
