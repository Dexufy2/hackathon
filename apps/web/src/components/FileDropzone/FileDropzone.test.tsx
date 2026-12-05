import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FileDropzone } from './FileDropzone';

const PROMPT = 'Drop a policy PDF here, or choose a file';
const pdf = new File(['%PDF-1.7'], 'policy.pdf', { type: 'application/pdf' });
const notes = new File(['hello'], 'notes.txt', { type: 'text/plain' });

/** Finds the hidden file input behind the zone. */
function fileInput(): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('The zone has no file input');
  return input;
}

describe('FileDropzone', () => {
  it('refuses a dropped file of the wrong type with a plain line', () => {
    const onFile = vi.fn();
    render(<FileDropzone accept=".pdf" prompt={PROMPT} onFile={onFile} />);
    fireEvent.drop(screen.getByRole('button', { name: PROMPT }), { dataTransfer: { files: [notes] } });
    expect(onFile).not.toHaveBeenCalled();
    expect(screen.getByText('Choose a PDF file.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: PROMPT })).toHaveAccessibleDescription('Choose a PDF file.');
  });

  it('names the accepted type in a plain word, whether the screen gave an extension or a MIME type', () => {
    render(<FileDropzone accept="text/csv,.csv" prompt="Drop your list here, or choose a file" onFile={() => {}} />);
    fireEvent.drop(screen.getByRole('button', { name: 'Drop your list here, or choose a file' }), { dataTransfer: { files: [notes] } });
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a CSV file.');
  });

  it('refuses a chosen file of the wrong type too, with the screen’s own words when given', async () => {
    const onFile = vi.fn();
    const user = userEvent.setup({ applyAccept: false });
    render(<FileDropzone accept=".pdf" prompt={PROMPT} onFile={onFile} wrongTypeText="Only PDF files can be tested for now." />);
    await user.upload(fileInput(), notes);
    expect(onFile).not.toHaveBeenCalled();
    expect(screen.getByText('Only PDF files can be tested for now.')).toBeInTheDocument();
  });

  it('hands over a file of the right type, chosen or dropped', async () => {
    const onFile = vi.fn();
    const user = userEvent.setup();
    render(<FileDropzone accept=".pdf" prompt={PROMPT} onFile={onFile} />);
    await user.upload(fileInput(), pdf);
    expect(onFile).toHaveBeenCalledWith(pdf);
    fireEvent.drop(screen.getByRole('button', { name: PROMPT }), { dataTransfer: { files: [pdf] } });
    expect(onFile).toHaveBeenCalledTimes(2);
  });

  it('is one labelled button that opens the file picker', async () => {
    const user = userEvent.setup();
    render(<FileDropzone accept=".csv" prompt="Drop your list here, or choose a file" onFile={() => {}} />);
    const pick = vi.spyOn(fileInput(), 'click');
    await user.click(screen.getByRole('button', { name: 'Drop your list here, or choose a file' }));
    expect(pick).toHaveBeenCalledTimes(1);
    expect(fileInput()).toHaveAttribute('accept', '.csv');
  });

  it('shows when a file is dragged over it', () => {
    render(<FileDropzone accept=".pdf" prompt={PROMPT} onFile={() => {}} />);
    const zone = screen.getByRole('button', { name: PROMPT });
    fireEvent.dragOver(zone, { dataTransfer: { files: [] } });
    expect(zone).toHaveAttribute('data-dragging', 'true');
    // Moving over the zone's own icon fires dragleave on the zone; it is still being dragged over.
    const intoIcon = createEvent.dragLeave(zone);
    Object.defineProperty(intoIcon, 'relatedTarget', { value: zone.querySelector('svg') });
    fireEvent(zone, intoIcon);
    expect(zone).toHaveAttribute('data-dragging', 'true');
    fireEvent.dragLeave(zone);
    expect(zone).toHaveAttribute('data-dragging', 'false');
  });

  it('says what it is doing while busy and takes no file', async () => {
    const onFile = vi.fn();
    const user = userEvent.setup();
    render(<FileDropzone accept=".pdf" prompt={PROMPT} onFile={onFile} busy busyText="Uploading policy.pdf" />);
    const zone = screen.getByRole('button', { name: PROMPT });
    expect(zone).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Uploading policy.pdf');
    const pick = vi.spyOn(fileInput(), 'click');
    await user.click(zone);
    fireEvent.drop(zone, { dataTransfer: { files: [pdf] } });
    expect(pick).not.toHaveBeenCalled();
    expect(onFile).not.toHaveBeenCalled();
  });

  it('shows the screen’s error line', () => {
    render(<FileDropzone accept=".pdf" prompt={PROMPT} onFile={() => {}} error="We couldn't upload this file." />);
    expect(screen.getByRole('button', { name: PROMPT })).toHaveAccessibleDescription("We couldn't upload this file.");
  });
});
