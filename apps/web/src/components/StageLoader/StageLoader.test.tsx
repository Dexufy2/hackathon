import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StageLoader } from './StageLoader';

describe('StageLoader', () => {
  it('shows the title, live status line, determinate percentage, and stage steps', () => {
    render(
      <StageLoader
        title="Testing policy version 1"
        statusText="Simulating 40 of 100 citizens…"
        badge="Round 1 of 3"
        progressPct={40}
        steps={[
          { id: 'prep', label: 'Build household profiles', state: 'done' },
          { id: 'sim', label: 'Simulate 100 citizens', detail: 'OpenDOSM + Nova 2 Lite', state: 'active' },
          { id: 'micro', label: 'Run 10,000-profile microsimulation', state: 'pending' },
        ]}
        ticker="Latest: Aminah, Sarawak: Blocked at clause 10."
        actions={<button type="button">Stop</button>}
      />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Testing policy version 1' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Simulating 40 of 100 citizens…');
    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(screen.getByText('Round 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Simulate 100 citizens')).toBeInTheDocument();
    expect(screen.getByText('Latest: Aminah, Sarawak: Blocked at clause 10.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  });

  it('supports inline mode with an indeterminate progress bar', () => {
    render(<StageLoader variant="inline" title="Writing the summary" statusText="Drafting executive summary…" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Writing the summary' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Drafting executive summary…');
  });
});
