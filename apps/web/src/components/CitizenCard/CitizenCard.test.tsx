import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fixtureCitizens, fixtureModel, runJourney, type Citizen } from '@civic/core';
import { CitizenCard } from './CitizenCard';

// Version 1 of the Appendix A fixture lets people acknowledge in the app only, so H2 (Bob, no app) is blocked at clause 10.
const v1 = fixtureModel(['app']);

/** Finds one fixture household by its ID, such as H2. */
function household(id: string): Citizen {
  const citizen = fixtureCitizens().find((candidate) => candidate.id === id);
  if (!citizen) throw new Error(`No fixture household ${id}`);
  return citizen;
}

/** Looks a clause's text and page up in version 1, as a screen would from the policy model. */
function clauseText(clauseId: string): { text: string; page: number } | undefined {
  const clause = v1.clauses.find((candidate) => candidate.id === clauseId);
  return clause ? { text: clause.text, page: clause.page } : undefined;
}

describe('CitizenCard', () => {
  it('highlights the failing step and quotes the clause', () => {
    const bob = household('H2');
    render(<CitizenCard citizen={bob} journey={runJourney(v1, 1, bob)} clauseText={clauseText} />);
    const failing = screen.getByRole('listitem', { current: 'step' });
    expect(failing).toHaveAttribute('aria-current', 'step');
    expect(within(failing).getAllByText(/clause 10/i).length).toBeGreaterThan(0);
    const quote = within(failing).getByText(/acknowledge the SKAS claim request once in the S Pay Global app/);
    expect(quote.closest('blockquote')).not.toBeNull();
    expect(within(failing).getByText(/Clause 10 · page 2/)).toBeInTheDocument();
  });

  it('names the quoted clause in the UI face, since numbers inside text stay in it', () => {
    const bob = household('H2');
    render(<CitizenCard citizen={bob} journey={runJourney(v1, 1, bob)} clauseText={clauseText} />);
    expect(screen.getByText('Clause 10 · page 2')).not.toHaveClass('font-num');
  });

  it('marks only the failing step as current, and says the others passed', () => {
    const bob = household('H2');
    render(<CitizenCard citizen={bob} journey={runJourney(v1, 1, bob)} clauseText={clauseText} />);
    const steps = within(screen.getByRole('list', { name: /Journey in version 1/ })).getAllByRole('listitem');
    expect(steps).toHaveLength(2);
    expect(steps[0]).not.toHaveAttribute('aria-current');
    expect(steps[0]).toHaveTextContent('Passed');
    expect(steps[1]).toHaveTextContent('Blocked');
  });

  it('shows each fact in plain words with its source tag, and the labels from describeCitizen', () => {
    const bob = household('H2');
    render(<CitizenCard citizen={bob} journey={runJourney(v1, 1, bob)} />);
    expect(screen.getByRole('heading', { name: /Bob/ })).toBeInTheDocument();
    expect(screen.getByText("Can't use the app")).toBeInTheDocument();
    expect(screen.getByText('Household income')).toBeInTheDocument();
    expect(screen.getByText('RM3,900')).toBeInTheDocument();
    expect(screen.getByText('Sarawak')).toBeInTheDocument();
    expect(screen.getAllByText('Assumed for this test')).toHaveLength(bob.facts.length);
    expect(screen.queryByText('not_usable')).not.toBeInTheDocument();
    expect(screen.queryByText('SWK')).not.toBeInTheDocument();
  });

  it('marks no step as current when the citizen can claim', () => {
    const faridah = household('H1');
    render(<CitizenCard citizen={faridah} journey={runJourney(v1, 1, faridah)} clauseText={clauseText} />);
    expect(screen.queryByRole('listitem', { current: 'step' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Can claim').length).toBeGreaterThan(0);
  });

  it('still highlights the failing step when no clause text is given', () => {
    const bob = household('H2');
    render(<CitizenCard citizen={bob} journey={runJourney(v1, 1, bob)} />);
    const failing = screen.getByRole('listitem', { current: 'step' });
    expect(failing.querySelector('blockquote')).toBeNull();
    expect(within(failing).getAllByText(/clause 10/i).length).toBeGreaterThan(0);
  });
});
