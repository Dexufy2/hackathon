import { useEffect, useRef, useState, type DragEvent } from 'react';
import { ArrowRight, Check, ExternalLink, FileText, FileUp } from 'lucide-react';
import { BrandMark } from '@components/BrandMark/BrandMark';
import { isAccepted } from '@components/FileDropzone/fileAccept';
import { Button } from '@components/ui/button';
import { homeWords, POLICY_ACCEPT } from '@constants/copy';
import { hostedWorkspace } from '@services/auth';
import { cn } from '@utils/cn';

const MiB = 1024 * 1024;
const formats: Record<string, { label: string; mime: string; limit: number }> = {
  pdf: { label: 'PDF document', mime: 'application/pdf', limit: 10 },
  docx: { label: 'DOCX document', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', limit: 10 },
  txt: { label: 'Text document', mime: 'text/plain', limit: 5 },
  md: { label: 'Markdown document', mime: 'text/plain', limit: 5 },
};

interface UploadDropzoneProps {
  onFile: (file: File) => void;
  uploading?: string;
  disabled?: boolean;
  error?: string;
}

export function UploadDropzone({ onFile, uploading, disabled = false, error }: UploadDropzoneProps) {
  const input = useRef<HTMLInputElement>(null);
  const [selection, setSelection] = useState<{ file: File; label: string; url?: string }>();
  const [dragging, setDragging] = useState(false);
  const [validation, setValidation] = useState<string>();
  const [changed, setChanged] = useState(false);
  const busy = disabled || uploading !== undefined;
  const url = selection?.url;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const select = (file?: File) => {
    if (!file || busy) return;
    const format = formats[file.name.split('.').at(-1)?.toLowerCase() ?? ''];
    if (!format || !isAccepted(file, POLICY_ACCEPT)) return setValidation(homeWords.wrongType);
    const limit = hostedWorkspace() ? 4 : format.limit;
    if (!file.size) return setValidation('Choose a document that contains data.');
    if (file.size > limit * MiB) return setValidation(`Choose a document of ${limit} MiB or less.`);
    setValidation(undefined);
    setChanged(true);
    setSelection({
      file,
      label: format.label,
      url: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file.slice(0, file.size, format.mime)) : undefined,
    });
  };

  const drop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragging(false);
    select(event.dataTransfer.files[0]);
  };

  return (
    <section
      aria-labelledby="upload-policy"
      data-dragging={dragging}
      onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
      onDragLeave={(event) => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
      onDrop={drop}
      className={cn('relative isolate overflow-hidden rounded-[10px] border p-6 transition-colors md:px-8',
        selection ? 'border-hairline bg-panel' : 'border-dashed border-signboard/35 bg-[#EAF0F7]',
        dragging && 'border-signboard bg-selected-soft')}
    >
      {!selection && (
        <div aria-hidden="true" className="pointer-events-none absolute -top-34 right-18 -z-10 grid size-110 place-items-center text-signboard opacity-[.04]">
          {[196, 292, 435].map((size) => <BrandMark key={size} part="ring" size={size} className="absolute" />)}
        </div>
      )}
      <div className="grid min-h-33 grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-5">
        <div className="grid h-20 place-items-center rounded-lg border border-hairline bg-panel text-signboard">
          {selection ? <FileText aria-hidden="true" className="size-8" strokeWidth={1.5} /> : <FileUp aria-hidden="true" className="size-8" strokeWidth={1.5} />}
        </div>
        <div className="min-w-0">
          {selection ? (
            <>
              <p role="status" className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-signboard"><Check aria-hidden="true" className="size-4" /> Document ready</p>
              <h2 id="upload-policy" className="break-words text-xl font-semibold text-ink">{selection.file.name}</h2>
              <p className="mt-1 text-sm text-ink-muted">{selection.label}</p>
              <div className="mt-2 flex items-center gap-4">
                {url && <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-signboard hover:underline">Preview document <ExternalLink aria-hidden="true" className="size-3.5" /></a>}
                <button type="button" disabled={busy} onClick={() => input.current?.click()} className="text-sm font-semibold text-signboard hover:underline disabled:opacity-50">Change document</button>
              </div>
            </>
          ) : (
            <>
              <h2 id="upload-policy" className="text-xl font-semibold text-ink">Upload your policy</h2>
              <p className="mt-1 text-sm text-ink">Drag and drop a draft or existing policy document.</p>
              <p className="mt-1 text-sm text-ink-muted">PDF, DOCX, TXT or Markdown</p>
            </>
          )}
        </div>
        {selection ? (
          <Button disabled={busy} onClick={() => { setValidation(undefined); setChanged(false); onFile(selection.file); }}>
            {uploading ? 'Preparing…' : <>Prepare policy <ArrowRight aria-hidden="true" /></>}
          </Button>
        ) : <Button disabled={busy} onClick={() => input.current?.click()}>Choose document</Button>}
      </div>
      {(validation || (!changed && error)) && <p role="alert" className="mt-2 text-sm font-semibold text-blocked">{validation || error}</p>}
      {uploading && <p role="status" className="mt-2 text-sm text-ink-muted">{homeWords.uploading(uploading)}</p>}
      <input ref={input} type="file" accept={POLICY_ACCEPT} hidden onChange={(event) => {
        select(event.currentTarget.files?.[0]);
        event.currentTarget.value = '';
      }} />
    </section>
  );
}
