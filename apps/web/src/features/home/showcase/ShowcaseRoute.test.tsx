import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ShowcaseHeader } from './ShowcaseNavigation';
import { ShowcaseRoute } from './ShowcaseRoute';

// The three pages have their own tests; here they are stand-ins so only the shared shell is under test.
vi.mock('./PopulationExhibition', () => ({ PopulationExhibition: () => <p>page one</p> }));
vi.mock('./IntelligenceAtlas', () => ({ IntelligenceAtlas: () => <p>page two</p> }));
vi.mock('./HumanTransformation', () => ({ HumanTransformation: () => <p>page three</p> }));

function Search() {
  return <output aria-label="search">{useLocation().search || 'none'}</output>;
}

function renderAt(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/how-it-works${search}`]}>
      <ShowcaseHeader />
      <ShowcaseRoute />
      <Search />
    </MemoryRouter>,
  );
}

const region = () => screen.getByRole('region', { name: /Technology showcase/ });
const footerText = () => screen.getByRole('contentinfo').textContent;

describe('ShowcaseRoute', () => {
  it.each([
    ['', 'page one', 'The foundation of Civic Zero.', 'Explore intelligence'],
    ['?page=2', 'page two', 'The intelligence behind Civic Zero.', 'Explore human impact'],
    ['?page=3', 'page three', 'Making public policy work for everyone.', 'Start a policy check'],
  ])('at %s shows %s with its footer caption and next step', (search, content, caption, cta) => {
    renderAt(search);
    expect(screen.getByText(content)).toBeInTheDocument();
    expect(footerText()).toContain(caption);
    expect(footerText()).toContain(cta);
  });

  it('names the page dots after the three chapters', () => {
    renderAt();
    const dots = within(screen.getByRole('navigation', { name: 'Showcase pages' })).getAllByRole('button');
    expect(dots.map((dot) => dot.getAttribute('aria-label')))
      .toEqual(['Mathematical intelligence', 'Artificial intelligence', 'Policy intelligence']);
    expect(screen.getByRole('button', { name: 'Mathematical intelligence' })).toHaveAttribute('aria-current', 'page');
  });

  it('pages with the arrow keys and stops at both ends', () => {
    renderAt();
    const search = screen.getByRole('status', { name: 'search' });
    fireEvent.keyDown(region(), { key: 'ArrowLeft' });
    expect(search).toHaveTextContent('none');
    fireEvent.keyDown(region(), { key: 'ArrowRight' });
    expect(search).toHaveTextContent('?page=2');
    fireEvent.keyDown(region(), { key: 'ArrowRight' });
    expect(search).toHaveTextContent('?page=3');
    fireEvent.keyDown(region(), { key: 'ArrowRight' });
    expect(search).toHaveTextContent('?page=3');
    fireEvent.keyDown(region(), { key: 'ArrowRight', shiftKey: true });
    expect(search).toHaveTextContent('?page=3');
    fireEvent.keyDown(region(), { key: 'ArrowLeft' });
    expect(search).toHaveTextContent('?page=2');
  });

  it('moves with Previous and Next, and the last step links to a new policy check', async () => {
    const user = userEvent.setup();
    renderAt();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Explore intelligence' }));
    expect(screen.getByText('page two')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Explore human impact' }));
    expect(screen.getByText('page three')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start a policy check' })).toHaveAttribute('href', '/new');
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByText('page two')).toBeInTheDocument();
  });
});
