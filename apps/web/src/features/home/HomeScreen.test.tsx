import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { HomeScreen, type HomeScreenProps } from './HomeScreen';

/** Home's props with an empty, loaded list and spy handlers, changed by the given fields. */
function props(fields: Partial<HomeScreenProps> = {}): HomeScreenProps {
  return { tests: [], listStatus: 'ready', onFile: vi.fn(), onOpenExample: vi.fn(), onRetryList: vi.fn(), ...fields };
}

/** Draws Home inside a router, since each past test is a link. */
function renderHome(fields: Partial<HomeScreenProps> = {}) {
  return render(
    <MemoryRouter>
      <HomeScreen {...props(fields)} />
    </MemoryRouter>,
  );
}

describe('HomeScreen', () => {
  it('offers the policy PDF drop zone first, says its reading uses AI, then offers the example', async () => {
    const onOpenExample = vi.fn();
    renderHome({ onOpenExample });
    const buttons = screen.getAllByRole('button');
    expect(buttons[0]).toHaveAccessibleName('Drop your policy document here (PDF, DOCX, TXT, or MD), or choose a file');
    expect(buttons[1]).toHaveAccessibleName('Open the SKAS 2026 example');
    expect(screen.getByText('Reading the PDF uses AI · adds to Spent so far (USD).')).toBeInTheDocument();
    await userEvent.click(buttons[1]!);
    expect(onOpenExample).toHaveBeenCalledOnce();
  });

  it('hands over supported policy files (.pdf, .docx, .txt, .md), and refuses any other file with the plain line', async () => {
    const onFile = vi.fn();
    const { container } = renderHome({ onFile });
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    await userEvent.upload(input, new File(['a,b'], 'people.csv', { type: 'text/csv' }), { applyAccept: false });
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a PDF, DOCX, TXT, or Markdown policy file.');
    expect(onFile).not.toHaveBeenCalled();

    await userEvent.upload(input, new File(['png'], 'scan.png', { type: 'image/png' }), { applyAccept: false });
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a PDF, DOCX, TXT, or Markdown policy file.');
    expect(onFile).not.toHaveBeenCalled();

    const supported = [
      new File(['%PDF-1.7'], 'policy.pdf', { type: 'application/pdf' }),
      new File(['docx'], 'policy.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
      new File(['1. Policy'], 'policy.txt', { type: 'text/plain' }),
      new File(['# Policy'], 'policy.md', { type: 'text/markdown' }),
    ];
    for (const file of supported) {
      await userEvent.upload(input, file);
      expect(onFile).toHaveBeenCalledWith(file);
    }
    expect(onFile).toHaveBeenCalledTimes(supported.length);
  });

  it('says what it is uploading, and why an upload failed', () => {
    const { unmount } = renderHome({ uploading: 'policy.pdf' });
    expect(screen.getByText('Uploading policy.pdf')).toBeInTheDocument();
    unmount();
    renderHome({ uploadError: "We couldn't upload this file. Check the app is running, then try again." });
    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't upload this file. Check the app is running, then try again.");
  });

  it('says where past policy checks will appear before there are any', () => {
    renderHome();
    expect(screen.getByText('Your policy checks will appear here.')).toBeInTheDocument();
  });

  it('lists each past policy check with its name, day and current step, opening the project', () => {
    renderHome({
      tests: [
        { id: 'p-2', name: 'SKAS 2026 example', createdAt: '2026-12-06T03:00:00.000Z', step: 'issues' },
        { id: 'p-1', name: 'Bantuan Tunai', createdAt: '2026-12-05T03:00:00.000Z', step: 'prepare' },
      ],
    });
    expect(screen.getByText('2 policy checks')).toBeInTheDocument();
    const rows = screen.getAllByRole('link');
    expect(rows[0]).toHaveAttribute('href', '/projects/p-2');
    expect(rows[0]).toHaveTextContent('SKAS 2026 example');
    expect(rows[0]).toHaveTextContent('6 Dec 2026');
    expect(rows[0]).toHaveTextContent('Current step: Issues');
    expect(rows[1]).toHaveTextContent('Current step: Prepare');
  });

  it('offers Try again when the list could not load', async () => {
    const onRetryList = vi.fn();
    renderHome({ listStatus: 'failed', onRetryList });
    expect(screen.getByText("We couldn't load your policy checks. Check the app is running, then try again.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetryList).toHaveBeenCalledOnce();
  });

  it('shows the 3-phase, 7-step journey map matching the rail step names including Results', () => {
    renderHome();
    const map = screen.getByRole('region', { name: 'How a policy check works' });
    expect(map).toHaveTextContent('Set up');
    expect(map).toHaveTextContent('Find problems');
    expect(map).toHaveTextContent('Fix and report');
    for (const label of ['Prepare', 'Population', 'Test', 'Issues', 'Refine', 'Results', 'Report']) {
      expect(map).toHaveTextContent(label);
    }
  });
});
