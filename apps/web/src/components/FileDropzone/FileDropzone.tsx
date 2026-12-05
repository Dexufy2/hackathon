import { useId, useRef, useState, type DragEvent } from 'react';
import { FileUp, OctagonAlert } from 'lucide-react';
import { fileWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { acceptWords, isAccepted } from './fileAccept';

// The place to hand the app a file: drop it on the zone, or press the zone (one labelled button) to open the file
// picker. A file of the wrong type is refused with a plain line inside the zone. Used for the policy PDF on Home and
// the household CSV on Population. While busy it says what it is doing and takes no file.

export interface FileDropzoneProps {
  /** The input's accept list, such as ".pdf" or ".csv". Dropped files are checked against it too. */
  accept: string;
  /** The zone's name and visible line, such as "Drop a policy PDF here, or choose a file". */
  prompt: string;
  onFile: (file: File) => void;
  busy?: boolean;
  /** What the zone says while busy, such as "Uploading policy.pdf". */
  busyText?: string;
  /** The screen's own error line, such as "We couldn't upload this file. …". */
  error?: string;
  /** The line for a refused file; left out, it is built from accept in plain words, as in "Choose a PDF file." */
  wrongTypeText?: string;
  /** Classes for the zone's frame, such as its height. */
  className?: string;
}

/** Shows a drop zone that is also a button opening the file picker, and hands over a file of an accepted type. */
export function FileDropzone({ accept, prompt, onFile, busy = false, busyText, error, wrongTypeText, className }: FileDropzoneProps) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [refused, setRefused] = useState(false);
  const promptId = useId();
  const messageId = useId();
  const message = refused ? (wrongTypeText ?? fileWords.wrongType(acceptWords(accept))) : error;

  /** Refuses a file of the wrong type with the line, or hands an accepted one over. */
  const take = (file: File | undefined) => {
    if (!file || busy) return;
    const accepted = isAccepted(file, accept);
    setRefused(!accepted);
    if (accepted) onFile(file);
  };

  /** Keeps the browser from opening a dragged file, and shows that the zone will take it. */
  const onDragOver = (event: DragEvent) => {
    event.preventDefault();
    if (!busy) setDragging(true);
  };

  /** Stops showing the drag once it leaves the zone; moving between the zone's own parts doesn't count. */
  const onDragLeave = (event: DragEvent) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDragging(false);
  };

  /** Takes the first dropped file instead of letting the browser open it. */
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    take(event.dataTransfer?.files?.[0]);
  };

  return (
    <div
      data-dragging={dragging}
      onDragEnter={onDragOver}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        'flex min-h-40 flex-col gap-2 rounded-panel border-2 border-dashed border-control bg-panel p-2',
        'data-[dragging=true]:border-solid data-[dragging=true]:border-signboard data-[dragging=true]:bg-selected-soft',
        className,
      )}
    >
      <button
        type="button"
        data-dragging={dragging}
        aria-labelledby={promptId}
        aria-describedby={message ? messageId : undefined}
        aria-disabled={busy || undefined}
        onClick={() => {
          if (!busy) input.current?.click();
        }}
        className="flex min-h-0 flex-1 cursor-pointer flex-col items-center justify-center gap-3 rounded-control px-6 py-6 text-center hover:bg-panel-hover aria-disabled:cursor-progress aria-disabled:hover:bg-transparent data-[dragging=true]:hover:bg-transparent"
      >
        <FileUp aria-hidden="true" className={cn('size-8 shrink-0', dragging ? 'text-signboard' : 'text-ink-muted')} />
        <span id={promptId} className="max-w-[48ch] text-title text-ink">
          {prompt}
        </span>
        <span
          aria-hidden="true"
          className="inline-flex h-10 items-center rounded-control border border-control bg-panel px-4 text-[15px] font-semibold text-ink"
        >
          {fileWords.chooseFile}
        </span>
      </button>
      <p role="status" className="px-4 text-center text-table text-ink-muted">
        {busy ? busyText : null}
      </p>
      {message && (
        <p id={messageId} role="alert" className="flex items-start justify-center gap-2 px-4 pb-2 text-table font-semibold text-blocked">
          <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {message}
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        tabIndex={-1}
        onChange={(event) => {
          take(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </div>
  );
}
