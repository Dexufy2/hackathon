import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PolicySelectionScreen, type PolicySelectionScreenProps } from './PolicySelectionScreen';
import { SAMPLE_POLICIES } from './samplePolicies';

function renderScreen(changes: Partial<PolicySelectionScreenProps> = {}) {
  const props: PolicySelectionScreenProps = {
    samples: SAMPLE_POLICIES,
    starting: null,
    onFile: vi.fn(),
    onSample: vi.fn(),
    ...changes,
  };
  return {
    ...render(
      <MemoryRouter>
        <PolicySelectionScreen {...props} />
      </MemoryRouter>,
    ),
    props,
  };
}

describe('PolicySelectionScreen', () => {
  it('links back to the Dashboard and renders the upload dropzone and all three Malaysian policies', () => {
    renderScreen();
    expect(screen.getByRole('link', { name: 'Back to Workspace' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('heading', { level: 2, name: 'Upload your policy' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Explore existing policies' })).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /Sarawak Basic Necessities Contribution Policy \(SKAS\)/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Peninsular Malaysia Targeted Diesel Subsidy Policy \(BUDI MADANI\)/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /National Targeted Cost-of-Living Aid Policy \(STR & SARA\)/ })).toBeInTheDocument();
  });

  it('selects a document without starting and prepares only the replacement on confirmation', async () => {
    const user = userEvent.setup();
    const { props, container } = renderScreen();
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const first = new File(['policy'], 'draft.txt', { type: 'text/plain' });
    const replacement = new File(['revised policy'], 'revision.md', { type: 'text/markdown' });
    await user.upload(input, first);
    expect(screen.getByText('Document ready')).toBeVisible();
    expect(props.onFile).not.toHaveBeenCalled();
    await user.upload(input, replacement);
    expect(screen.getByRole('heading', { name: replacement.name })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Prepare policy' }));
    expect(props.onFile).toHaveBeenCalledExactlyOnceWith(replacement);
  });

  it('calls onSample when a ready-to-use policy is chosen', async () => {
    const { props } = renderScreen();
    await userEvent.click(screen.getByRole('button', { name: /BUDI MADANI/ }));
    expect(props.onSample).toHaveBeenCalledOnce();
    expect(props.onSample).toHaveBeenCalledWith(SAMPLE_POLICIES[1]);
  });

  it('marks the opening sample busy, disables other samples and the dropzone, and ignores clicks while starting', async () => {
    const { props } = renderScreen({ starting: { kind: 'sample', sampleId: 'skas' } });
    const skasBtn = screen.getByRole('button', { name: /SKAS/ });
    const budiBtn = screen.getByRole('button', { name: /BUDI MADANI/ });
    const strBtn = screen.getByRole('button', { name: /STR & SARA/ });

    expect(skasBtn).toHaveAttribute('aria-busy', 'true');
    expect(skasBtn).toBeDisabled();
    expect(skasBtn).toHaveTextContent('Opening');
    expect(budiBtn).toBeDisabled();
    expect(strBtn).toBeDisabled();

    await userEvent.click(budiBtn);
    expect(props.onSample).not.toHaveBeenCalled();

    const dropButton = screen.getByRole('button', { name: /Choose document/ });
    expect(dropButton).toBeDisabled();
  });

  it('disables sample choices while an upload is starting', async () => {
    const { props } = renderScreen({ starting: { kind: 'upload', fileName: 'my-policy.pdf' } });
    expect(screen.getByText('Uploading my-policy.pdf')).toBeInTheDocument();
    const skasBtn = screen.getByRole('button', { name: /SKAS/ });
    expect(skasBtn).toBeDisabled();
    await userEvent.click(skasBtn);
    expect(props.onSample).not.toHaveBeenCalled();
  });

  it('shows a per-choice alert when starting a sample fails', () => {
    renderScreen({
      sampleError: { sampleId: 'str-sara', message: 'Could not open National Targeted Cost-of-Living Aid Policy (STR & SARA). The file answered 404.' },
    });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('The file answered 404.');
    const strBtn = screen.getByRole('button', { name: /STR & SARA/ });
    expect(strBtn).toHaveAttribute('aria-describedby', alert.id);
  });
});
