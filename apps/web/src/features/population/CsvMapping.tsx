import { useId, useRef, useState, type ReactNode } from 'react';
import { FileSpreadsheet, OctagonAlert, ShieldCheck } from 'lucide-react';
import { FACT_LABELS, FactKeySchema, type FactKey } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { FileDropzone } from '@components/FileDropzone/FileDropzone';
import { isAccepted } from '@components/FileDropzone/fileAccept';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Pane } from '@components/Pane/Pane';
import { populationWords } from '@constants/copy';
import type { OwnListView } from './populationTypes';

// The own-list panel: a CSV drop zone, which shrinks to a file line once the list is loaded, then a table saying what
// each column holds: the column, a few sample values and a dropdown of fact names in plain words, pre-filled with the
// API's guessMapping. Replacing a loaded list starts from the new file, then asks; confirming uploads it, which
// overwrites the stored rows and drops the saved mapping. If that upload fails, the old list stays. The panel's foot
// says how the list is handled: stored with the policy check on the Civic Zero server, and never sent to the AI.

const w = populationWords;
const SAMPLE_COUNT = 3;
const CSV = '.csv';

export interface CsvMappingProps {
  list: OwnListView;
}

/** Shows the drop zone, or the loaded list's file line and its column mapping table. */
export function CsvMapping({ list }: CsvMappingProps) {
  const headingId = useId();
  const loaded = list.fileName !== null;
  return (
    <Pane
      aria-labelledby={headingId}
      bodyClassName={loaded ? 'p-0' : undefined}
      header={
        <>
          <h2 id={headingId} className="text-title text-ink">{w.yourList}</h2>
          {list.fileName === null && <p className="mt-0.5 text-table text-ink-muted">{w.listLead}</p>}
          {list.fileName !== null && <FileLine fileName={list.fileName} list={list} />}
        </>
      }
      actions={<PrivacyNote />}
    >
      {loaded ? (
        <MappingTable list={list} />
      ) : (
        <FileDropzone
          accept={CSV}
          prompt={w.dropPrompt}
          onFile={list.onUpload}
          busy={list.uploading !== null}
          busyText={list.uploading !== null ? w.uploading(list.uploading) : undefined}
          error={list.uploadError ?? undefined}
          wrongTypeText={w.notCsv}
          className="min-h-[220px]"
        />
      )}
    </Pane>
  );
}

/** Says how the uploaded list is handled, truthfully: where it is stored, and that its rows never reach the AI. */
function PrivacyNote() {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex w-full items-start gap-3">
      <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-signboard" />
      <div className="min-w-0">
        <h3 id={headingId} className="text-table font-semibold text-ink">{w.privacyTitle}</h3>
        <ul className="mt-1 grid gap-0.5">
          {w.privacyLines.map((line) => (
            <li key={line} className="text-table text-ink-muted">{line}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Shows the loaded file's name, the saved row count for an earlier list, and Replace the list: it opens the file
 * picker, then asks before the new file is uploaded over the old one, and says how the upload went. */
function FileLine({ fileName, list }: { fileName: string; list: OwnListView }) {
  const [next, setNext] = useState<File | null>(null);
  const [refused, setRefused] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const confirmId = useId();
  const rows = list.check.status === 'done' ? list.check.summary.rowCount : list.savedRows;

  /** Holds a picked CSV until the officer confirms the replacement; another file type is refused with the plain line. */
  const pick = (file: File | undefined) => {
    if (!file) return;
    const accepted = isAccepted(file, CSV);
    setRefused(!accepted);
    setNext(accepted ? file : null);
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <FileSpreadsheet aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
      <span className="min-w-0 truncate text-body font-semibold text-ink">{fileName}</span>
      {list.preview === null && list.savedRows !== null && <span className="text-table text-ink-muted">{w.savedRows(list.savedRows)}</span>}
      <ActionWithReason
        ref={trigger}
        label={w.replaceList}
        variant="secondary"
        size="sm"
        className="ml-auto"
        busy={list.uploading !== null}
        aria-expanded={next !== null}
        aria-controls={confirmId}
        onClick={() => picker.current?.click()}
      />
      <input
        ref={picker}
        type="file"
        accept={CSV}
        hidden
        tabIndex={-1}
        onChange={(event) => {
          pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <UploadLine uploading={list.uploading} error={refused ? w.notCsv : list.uploadError} />
      <InlineConfirm
        id={confirmId}
        open={next !== null}
        title={w.replaceTitle(fileName)}
        body={w.replaceBody(rows)}
        confirmLabel={w.replaceList}
        tone="destructive"
        returnFocusRef={trigger}
        onCancel={() => setNext(null)}
        onConfirm={() => {
          if (next) list.onUpload(next);
          setNext(null);
        }}
      />
    </div>
  );
}

/** Says which file is uploading over the loaded list, or why it couldn't be, on a line of its own. */
function UploadLine({ uploading, error }: { uploading: string | null; error: string | null }) {
  if (uploading !== null) return <p role="status" className="basis-full text-table text-ink-muted">{w.uploading(uploading)}</p>;
  if (error === null) return null;
  return (
    <p role="alert" className="flex basis-full items-start gap-2 text-table font-semibold text-blocked">
      <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {error}
    </p>
  );
}

/** Lists each column with its sample values and the fact it holds; a list saved earlier shows its mapped columns only. */
function MappingTable({ list }: { list: OwnListView }) {
  const { preview, columns } = list;
  const held = list.uploading !== null;
  return (
    <div className="overflow-x-auto">
      {!preview && <p className="px-5 pt-4 text-table text-ink-muted design:px-6">{w.samplesGone}</p>}
      <table className="w-full min-w-[480px] table-fixed border-collapse text-table">
        <caption className="sr-only">{w.mappingLabel}</caption>
        <thead>
          <tr>
            <HeaderCell className="w-[30%]">{w.columnHeader}</HeaderCell>
            {preview && <HeaderCell>{w.samplesHeader}</HeaderCell>}
            <HeaderCell className="w-[38%]">{w.factHeader}</HeaderCell>
          </tr>
        </thead>
        <tbody>
          {columns.map((column, index) => (
            <tr key={`${index}-${column}`} className="border-b border-hairline last:border-b-0">
              <th scope="row" className="truncate px-5 py-3 text-left font-semibold text-ink design:px-6" title={column}>{column}</th>
              {preview && <SamplesCell samples={samplesOf(preview.preview, index)} />}
              <td className="px-5 py-3 design:px-6">
                <FactSelect column={column} fact={factOf(list.mapping, column)} disabled={held} onChange={(fact) => list.onMappingChange(column, fact)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Draws one sticky header cell of the mapping table. */
function HeaderCell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th scope="col" className={['border-b border-hairline bg-subtle px-5 py-3 text-left font-semibold text-ink-muted design:px-6', className].filter(Boolean).join(' ')}>
      {children}
    </th>
  );
}

/** Shows a column's sample values on one line; long ones are cut short, and show in full on focus. */
function SamplesCell({ samples }: { samples: string }) {
  return (
    <td className="px-5 py-3 text-ink design:px-6">
      <span tabIndex={samples ? 0 : undefined} title={samples} className="block truncate rounded-tag focus:whitespace-normal focus:break-words">
        {samples}
      </span>
    </td>
  );
}

interface FactSelectProps {
  column: string;
  fact: FactKey | null;
  /** True while a new file uploads over this list, so the mapping can't change under it. */
  disabled: boolean;
  onChange: (fact: FactKey | null) => void;
}

/** Offers "Not used" and every fact in plain words, as a native dropdown named after its column. */
function FactSelect({ column, fact, disabled, onChange }: FactSelectProps) {
  return (
    <select
      aria-label={`${w.factHeader}: ${column}`}
      value={fact ?? ''}
      disabled={disabled}
      onChange={(event) => {
        const picked = FactKeySchema.safeParse(event.target.value);
        onChange(picked.success ? picked.data : null);
      }}
      className="h-8 w-full min-w-0 cursor-pointer rounded-control border border-control bg-panel px-2 text-table text-ink disabled:cursor-progress disabled:bg-disabled disabled:text-disabled-ink"
    >
      <option value="">{w.notUsed}</option>
      {FactKeySchema.options.map((key) => (
        <option key={key} value={key}>{FACT_LABELS[key]}</option>
      ))}
    </select>
  );
}

/** Takes the first few non-blank values of one column from the preview rows, joined with commas. */
function samplesOf(rows: readonly string[][], column: number): string {
  const values = rows.map((row) => (row[column] ?? '').trim()).filter((value) => value !== '');
  return values.slice(0, SAMPLE_COUNT).join(', ');
}

/** Finds the fact a column holds, or null when it is not used; a column named like an object key never matches by accident. */
function factOf(mapping: Record<string, FactKey>, column: string): FactKey | null {
  return Object.hasOwn(mapping, column) ? (mapping[column] ?? null) : null;
}
