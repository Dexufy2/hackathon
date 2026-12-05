import { useId, useRef, useState, type ReactNode } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { FACT_LABELS, FactKeySchema, type FactKey } from '@civic/core';
import { FileDropzone } from '@components/FileDropzone/FileDropzone';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { populationWords } from '@constants/copy';
import type { OwnListView } from './populationTypes';

// The own-list panel: a CSV drop zone, which shrinks to a file line once the list is loaded, then a table saying what
// each column holds: the column, a few sample values and a dropdown of fact names in plain words, pre-filled with the
// API's guessMapping. Replacing a loaded list asks first. The rows themselves stay on this computer: the file goes only
// to the local API.

const w = populationWords;
const SAMPLE_COUNT = 3;

export interface CsvMappingProps {
  list: OwnListView;
  /** Start testing, at the end of the action bar. */
  action?: ReactNode;
}

/** Shows the drop zone, or the loaded list's file line and its column mapping table. */
export function CsvMapping({ list, action }: CsvMappingProps) {
  const headingId = useId();
  const loaded = list.fileName !== null;
  return (
    <Pane
      aria-labelledby={headingId}
      bodyClassName={loaded ? 'p-0' : undefined}
      header={
        <>
          <h2 id={headingId} className="text-title text-ink">{w.yourList}</h2>
          {list.fileName !== null && <FileLine fileName={list.fileName} list={list} />}
        </>
      }
      actions={action}
    >
      {loaded ? (
        <MappingTable list={list} />
      ) : (
        <FileDropzone
          accept=".csv"
          prompt={w.dropPrompt}
          onFile={list.onUpload}
          busy={list.uploading !== null}
          busyText={list.uploading !== null ? w.uploading(list.uploading) : undefined}
          error={list.uploadError ?? undefined}
          wrongTypeText={w.notCsv}
          className="h-full"
        />
      )}
    </Pane>
  );
}

/** Shows the loaded file's name, the saved row count for an earlier list, and Replace the list with its question. */
function FileLine({ fileName, list }: { fileName: string; list: OwnListView }) {
  const [asking, setAsking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirmId = useId();
  const rows = list.check.status === 'done' ? list.check.summary.rowCount : list.savedRows;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <FileSpreadsheet aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
      <span className="min-w-0 truncate text-body font-semibold text-ink">{fileName}</span>
      {list.preview === null && list.savedRows !== null && <span className="text-table text-ink-muted">{w.savedRows(list.savedRows)}</span>}
      <Button
        ref={trigger}
        variant="outline"
        size="sm"
        className="ml-auto"
        aria-expanded={asking}
        aria-controls={confirmId}
        onClick={() => setAsking(true)}
      >
        {w.replaceList}
      </Button>
      <InlineConfirm
        id={confirmId}
        open={asking}
        title={w.replaceTitle(fileName)}
        body={w.replaceBody(rows)}
        confirmLabel={w.replaceList}
        tone="destructive"
        returnFocusRef={trigger}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          list.onClear();
        }}
      />
    </div>
  );
}

/** Lists each column with its sample values and the fact it holds; a list saved earlier shows its mapped columns only. */
function MappingTable({ list }: { list: OwnListView }) {
  const { preview } = list;
  const columns = preview ? preview.headers : Object.keys(list.mapping);
  return (
    <>
      {!preview && <p className="px-4 pt-3 text-table text-ink-muted">{w.samplesGone}</p>}
      <table className="w-full table-fixed border-collapse text-table">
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
            <tr key={`${index}-${column}`} className="border-b border-hairline">
              <th scope="row" className="truncate px-4 py-2 text-left font-semibold text-ink" title={column}>{column}</th>
              {preview && <SamplesCell samples={samplesOf(preview.preview, index)} />}
              <td className="px-4 py-2">
                <FactSelect column={column} fact={factOf(list.mapping, column)} onChange={(fact) => list.onMappingChange(column, fact)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** Draws one sticky header cell of the mapping table. */
function HeaderCell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th scope="col" className={['sticky top-0 z-10 border-b border-hairline bg-subtle px-4 py-2 text-left font-semibold text-ink-muted', className].filter(Boolean).join(' ')}>
      {children}
    </th>
  );
}

/** Shows a column's sample values on one line; long ones are cut short, and show in full on focus. */
function SamplesCell({ samples }: { samples: string }) {
  return (
    <td className="px-4 py-2 text-ink">
      <span tabIndex={samples ? 0 : undefined} title={samples} className="block truncate rounded-tag focus:whitespace-normal focus:break-words">
        {samples}
      </span>
    </td>
  );
}

/** Offers "Not used" and every fact in plain words, as a native dropdown named after its column. */
function FactSelect({ column, fact, onChange }: { column: string; fact: FactKey | null; onChange: (fact: FactKey | null) => void }) {
  return (
    <select
      aria-label={`${w.factHeader}: ${column}`}
      value={fact ?? ''}
      onChange={(event) => {
        const picked = FactKeySchema.safeParse(event.target.value);
        onChange(picked.success ? picked.data : null);
      }}
      className="h-8 w-full min-w-0 cursor-pointer rounded-control border border-control bg-panel px-2 text-table text-ink"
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
