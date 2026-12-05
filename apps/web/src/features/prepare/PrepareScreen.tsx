import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClauseId, PolicyVersion } from '@civic/core';
import { Banner } from '@components/Banner/Banner';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import type { QuestionAnswer } from '@components/QuestionCard/QuestionCard';
import { Button } from '@components/ui/button';
import { prepareWords } from '@constants/copy';
import { PdfPagePane } from './PdfPagePane';
import { ReadingCheckBar, type BarJob } from './ReadingCheckBar';
import { ReadingPane, type ReadingFilter } from './ReadingPane';

// The Prepare screen: the reading check bar across the top, then the PDF's page (400 px, 336 at 1280) beside what the
// reader understood of each clause and its questions. It only draws what it is given and reports what the officer
// does; PrepareRoute fetches, saves and follows the reading job. Before anything is read, one panel holds the state:
// the reading under way, a refused file (such as a scan) with "Choose another file", or where to start.

const PDF_ACCEPT = '.pdf,application/pdf';

/** Asked when the officer leaves with typed words that aren't saved. */
export interface LeaveQuestion {
  clauseIds: string[];
  onLeave: () => void;
  onStay: () => void;
}

export interface PrepareScreenProps {
  /** The reading of the uploaded PDF (version 1), or null before one exists. */
  version: PolicyVersion | null;
  pdfName?: string;
  /** The confirmation record's words, such as "Confirmed the reading of version 1". */
  confirmedWhat?: string;
  job: BarJob;
  /** Why the last file was refused, such as the scan message, shown with "Choose another file". */
  uploadError?: string;
  /** The question whose answer is being saved. */
  saving?: string;
  answerError?: { questionId: string; message: string };
  confirming?: boolean;
  confirmError?: string;
  leave?: LeaveQuestion | null;
  onAnswer: (questionId: string, answer: QuestionAnswer) => void;
  onDraftChange: (questionId: string, text: string) => void;
  onConfirm: () => void;
  /** A PDF the officer chose here: after a refused file, to replace the PDF, or to try a failed reading again. */
  onFile: (file: File) => void;
  /** Tries a failed reading again; returns false when there is no file to try, so the screen asks for one. */
  onRetry: () => boolean;
  onNext: () => void;
}

/** Lays out Prepare: the check bar, any notice, then the PDF page beside the reading (or the one state panel). */
export function PrepareScreen(props: PrepareScreenProps) {
  const { version, job } = props;
  const picker = useRef<HTMLInputElement>(null);
  const view = useClauseView(version);
  const confirmed = version?.confirmedAt ? { what: props.confirmedWhat ?? prepareWords.confirmed, at: version.confirmedAt } : undefined;
  const chooseFile = () => picker.current?.click();

  return (
    <div className="flex h-full min-h-0 flex-col gap-gutter">
      <ReadingCheckBar
        model={version?.model ?? null}
        confirmed={confirmed}
        job={job}
        confirming={props.confirming}
        onChip={view.goToClause}
        onConfirm={props.onConfirm}
        onRetry={() => props.onRetry() || chooseFile()}
        onNext={props.onNext}
      />
      <Notices {...props} />
      {version ? (
        <div className="grid min-h-0 flex-1 grid-cols-[336px_minmax(0,1fr)] gap-gutter design:grid-cols-[400px_minmax(0,1fr)]">
          <PdfPagePane
            model={version.model}
            pdfName={props.pdfName}
            page={view.page}
            onPage={view.setPage}
            focusedClause={view.focused}
            onReplace={confirmed || job.state === 'running' ? undefined : chooseFile}
          />
          <ReadingPane
            version={version}
            filter={view.filter}
            onFilter={view.setFilter}
            focusedClause={view.focused}
            onFocusClause={view.focusClause}
            registerClause={view.registerClause}
            saving={props.saving}
            answerError={props.answerError}
            onAnswer={props.onAnswer}
            onDraftChange={props.onDraftChange}
          />
        </div>
      ) : (
        <div className="min-h-0 flex-1">
          <NoReadingPane job={job} uploadError={props.uploadError} onChooseFile={chooseFile} />
        </div>
      )}
      <input
        ref={picker}
        type="file"
        accept={PDF_ACCEPT}
        hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) props.onFile(file);
        }}
      />
    </div>
  );
}

/** Shows the notices between the bar and the panels: the leave question and a failed Confirm. */
function Notices({ leave, confirmError, uploadError, version }: PrepareScreenProps) {
  return (
    <div className="grid flex-none gap-2 empty:hidden">
      <InlineConfirm
        open={Boolean(leave)}
        title={prepareWords.leaveTitle}
        body={leave ? prepareWords.leaveBody(leave.clauseIds) : undefined}
        confirmLabel={prepareWords.leave}
        tone="destructive"
        onConfirm={() => leave?.onLeave()}
        onCancel={() => leave?.onStay()}
      />
      {confirmError && <Banner tone="blocked" title={confirmError} />}
      {version && uploadError && <Banner tone="blocked" title={uploadError} />}
    </div>
  );
}

interface NoReadingPaneProps {
  job: BarJob;
  uploadError?: string;
  onChooseFile: () => void;
}

/** Fills the reading panel before anything is read: the reading under way, a refused file, or where to start. */
function NoReadingPane({ job, uploadError, onChooseFile }: NoReadingPaneProps) {
  const chooseAnother = (
    <Button variant="outline" onClick={onChooseFile}>
      {prepareWords.chooseAnother}
    </Button>
  );
  const body = (() => {
    if (job.state === 'running') return <LoadingRows rows={4} />;
    if (uploadError) return <EmptyState title={uploadError} action={chooseAnother} />;
    if (job.state === 'failed') return <EmptyState title={prepareWords.nothingRead} />;
    return <EmptyState title={prepareWords.empty} />;
  })();
  return (
    <Pane header={<h2 className="text-title text-ink">{prepareWords.understood}</h2>}>
      {body}
    </Pane>
  );
}

/** Holds what the panels show: the filter, the PDF page, and the clause the officer is looking at. */
function useClauseView(version: PolicyVersion | null) {
  const [filter, setFilter] = useState<ReadingFilter>('all');
  const [chosenPage, setPage] = useState<number | null>(null);
  const [focused, setFocused] = useState<ClauseId | undefined>();
  const targets = useRef(new Map<ClauseId, HTMLElement>());
  const firstPage = version?.model.clauses[0]?.page ?? 1;

  /** Looks at one clause: outlines it on its PDF page. */
  const focusClause = (clauseId: ClauseId) => {
    setFocused(clauseId);
    const page = version?.model.clauses.find((clause) => clause.id === clauseId)?.page;
    if (page !== undefined) setPage(page);
  };

  return {
    filter,
    setFilter,
    page: chosenPage ?? firstPage,
    setPage,
    focused,
    focusClause,
    /** Takes the officer to a clause from its chip, switching the filter to All when it hides the clause. */
    goToClause: (clauseId: ClauseId) => {
      // Draw the clause first (the filter may hide it), then scroll to it and focus it.
      flushSync(() => {
        setFilter('all');
        focusClause(clauseId);
      });
      const target = targets.current.get(clauseId);
      target?.scrollIntoView?.({ block: 'start' });
      target?.focus({ preventScroll: true });
    },
    registerClause: (clauseId: ClauseId, element: HTMLElement | null) => {
      if (element) targets.current.set(clauseId, element);
      else targets.current.delete(clauseId);
    },
  };
}
