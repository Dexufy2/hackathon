import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok, type ProjectResponse as Project } from '@civic/core';
import type { ProjectOutletContext } from '@domain/projects';
import type { Report } from '@domain/reports';
import { getReport, startReport } from '@services/reportApi';
import { ReportRoute } from './ReportRoute';
import { forgetSummaryJob } from './summaryJobMemory';

vi.mock('@services/reportApi', () => ({ getReport: vi.fn(), startReport: vi.fn() }));

/** A stand-in for the browser's EventSource that a test drives by hand. */
class FakeEventSource {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];
  readonly url: string;
  readyState = FakeEventSource.CONNECTING;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  close = vi.fn(() => {
    this.readyState = FakeEventSource.CLOSED;
  });

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  /** Opens the stream and delivers one event, as the API replays a job to a new connection. */
  deliver(event: unknown): void {
    this.readyState = FakeEventSource.OPEN;
    act(() => this.onopen?.(new Event('open')));
    act(() => this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(event) })));
  }
}

const PROJECT = {
  id: 'p1', name: 'SKAS 2026',
  versions: [{ number: 1, confirmedAt: '2026-12-05T00:00:00Z' }, { number: 2, confirmedAt: '2026-12-06T00:00:00Z' }],
  runs: [], issues: [], retests: [],
} as unknown as Project;

const SIGN_OFF = { title: 'Sign-off record', aiWritten: false, body: 'Nothing signed off yet.' };
const NOT_WRITTEN: Report = {
  sections: [{ title: 'Summary', aiWritten: true, body: '' }, SIGN_OFF],
  stale: false,
};
const WRITTEN: Report = {
  sections: [{ title: 'Summary', aiWritten: true, body: 'Two issues block older people.' }, SIGN_OFF],
  writtenAt: '2026-12-06T06:02:00.000Z',
  stale: false,
};

/** Builds the shell's outlet context, with spies for what the screen tells the shell. */
function makeContext(locked = false): ProjectOutletContext {
  return {
    project: PROJECT,
    reload: vi.fn(async () => ok({ ...PROJECT })),
    steps: { report: locked ? 'locked' : 'current' } as ProjectOutletContext['steps'],
    setStatusLine: vi.fn(),
  };
}

/** Renders the Report route under a stand-in for the project shell. */
function renderRoute(context: ProjectOutletContext, initialEntry = '/') {
  const router = createMemoryRouter(
    [{ path: '/', element: <Outlet context={context} />, children: [{ index: true, element: <ReportRoute /> }] }],
    { initialEntries: [initialEntry] },
  );
  return render(<RouterProvider router={router} />);
}

/** The most recently opened job stream. */
function latestStream(): FakeEventSource {
  const stream = FakeEventSource.instances.at(-1);
  if (!stream) throw new Error('No job stream was opened');
  return stream;
}

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.stubGlobal('EventSource', FakeEventSource);
});

afterEach(() => {
  forgetSummaryJob(PROJECT.id);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('ReportRoute', () => {
  it('loads the report and names the project and its version in the top bar', async () => {
    vi.mocked(getReport).mockResolvedValue(ok(WRITTEN));
    const context = makeContext();
    renderRoute(context);
    expect(await screen.findByRole('heading', { level: 2, name: 'Impact report for SKAS 2026' })).toBeInTheDocument();
    expect(getReport).toHaveBeenCalledWith('p1', 'en');
    expect(context.setStatusLine).toHaveBeenCalledWith('SKAS 2026, version 2');
    expect(screen.getByText(/Covers policy version 2, the latest confirmed reading · Summary written/)).toBeInTheDocument();
  });

  it('says it couldn’t read the report when the answer isn’t one, and reads it again on Try again', async () => {
    vi.mocked(getReport).mockResolvedValueOnce(ok({} as Report)).mockResolvedValueOnce(ok(WRITTEN));
    const user = userEvent.setup();
    renderRoute(makeContext());
    expect(await screen.findByText("We couldn't load the report.")).toBeInTheDocument();
    expect(screen.getByText("Couldn't read the server's answer. Try again.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Two issues block older people.')).toBeInTheDocument();
  });

  it('leads back to the latest open step before the report: Issues when Results is still locked', async () => {
    vi.mocked(getReport).mockResolvedValue(ok(WRITTEN));
    const context = {
      ...makeContext(),
      steps: { test: 'done', issues: 'done', retest: 'locked', report: 'current' } as ProjectOutletContext['steps'],
    };
    const user = userEvent.setup();
    const router = createMemoryRouter(
      [
        { path: '/', element: <Outlet context={context} />, children: [{ index: true, element: <ReportRoute /> }] },
        { path: '/projects/p1/issues', element: <p>The issues</p> },
      ],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);
    const bar = await screen.findByRole('region', { name: 'Save the report' });
    await user.click(within(bar).getByRole('button', { name: 'Back to Issues' }));
    expect(await screen.findByText('The issues')).toBeInTheDocument();
  });

  it('asks the API for nothing while the report is locked', async () => {
    renderRoute(makeContext(true));
    expect(await screen.findByText('Run a test to unlock.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Population' })).toHaveAttribute('href', '/projects/p1/population');
    expect(getReport).not.toHaveBeenCalled();
  });

  it('writes the summary, follows the job, then reads the report and project again', async () => {
    vi.mocked(getReport).mockResolvedValueOnce(ok(NOT_WRITTEN)).mockResolvedValueOnce(ok(WRITTEN));
    vi.mocked(startReport).mockResolvedValue(ok({ jobId: 'j-1' }));
    const context = makeContext();
    const user = userEvent.setup();
    renderRoute(context);
    await user.click(await screen.findByRole('button', { name: 'Write the summary' }));
    expect(startReport).toHaveBeenCalledWith('p1', 'en');
    expect(await screen.findByText('Writing the summary from the verified results')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save as PDF' })).toBeDisabled();
    expect(latestStream().url).toContain('/api/jobs/j-1/events');

    latestStream().deliver({ type: 'done', data: { writtenAt: WRITTEN.writtenAt } });
    expect(await screen.findByText('Two issues block older people.')).toBeInTheDocument();
    expect(context.reload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Save as PDF' })).toBeEnabled();
  });

  it('shows the API’s refusal to start the summary as it is', async () => {
    vi.mocked(getReport).mockResolvedValue(ok(NOT_WRITTEN));
    vi.mocked(startReport).mockResolvedValue(fail('Run the tests first.'));
    const user = userEvent.setup();
    renderRoute(makeContext());
    await user.click(await screen.findByRole('button', { name: 'Write the summary' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Run the tests first.');
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('reads the report again when the summary fails', async () => {
    vi.mocked(getReport).mockResolvedValue(ok(NOT_WRITTEN));
    vi.mocked(startReport).mockResolvedValue(ok({ jobId: 'j-2' }));
    const context = makeContext();
    const user = userEvent.setup();
    renderRoute(context);
    await user.click(await screen.findByRole('button', { name: 'Write the summary' }));
    await screen.findByText('Writing the summary from the verified results');
    latestStream().deliver({ type: 'failed', message: 'The AI did not answer in time.', kind: 'timeout' });
    expect(
      await screen.findByText("We couldn't write the summary: The AI did not answer in time. The rest of the report is ready to save."),
    ).toBeInTheDocument();
    await waitFor(() => expect(context.reload).toHaveBeenCalledTimes(1));
    expect(getReport).toHaveBeenCalledTimes(2);
  });

  it('picks a running summary job up again when the officer comes back to the screen', async () => {
    vi.mocked(getReport).mockResolvedValue(ok(NOT_WRITTEN));
    vi.mocked(startReport).mockResolvedValue(ok({ jobId: 'j-3' }));
    const user = userEvent.setup();
    const first = renderRoute(makeContext());
    await user.click(await screen.findByRole('button', { name: 'Write the summary' }));
    await screen.findByText('Writing the summary from the verified results');
    first.unmount();

    renderRoute(makeContext());
    expect(await screen.findByText('Writing the summary from the verified results')).toBeInTheDocument();
    expect(latestStream().url).toContain('/api/jobs/j-3/events');
    expect(startReport).toHaveBeenCalledTimes(1);
  });

  it('scrolls and focuses the requested section once the report loads', async () => {
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true, writable: true });
    try {
      const report: Report = {
        sections: [
          { title: 'Summary', aiWritten: true, body: 'Summary.' },
          { title: 'Policy and versions', aiWritten: false, body: 'Version 1.' },
          { title: 'Who was tested', aiWritten: false, body: '7 citizens.' },
          { title: 'Issues by severity', aiWritten: false, body: '0 issues.' },
          { title: 'Examples', aiWritten: false, body: 'None.' },
          { title: 'Changes and retest results', aiWritten: false, body: 'None.' },
          { title: 'What we did not test', aiWritten: false, body: 'Reached 46 of 52 situations.' },
        ],
        stale: false,
      };
      vi.mocked(getReport).mockResolvedValue(ok(report));
      renderRoute(makeContext(), '/?section=what-we-did-not-test');
      const heading = await screen.findByRole('heading', { level: 3, name: '7 What we did not test' });
      // Focus moves in an effect after the heading renders, so wait for it rather than racing it.
      await waitFor(() => expect(heading).toHaveFocus());
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    } finally {
      if (original) Object.defineProperty(Element.prototype, 'scrollIntoView', original);
      else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  describe('in Bahasa Malaysia', () => {
    const WRITTEN_MS: Report = {
      sections: [{ title: 'Summary', aiWritten: true, body: 'Dua isu menyekat warga emas.' }, SIGN_OFF],
      writtenAt: '2026-12-06T07:00:00.000Z',
      stale: false,
    };

    /** Answers each language with its own report. */
    function answerByLanguage(malay: Report = WRITTEN_MS): void {
      vi.mocked(getReport).mockImplementation(async (_id, language) => ok(language === 'ms' ? malay : WRITTEN));
    }

    it('switches to Bahasa Malaysia, reads its own summary, and keeps the choice in the address', async () => {
      answerByLanguage();
      const user = userEvent.setup();
      const context = makeContext();
      const router = createMemoryRouter(
        [{ path: '/', element: <Outlet context={context} />, children: [{ index: true, element: <ReportRoute /> }] }],
        { initialEntries: ['/?section=summary'] },
      );
      render(<RouterProvider router={router} />);
      expect(await screen.findByText('Two issues block older people.')).toBeInTheDocument();
      await user.click(screen.getByRole('radio', { name: 'Bahasa Malaysia' }));
      expect(await screen.findByRole('heading', { level: 2, name: 'Laporan Impak Dasar: SKAS 2026' })).toBeInTheDocument();
      expect(await screen.findByText('Dua isu menyekat warga emas.')).toBeInTheDocument();
      expect(screen.queryByText('Two issues block older people.')).not.toBeInTheDocument();
      expect(getReport).toHaveBeenLastCalledWith('p1', 'ms');
      expect(router.state.location.search).toBe('?section=summary&lang=ms');
      expect(screen.getByRole('radio', { name: 'Bahasa Malaysia' })).toBeChecked();

      await user.click(screen.getByRole('radio', { name: 'English' }));
      expect(await screen.findByText('Two issues block older people.')).toBeInTheDocument();
      expect(router.state.location.search).toBe('?section=summary');
    });

    it('never shows the English summary under Bahasa Malaysia headings while the Bahasa Malaysia one is read', async () => {
      let answerMalay = (_report: Report): void => {};
      vi.mocked(getReport).mockImplementation((_id, language) => (language === 'ms'
        ? new Promise((resolve) => { answerMalay = (report) => resolve(ok(report)); })
        : Promise.resolve(ok(WRITTEN))));
      const user = userEvent.setup();
      renderRoute(makeContext());
      expect(await screen.findByText('Two issues block older people.')).toBeInTheDocument();
      await user.click(screen.getByRole('radio', { name: 'Bahasa Malaysia' }));
      expect(screen.queryByText('Two issues block older people.')).not.toBeInTheDocument();
      act(() => answerMalay(NOT_WRITTEN));
      expect(await screen.findByText('Ringkasan belum ditulis. Tekan Tulis ringkasan.')).toBeInTheDocument();
      expect(screen.queryByText('Two issues block older people.')).not.toBeInTheDocument();
    });

    it('opens in Bahasa Malaysia from the address and writes the summary in Bahasa Malaysia', async () => {
      vi.mocked(getReport).mockResolvedValueOnce(ok(NOT_WRITTEN)).mockResolvedValueOnce(ok(WRITTEN_MS));
      vi.mocked(startReport).mockResolvedValue(ok({ jobId: 'j-ms' }));
      const context = makeContext();
      const user = userEvent.setup();
      renderRoute(context, '/?lang=ms');
      await user.click(await screen.findByRole('button', { name: 'Tulis ringkasan' }));
      expect(startReport).toHaveBeenCalledWith('p1', 'ms');
      latestStream().deliver({ type: 'done', data: { writtenAt: WRITTEN_MS.writtenAt, language: 'ms' } });
      expect(await screen.findByText('Dua isu menyekat warga emas.')).toBeInTheDocument();
      expect(getReport).toHaveBeenNthCalledWith(1, 'p1', 'ms');
      expect(getReport).toHaveBeenNthCalledWith(2, 'p1', 'ms');
      expect(screen.getByRole('button', { name: 'Simpan sebagai PDF' })).toBeEnabled();
    });
  });
});
