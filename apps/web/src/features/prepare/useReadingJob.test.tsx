import { act, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ok, type ProjectResponse as Project, type Result } from '@civic/core';
import type { JobEventsState } from '@hooks/useJobEvents';
import { uploadPolicy } from '@services/policyApi';
import { useReadingJob } from './useReadingJob';

let feed: JobEventsState = { events: [], status: 'idle' };
vi.mock('@hooks/useJobEvents', () => ({ useJobEvents: (jobId: string | null) => (jobId ? feed : { events: [], status: 'idle' }) }));
vi.mock('@services/policyApi', () => ({ uploadPolicy: vi.fn() }));

const reload = vi.fn(async (): Promise<Result<Project>> => ok({} as Project));

/** Shows the hook's job state, whether it can retry, and the address's search, so a test can read them. */
function ReadingJobProbe() {
  const reading = useReadingJob('p1', reload);
  return (
    <>
      <p data-testid="job">{reading.job.state}</p>
      <p data-testid="retry">{String(reading.canRetry)}</p>
      <button type="button" onClick={() => void reading.upload(new File(['%PDF'], 'policy.pdf', { type: 'application/pdf' }))}>
        Upload
      </button>
    </>
  );
}

/** Opens the probe at a Prepare address in a data router. */
function openAt(url: string) {
  const router = createMemoryRouter([{ path: '/projects/:id/prepare', element: <ReadingJobProbe /> }], { initialEntries: [url] });
  render(<RouterProvider router={router} />);
  return router;
}

afterEach(() => {
  feed = { events: [], status: 'idle' };
  window.sessionStorage.clear();
  vi.clearAllMocks();
});

describe('useReadingJob', () => {
  it('drops ?job= once the job has ended, keeping its failure on screen, so a reload never replays it', async () => {
    const failed = { type: 'failed' as const, kind: 'connection_lost', message: 'The live link broke.' };
    feed = { events: [failed], status: 'failed', last: failed };
    const router = openAt('/projects/p1/prepare?job=j1');
    await vi.waitFor(() => expect(router.state.location.search).toBe(''));
    expect(screen.getByTestId('job')).toHaveTextContent('failed');
    expect(reload).toHaveBeenCalled();
    expect(window.sessionStorage.length).toBe(0);
  });

  it('can retry only once a file was chosen here', async () => {
    vi.mocked(uploadPolicy).mockResolvedValue(ok({ jobId: 'j2' }));
    feed = { events: [], status: 'running' };
    const router = openAt('/projects/p1/prepare');
    expect(screen.getByTestId('retry')).toHaveTextContent('false');
    await act(async () => {
      screen.getByRole('button', { name: 'Upload' }).click();
    });
    expect(screen.getByTestId('retry')).toHaveTextContent('true');
    expect(router.state.location.search).toBe('?job=j2');
  });
});
