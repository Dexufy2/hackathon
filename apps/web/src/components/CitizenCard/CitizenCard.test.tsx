import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fixtureCitizens, fixtureModel, runJourney, type Citizen, type Journey, type JourneyStep } from '@civic/core';
import { aiNoticeWords } from '@constants/copy';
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

  describe('for a journey that assumed who is covered and went on', () => {
    const assumed = { ruleId: 'R3', clauseId: '3', unchecked: ['Vehicle ownership'] };
    const walked: JourneyStep[] = [
      { label: 'Who is covered: diesel vehicle owner', clauseId: '3', ruleId: 'R3', result: 'unknown', detail: "The app can't check: Vehicle ownership" },
      { label: 'Assumed to qualify', clauseId: '3', ruleId: 'R3', result: 'info', detail: 'The app assumed they qualify under clause 3 to test the later steps' },
      { label: 'Recipient list', clauseId: '7', ruleId: 'R7', result: 'pass', detail: 'On the recipient list that clause 7 relies on' },
    ];
    const faridah = household('H1');

    it('highlights the later step that blocked it, not the Unclear coverage step', () => {
      const barrier: JourneyStep = { label: 'Practical barrier (Clause 4)', clauseId: '4', ruleId: 'sim:procedural:4', result: 'fail', detail: 'The nearest counter is a day away' };
      const journey: Journey = {
        citizenId: faridah.id, version: 1, outcome: 'blocked', steps: [...walked, barrier], assumed,
        blockedBy: { ruleId: 'sim:procedural:4', clauseId: '4', requirement: 'procedural_barrier' },
      };
      render(<CitizenCard citizen={faridah} journey={journey} />);
      const current = screen.getByRole('listitem', { current: 'step' });
      expect(current).toHaveTextContent(/Practical barrier/);
      expect(current).not.toHaveTextContent(/Who is covered/);
    });

    it('highlights the later step that left it Unclear, not the Unclear coverage step', () => {
      const later: JourneyStep = { label: 'How to acknowledge', clauseId: '10', ruleId: 'R10', result: 'unknown', detail: "Whether they can use the app is not known, so clause 10 can't be checked" };
      const journey: Journey = {
        citizenId: faridah.id, version: 1, outcome: 'unknown', steps: [...walked, later], assumed,
        unknownCause: { kind: 'citizen_fact', factKey: 'appAccess', ruleId: 'R10', clauseId: '10' },
      };
      render(<CitizenCard citizen={faridah} journey={journey} />);
      const current = screen.getByRole('listitem', { current: 'step' });
      expect(current).toHaveTextContent('How to acknowledge');
      expect(current).not.toHaveTextContent(/Who is covered/);
    });
  });

  it('shows lived context and AI-observed procedural barriers when simulation notes are present', () => {
    const bob: Citizen = {
      ...household('H2'),
      origin: 'stratified',
      story: 'Works as a smallholder in rural Sarawak with intermittent mobile coverage.',
    };
    const journey = {
      ...runJourney(v1, 1, bob),
      simulation: {
        practicalBarriers: ['No smartphone signal at the longhouse', 'Nearest counter is 45 km away'],
        unclearClauseNote: 'Clause 10 does not specify offline verification.',
        clauseIds: ['10'],
        flag: 'procedural_barrier' as const,
      },
    };
    render(<CitizenCard citizen={bob} journey={journey} />);
    expect(screen.getByText('Lived context')).toBeInTheDocument();
    expect(screen.getByText('Works as a smallholder in rural Sarawak with intermittent mobile coverage.')).toBeInTheDocument();
    expect(screen.getByText('Practical & procedural barriers noted by AI')).toBeInTheDocument();
    expect(screen.getByText('Suggested by AI')).toBeInTheDocument();
    expect(screen.getByText('No smartphone signal at the longhouse')).toBeInTheDocument();
    expect(screen.getByText('Nearest counter is 45 km away')).toBeInTheDocument();
    expect(screen.getByText('Unclear clause note')).toBeInTheDocument();
    expect(screen.getByText('Clause 10 does not specify offline verification.')).toBeInTheDocument();
    expect(screen.getByText(aiNoticeWords.simulation)).toBeInTheDocument();
  });

  it('shows no AI notice for a citizen the AI did not simulate', () => {
    const citizen: Citizen = { ...household('H2'), origin: 'stratified', story: 'Built by the code.' };
    render(<CitizenCard citizen={citizen} journey={runJourney(v1, 1, citizen)} />);
    expect(screen.getByText('Built by the code.')).toBeInTheDocument();
    expect(screen.queryByText(aiNoticeWords.simulation)).not.toBeInTheDocument();
  });

  it('shows lived context and the AI simulation notice for an AI-architect citizen even without simulation notes', () => {
    const citizen: Citizen = {
      ...household('H2'),
      origin: 'architect',
      story: 'Works irregular shifts and shares one basic phone across the household.',
    };
    const journey = runJourney(v1, 1, citizen);
    expect(journey.simulation).toBeUndefined();
    render(<CitizenCard citizen={citizen} journey={journey} />);
    expect(screen.getByText('Lived context')).toBeInTheDocument();
    expect(screen.getByText(citizen.story)).toBeInTheDocument();
    const notice = screen.getByText(aiNoticeWords.simulation);
    expect(notice).toBeInTheDocument();
    expect(notice).toHaveTextContent(/may be wrong/i);
  });
});
