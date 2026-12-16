import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fixtureCitizens, fixtureModel, runJourney, type Citizen } from '@civic/core';
import { aiNoticeWords } from '@constants/copy';
import { journeyRows } from './citizenJourneys';
import { CitizenDrawer } from './CitizenDrawer';

const MODEL = fixtureModel(['app']);

/** Finds one fixture household by its ID, such as H2. */
function household(id: string): Citizen {
  const citizen = fixtureCitizens().find((candidate) => candidate.id === id);
  if (!citizen) throw new Error(`No fixture household ${id}`);
  return citizen;
}

describe('CitizenDrawer', () => {
  it('shows the story and AI simulation notice for an AI-architect citizen even without simulation notes', () => {
    const citizen: Citizen = {
      ...household('H2'),
      origin: 'architect',
      round: 2,
      story: 'Elderly carer living far from a town counter without a smartphone.',
    };
    const journey = runJourney(MODEL, 1, citizen);
    expect(journey.simulation).toBeUndefined();
    const [row] = journeyRows([{ citizen, journey }], []);
    render(<CitizenDrawer row={row!} model={MODEL} onClose={vi.fn()} />);

    expect(screen.getByText(citizen.story)).toBeInTheDocument();
    const notice = screen.getByText(aiNoticeWords.simulation);
    expect(notice).toBeInTheDocument();
    expect(notice).toHaveTextContent(/may be wrong/i);
  });

  it('shows no AI simulation notice for a stratified citizen without simulation notes', () => {
    const citizen: Citizen = {
      ...household('H2'),
      origin: 'stratified',
      story: 'Built from DOSM strata without AI simulation.',
    };
    const journey = runJourney(MODEL, 1, citizen);
    const [row] = journeyRows([{ citizen, journey }], []);
    render(<CitizenDrawer row={row!} model={MODEL} onClose={vi.fn()} />);

    expect(screen.getByText(citizen.story)).toBeInTheDocument();
    expect(screen.queryByText(aiNoticeWords.simulation)).not.toBeInTheDocument();
  });

  it('shows the AI simulation notice when simulation notes are present', () => {
    const citizen: Citizen = {
      ...household('H2'),
      origin: 'pairwise',
      story: 'Lives in an area with intermittent signal.',
    };
    const journey = {
      ...runJourney(MODEL, 1, citizen),
      simulation: {
        practicalBarriers: ['Nearest counter is 40 km away'],
        clauseIds: ['10'],
        flag: 'procedural_barrier' as const,
      },
    };
    const [row] = journeyRows([{ citizen, journey }], []);
    render(<CitizenDrawer row={row!} model={MODEL} onClose={vi.fn()} />);

    const notice = screen.getByText(aiNoticeWords.simulation);
    expect(notice).toBeInTheDocument();
    expect(notice).toHaveTextContent(/may be wrong/i);
  });
});
