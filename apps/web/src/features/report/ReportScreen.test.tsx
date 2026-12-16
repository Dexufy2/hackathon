import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportWords } from '@constants/copy';
import type { ReportSection } from '@domain/reports';
import { ReportScreen } from './ReportScreen';

const SUMMARY: ReportSection = { title: 'Summary', aiWritten: true, body: 'Two issues block older people.', list: ['Add a counter route to clause 10.'] };
const NINE: ReportSection[] = [
  SUMMARY,
  {
    title: 'Policy and versions', aiWritten: false, body: 'skas.pdf has 2 versions.',
    table: { columns: ['Version', 'Confirmed'], rows: [['Version 1', '5 Dec 2026, 08:00'], ['Version 2', '6 Dec 2026, 09:30']] },
  },
  {
    title: 'Who was tested', aiWritten: false, body: 'We tested 7 citizens on version 2.',
    table: { columns: ['Test citizens', 'Can claim', 'Blocked', 'Total'], rows: [['Everyone', '5', '2', '7']] },
  },
  { title: 'Issues by severity', aiWritten: false, body: '2 issues: 1 critical, 1 medium, 0 low. 0 are fixed.' },
  {
    title: 'Examples', aiWritten: false, body: 'One test person for each issue.',
    table: { columns: ['Issue', 'Outcome', 'Clause'], rows: [['CZ-001', 'Blocked', 'Clause 10'], ['CZ-002', 'Blocked at the counter', 'Clause 4']] },
  },
  { title: 'Changes and retest results', aiWritten: false, body: 'No changes retested yet.' },
  { title: 'What we did not test', aiWritten: false, body: 'Test citizens reached 46 of 52 situations.', list: ['Someone who earns exactly the limit.'] },
  { title: 'Limits of the evidence', aiWritten: false, body: 'Read the results with these limits in mind.', list: ['Every test citizen is synthetic.'] },
  { title: 'Sign-off record', aiWritten: false, body: 'Nothing signed off yet.' },
];

const WRITTEN = { sections: NINE, writtenAt: '2026-12-06T06:02:00.000Z', stale: false };
const NOT_WRITTEN = { sections: [{ ...SUMMARY, body: '', list: undefined }, ...NINE.slice(1)], stale: false };

const ORIGINAL_SCROLL = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');

/** Stubs Element.prototype.scrollIntoView for the current test; afterEach restores it. */
function stubScrollIntoView() {
  const scrollIntoView = vi.fn();
  Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true, writable: true });
  return scrollIntoView;
}

afterEach(() => {
  if (ORIGINAL_SCROLL) Object.defineProperty(Element.prototype, 'scrollIntoView', ORIGINAL_SCROLL);
  else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  vi.restoreAllMocks();
});

describe('ReportScreen', () => {
  it('labels AI-written sections', () => {
    render(<ReportScreen report={{ sections: [{ title: 'Summary', aiWritten: true, body: 'x' }] }} />);
    expect(screen.getByText('Suggested by AI')).toBeVisible();
  });

  it('keys the AI mark on the aiWritten flag, never on the section name', () => {
    render(
      <ReportScreen
        report={{ sections: [{ title: 'Summary', aiWritten: false, body: 'Written by code.' }, { title: 'Limits', aiWritten: true, body: 'Written by the AI.' }] }}
      />,
    );
    const marked = screen.getByRole('group', { name: 'Suggested by AI' });
    expect(marked).toHaveTextContent('Written by the AI.');
    expect(marked).not.toHaveTextContent('Written by code.');
    const printLine = within(marked).getByText(reportWords.aiPrintLine);
    expect(printLine).toBeInTheDocument();
    expect(printLine).toHaveClass('report-print-only');
    expect(printLine).toHaveTextContent(/may be wrong/i);
    expect(printLine).toHaveTextContent(/original policy/i);
    const contents = screen.getByRole('navigation', { name: 'Report contents' });
    expect(within(contents).getByRole('button', { name: '1 Summary' })).toBeInTheDocument();
    expect(within(contents).getByRole('button', { name: '2 Limits Written by AI' })).toBeInTheDocument();
  });

  it('shows the nine sections in order, with the bodies, lists and tables the API gave', () => {
    render(<ReportScreen report={WRITTEN} projectName="SKAS 2026" versionNumber={2} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Impact report for SKAS 2026' })).toBeInTheDocument();
    expect(screen.queryByText('9 sections')).not.toBeInTheDocument();
    const titles = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(titles).toEqual(NINE.map((section, index) => `${index + 1} ${section.title}`));
    expect(screen.getByText('Add a counter route to clause 10.')).toBeInTheDocument();
    const versions = screen.getByRole('table', { name: /Policy and versions/ });
    expect(within(versions).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Version', 'Confirmed']);
    expect(within(versions).getByRole('cell', { name: '6 Dec 2026, 09:30' })).toBeInTheDocument();
  });

  it('pairs an outcome word in a table with its sign, and leaves other text alone', () => {
    render(<ReportScreen report={WRITTEN} />);
    const examples = screen.getByRole('table', { name: /Examples/ });
    const blocked = within(examples).getByRole('cell', { name: 'Blocked' });
    expect(blocked.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    const plain = within(examples).getByRole('cell', { name: 'Blocked at the counter' });
    expect(plain.querySelector('svg')).toBeNull();
    const tested = screen.getByRole('table', { name: /Who was tested/ });
    expect(within(tested).getByRole('columnheader', { name: 'Can claim' }).querySelector('svg')).not.toBeNull();
  });

  it('says the summary is not written yet, without an AI mark over text the AI did not write', () => {
    render(<ReportScreen report={NOT_WRITTEN} />);
    expect(screen.getByText("The summary isn't written yet. Press Write the summary.")).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Suggested by AI' })).not.toBeInTheDocument();
  });

  it('writes the first summary at once, from the pinned bar, with no AI-usage notice', async () => {
    const onWrite = vi.fn();
    const user = userEvent.setup();
    render(<ReportScreen report={NOT_WRITTEN} onWrite={onWrite} />);
    const bar = screen.getByRole('region', { name: 'Save the report' });
    expect(within(bar).getByText("The summary isn't written yet.")).toBeInTheDocument();
    const write = within(bar).getByRole('button', { name: 'Write the summary' });
    expect(write).not.toHaveAccessibleDescription();
    expect(screen.queryByText(/Uses AI/)).not.toBeInTheDocument();
    await user.click(write);
    expect(onWrite).toHaveBeenCalledTimes(1);
  });

  it('asks before it writes the summary again, with Cancel focused', async () => {
    const onWrite = vi.fn();
    const user = userEvent.setup();
    render(<ReportScreen report={WRITTEN} onWrite={onWrite} />);
    await user.click(screen.getByRole('button', { name: 'Write the summary' }));
    expect(onWrite).not.toHaveBeenCalled();
    const ask = screen.getByRole('group', { name: 'Write the summary again?' });
    expect(ask).toHaveAccessibleDescription('The current summary and recommendations are replaced.');
    expect(within(ask).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(within(ask).getByRole('button', { name: 'Write it again' }));
    expect(onWrite).toHaveBeenCalledTimes(1);
  });

  it('says when the summary is out of date and offers to write it again', async () => {
    const onWrite = vi.fn();
    const user = userEvent.setup();
    render(<ReportScreen report={{ ...WRITTEN, stale: true }} onWrite={onWrite} />);
    expect(
      screen.getByText('The summary is out of date: the results changed after it was written. Press Write the summary to write it again.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Write the summary' }));
    await user.click(screen.getByRole('button', { name: 'Write it again' }));
    expect(onWrite).toHaveBeenCalledTimes(1);
  });

  it('saves as a PDF through the browser’s print', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const user = userEvent.setup();
    render(<ReportScreen report={WRITTEN} />);
    await user.click(screen.getByRole('button', { name: 'Save as PDF' }));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('holds Save as PDF back and shows the inline StageLoader while the summary is being written', () => {
    render(<ReportScreen report={NOT_WRITTEN} job={{ status: 'running', last: { type: 'progress', message: 'Writing the summary.' } }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Writing the summary from the verified results');
    expect(screen.getByRole('heading', { name: 'Writing executive summary' })).toBeInTheDocument();
    expect(screen.getByText('Analysing verified test results & microsimulation')).toBeInTheDocument();
    expect(screen.getByText('Drafting plain-English executive summary')).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Save as PDF' });
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription('Wait for the summary to finish.');
  });

  it('words a failed summary in one sentence, and keeps the report ready to save', () => {
    const message = 'The AI budget for this app is used up. Raise CIVIC_SPEND_LIMIT_USD in .env to continue.';
    render(<ReportScreen report={NOT_WRITTEN} job={{ status: 'failed', last: { type: 'failed', message, kind: 'budget' } }} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      "We couldn't write the summary: The AI budget for this app is used up. Raise CIVIC_SPEND_LIMIT_USD in .env to continue. The rest of the report is ready to save.",
    );
    expect(screen.getByRole('button', { name: 'Save as PDF' })).toBeEnabled();
  });

  it('shows the API’s refusal to start as it is', () => {
    render(<ReportScreen report={NOT_WRITTEN} startError="Wait for the test run to finish." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Wait for the test run to finish.');
  });

  it('jumps to a section from the contents and moves focus to its heading', async () => {
    const scrollIntoView = stubScrollIntoView();
    const user = userEvent.setup();
    render(<ReportScreen report={WRITTEN} />);
    await user.click(screen.getByRole('button', { name: '7 What we did not test' }));
    const heading = screen.getByRole('heading', { level: 3, name: '7 What we did not test' });
    expect(heading).toHaveAttribute('id', 'what-we-did-not-test');
    expect(heading).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
  });

  it('jumps to the requested sectionId once on load without stealing focus on later re-renders', () => {
    const scrollIntoView = stubScrollIntoView();
    const { rerender } = render(<ReportScreen report={WRITTEN} sectionId="what-we-did-not-test" />);
    const heading = screen.getByRole('heading', { level: 3, name: '7 What we did not test' });
    expect(heading).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });

    const save = screen.getByRole('button', { name: 'Save as PDF' });
    save.focus();
    rerender(<ReportScreen report={{ ...WRITTEN, stale: true }} sectionId="what-we-did-not-test" />);
    expect(save).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('lets the keyboard scroll the sheet', () => {
    render(<ReportScreen report={WRITTEN} />);
    expect(screen.getByRole('region', { name: 'Report sheet' })).toHaveAttribute('tabindex', '0');
  });

  it('shows the locked line before the first test run', () => {
    render(<ReportScreen locked />);
    expect(screen.getByText('Run a test to unlock.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save as PDF' })).not.toBeInTheDocument();
  });

  it('shows still rows while the report loads, and the reason with Try again when it fails', async () => {
    const onRetryLoad = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<ReportScreen />);
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    rerender(<ReportScreen loadError="Can't reach the Civic Zero server." onRetryLoad={onRetryLoad} />);
    expect(screen.getByText("We couldn't load the report.")).toBeInTheDocument();
    expect(screen.getByText("Can't reach the Civic Zero server.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetryLoad).toHaveBeenCalledTimes(1);
  });

  it('renders PopulationImpactCard above the nine report sections without adding any h3 headings', () => {
    render(
      <ReportScreen
        report={{
          ...WRITTEN,
          populationImpact: {
            sampleSize: 100,
            totalHouseholds: 1_000_000,
            statesIncluded: ['SGR'],
            dataYear: 2024,
            overall: {
              eligible: { pct: 55.0, households: 550_000, sampleCount: 55 },
              blocked: { pct: 25.0, households: 250_000, sampleCount: 25 },
              notCovered: { pct: 15.0, households: 150_000, sampleCount: 15 },
              unclear: { pct: 5.0, households: 50_000, sampleCount: 5 },
            },
            byState: [],
            vulnerableGroups: [],
          },
        }}
        projectName="SKAS 2026"
        versionNumber={2}
      />,
    );
    expect(screen.getByRole('region', { name: 'Weighted population impact' })).toBeInTheDocument();
    expect(screen.getByText('550,000 households')).toBeInTheDocument();
    const titles = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(titles).toEqual(NINE.map((section, index) => `${index + 1} ${section.title}`));
  });

  it('words the report estimate as an upper bound when every household was assumed to qualify', () => {
    const none = { pct: 0, households: 0, sampleCount: 0 };
    render(
      <ReportScreen
        report={{
          ...WRITTEN,
          populationImpact: {
            sampleSize: 100, totalHouseholds: 1_000_000, statesIncluded: ['SGR'], dataYear: 2024, byState: [], vulnerableGroups: [],
            overall: { eligible: none, blocked: { pct: 25.0, households: 250_000, sampleCount: 25 }, notCovered: none, unclear: { pct: 75.0, households: 750_000, sampleCount: 75 } },
            assumedCoverage: { unchecked: ['Vehicle ownership'], households: 1_000_000, pct: 100, blockedHouseholds: 250_000 },
          },
        }}
        projectName="BUDI MADANI"
        versionNumber={1}
      />,
    );
    const card = screen.getByRole('region', { name: 'Weighted population impact' });
    expect(within(card).getByText('Up to 250,000 households (25.0%) could face barriers if they qualify.')).toBeInTheDocument();
    expect(within(card).getByText("Can't be estimated: who qualifies can't be checked")).toBeInTheDocument();
  });

  it('shows the AI notice once when the report is displayed', () => {
    render(<ReportScreen report={WRITTEN} projectName="SKAS 2026" versionNumber={2} />);
    expect(
      screen.getAllByText('Answers are written by AI and may be wrong. Check the clause in the original policy.'),
    ).toHaveLength(1);
  });
});
