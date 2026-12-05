import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { JobProgressLine } from './JobProgressLine';

describe('JobProgressLine', () => {
  it('asks before it stops a job, and stops only on the second press', async () => {
    const onStop = vi.fn();
    const user = userEvent.setup();
    render(<JobProgressLine status="running" runningText="Reading the policy" onStop={onStop} />);
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onStop).not.toHaveBeenCalled();
    const ask = screen.getByRole('group', { name: 'Stop this job?' });
    expect(ask).toHaveAccessibleDescription("What's done so far is kept.");
    expect(within(ask).getByRole('button', { name: 'Keep going' })).toHaveFocus();
    await user.click(within(ask).getByRole('button', { name: 'Stop' }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('keeps the job going when the officer says Keep going', async () => {
    const onStop = vi.fn();
    const user = userEvent.setup();
    render(<JobProgressLine status="running" runningText="Reading the policy" onStop={onStop} />);
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    await user.click(screen.getByRole('button', { name: 'Keep going' }));
    expect(onStop).not.toHaveBeenCalled();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toHaveFocus();
  });

  it('shows the last progress message in a polite live line, or the running text before one arrives', () => {
    const { rerender } = render(<JobProgressLine status="running" runningText="Reading the policy" />);
    const line = screen.getByRole('status');
    expect(line).toHaveAttribute('aria-live', 'polite');
    expect(line).toHaveTextContent('Reading the policy');
    rerender(<JobProgressLine status="running" runningText="Reading the policy" last={{ type: 'progress', message: 'Read 3 clauses.' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Read 3 clauses.');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows a failure in the blocked style with a sign, and no Stop', () => {
    render(
      <JobProgressLine
        status="failed"
        runningText="Reading the policy"
        last={{ type: 'failed', message: 'The reading stopped.', kind: 'ai_error' }}
        onStop={() => {}}
      />,
    );
    const line = screen.getByRole('status');
    expect(line).toHaveTextContent('The reading stopped.');
    expect(line.querySelector('[data-slot="failed-sign"]')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument();
  });

  it('words a failure in the screen’s own sentence, with the screen’s buttons beside it', () => {
    render(
      <JobProgressLine
        status="failed"
        runningText="Writing the summary"
        last={{ type: 'failed', message: 'Bedrock took too long', kind: 'ai_timeout' }}
        failedText={(message) => `We couldn't write the summary: ${message}.`}
        actions={<button type="button">Try again</button>}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent("We couldn't write the summary: Bedrock took too long.");
    expect(screen.getByRole('status')).not.toContainElement(screen.getByRole('button', { name: 'Try again' }));
  });

  it('never shows the running text as a failure when the job failed without saying why', () => {
    render(<JobProgressLine status="failed" runningText="Reading the policy" last={{ type: 'progress', message: 'Read 3 clauses.' }} />);
    const line = screen.getByRole('status');
    expect(line).toHaveTextContent('The job stopped before it finished.');
    expect(line).not.toHaveTextContent('Reading the policy');
    expect(line).not.toHaveTextContent('Read 3 clauses.');
  });

  it('holds the stop question busy while the stop is being sent, so it can’t be confirmed twice', async () => {
    const onStop = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<JobProgressLine status="running" runningText="Testing" onStop={onStop} stopping={false} />);
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    await user.click(within(screen.getByRole('group')).getByRole('button', { name: 'Stop' }));
    expect(onStop).toHaveBeenCalledTimes(1);
    rerender(<JobProgressLine status="running" runningText="Testing" onStop={onStop} stopping />);
    const confirm = within(screen.getByRole('group', { name: 'Stop this job?' })).getByRole('button', { name: 'Stop' });
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await user.click(confirm);
    expect(onStop).toHaveBeenCalledTimes(1);
    // The stop failed: the question can be answered again.
    rerender(<JobProgressLine status="running" runningText="Testing" onStop={onStop} stopping={false} />);
    expect(within(screen.getByRole('group')).getByRole('button', { name: 'Stop' })).not.toHaveAttribute('aria-disabled');
  });

  it('closes an open stop question when the job ends, and doesn’t bring it back for the next job', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<JobProgressLine status="running" runningText="Testing" onStop={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.getByRole('group', { name: 'Stop this job?' })).toBeInTheDocument();
    rerender(<JobProgressLine status="done" runningText="Testing" onStop={() => {}} doneText="Test finished." />);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Test finished.');
    rerender(<JobProgressLine status="running" runningText="Testing" onStop={() => {}} />);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('says nothing while idle', () => {
    render(<JobProgressLine status="idle" runningText="Reading the policy" onStop={() => {}} />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
