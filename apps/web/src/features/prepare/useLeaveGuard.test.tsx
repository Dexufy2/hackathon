import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { useLeaveGuard } from './useLeaveGuard';

/** A page that holds the given unsaved clauses and shows the leave question when a move is held. */
function GuardedPage({ unsaved }: { unsaved: string[] }) {
  const leave = useLeaveGuard(unsaved);
  return (
    <>
      <Link to="/home">Home</Link>
      {leave && (
        <div role="group" aria-label="Leave question">
          <p>{leave.clauseIds.join(', ')}</p>
          <button type="button" onClick={leave.onLeave}>Leave</button>
          <button type="button" onClick={leave.onStay}>Stay</button>
        </div>
      )}
    </>
  );
}

/** Draws the guarded page at /prepare in a data router, with /home to move to. */
function renderAt(unsaved: string[]) {
  const router = createMemoryRouter(
    [
      { path: '/prepare', element: <GuardedPage unsaved={unsaved} /> },
      { path: '/home', element: <p>Home page</p> },
    ],
    { initialEntries: ['/prepare'] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe('useLeaveGuard', () => {
  it('lets the officer move on freely when nothing is unsaved', async () => {
    const router = renderAt([]);
    await userEvent.click(screen.getByRole('link', { name: 'Home' }));
    expect(router.state.location.pathname).toBe('/home');
  });

  it('holds a move while words are unsaved, and stays on Cancel', async () => {
    const router = renderAt(['6']);
    await userEvent.click(screen.getByRole('link', { name: 'Home' }));
    expect(router.state.location.pathname).toBe('/prepare');
    expect(screen.getByRole('group', { name: 'Leave question' })).toHaveTextContent('6');
    await userEvent.click(screen.getByRole('button', { name: 'Stay' }));
    expect(router.state.location.pathname).toBe('/prepare');
    expect(screen.queryByRole('group', { name: 'Leave question' })).not.toBeInTheDocument();
  });

  it('moves on once the officer chooses to leave without saving', async () => {
    const router = renderAt(['6', '10']);
    await userEvent.click(screen.getByRole('link', { name: 'Home' }));
    await userEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(router.state.location.pathname).toBe('/home');
    expect(screen.getByText('Home page')).toBeInTheDocument();
  });

  it('does not hold a change of search or hash on the same page', async () => {
    const router = renderAt(['6']);
    await act(() => router.navigate('/prepare?job=j1', { replace: true }));
    expect(router.state.location.search).toBe('?job=j1');
    expect(screen.queryByRole('group', { name: 'Leave question' })).not.toBeInTheDocument();
  });
});
