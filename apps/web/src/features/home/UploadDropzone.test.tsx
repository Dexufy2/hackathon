import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { UploadDropzone } from './UploadDropzone';

/** A PDF of the given size in MiB. */
function pdfOf(mib: number): File {
  return new File([new Uint8Array(Math.round(mib * 1024 * 1024))], 'policy.pdf', { type: 'application/pdf' });
}

/** Picks a file through the hidden file input. */
function pick(container: HTMLElement, file: File) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

describe('UploadDropzone', () => {
  it('refuses a document over 4 MiB, the most the API takes, and accepts one under it', () => {
    const { container } = render(<UploadDropzone onFile={vi.fn()} />);
    pick(container, pdfOf(5));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a document of 4 MiB or less.');
    pick(container, pdfOf(3));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
