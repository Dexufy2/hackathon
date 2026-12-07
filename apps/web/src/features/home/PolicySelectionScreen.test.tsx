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
    expect(screen.getByRole('link', { name: 'Back to Dashboard' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('heading', { level: 2, name: 'Upload a policy document' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Use a ready-to-use Malaysian policy' })).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /Sarawak Basic Necessities Contribution Policy \(SKAS\)/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Peninsular Malaysia Targeted Diesel Subsidy Policy \(BUDI MADANI\)/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /National Targeted Cost-of-Living Aid Policy \(STR & SARA\)/ })).toBeInTheDocument();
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
    expect(skasBtn).toHaveAttribute('aria-disabled', 'true');
    expect(skasBtn).toHaveTextContent('Opening');
    expect(budiBtn).toHaveAttribute('aria-disabled', 'true');
    expect(strBtn).toHaveAttribute('aria-disabled', 'true');

    await userEvent.click(budiBtn);
    expect(props.onSample).not.toHaveBeenCalled();

    const dropButton = screen.getByRole('button', { name: /Drop your policy document/ });
    expect(dropButton).toHaveAttribute('aria-disabled', 'true');
  });

  it('disables sample choices while an upload is starting', async () => {
    const { props } = renderScreen({ starting: { kind: 'upload', fileName: 'my-policy.pdf' } });
    expect(screen.getByText('Uploading my-policy.pdf')).toBeInTheDocument();
    const skasBtn = screen.getByRole('button', { name: /SKAS/ });
    expect(skasBtn).toHaveAttribute('aria-disabled', 'true');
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
