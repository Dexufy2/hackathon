import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClauseId, PolicyVersion } from '@civic/core';
import { Banner } from '@components/Banner/Banner';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { isAccepted } from '@components/FileDropzone/fileAccept';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Pane } from '@components/Pane/Pane';
import type { QuestionAnswer } from '@components/QuestionCard/QuestionCard';
import { StageLoader } from '@components/StageLoader/StageLoader';
import { Button } from '@components/ui/button';
import { homeWords, POLICY_ACCEPT, prepareWords } from '@constants/copy';
import { PdfPagePane } from './PdfPagePane';
import { ReadingCheckBar, type BarJob } from './ReadingCheckBar';
import { ReadingPane, type ReadingFilter } from './ReadingPane';
import { buildReadingStage } from './readingProgress';
import { scrollIntoPanel } from './scrollIntoPanel';

// The Prepare screen: the reading check bar across the top, then a fluid two-column workspace with the naturally
// scrolling reading & questions column taking primary width beside a sticky PDF page reference panel on desktop.
// Pure presentation; PrepareRoute handles fetching, saving, and following the reading job.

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
  /** The clauses whose questions hold Clarify words that aren't saved; Confirm waits for them. */
  unsavedClauses?: string[];
  confirming?: boolean;
  /** While a Confirm that timed out is checked again. */
  stillConfirming?: boolean;
  confirmError?: string;
  leave?: LeaveQuestion | null;
  onAnswer: (questionId: string, answer: QuestionAnswer) => void;
  onDraftChange: (questionId: string, text: string) => void;
  onConfirm: () => void;
  /** A PDF the officer chose here: after a refused file, to replace the PDF, or to try a failed reading again. */
  onFile: (file: File) => void;
  /** Sends the last file chosen here again, after a failed reading. */
  onRetry: () => void;
  /** Whether there is a file to send again. Without one, a failed reading of a new project asks for a file, and a
   * failed replacement offers only "Replace the PDF", which asks first. */
  canRetry?: boolean;
  onNext: () => void;
}

/** Lays out Prepare: the check bar, any notice, then the reading beside the sticky PDF reference (or state panel). */
export function PrepareScreen(props: PrepareScreenProps) {
  const { version, job } = props;
  const picker = useRef<HTMLInputElement>(null);
  const [wrongType, setWrongType] = useState(false);
  const view = useClauseView(version);
  const confirmed = version?.confirmedAt ? { what: props.confirmedWhat ?? prepareWords.confirmed, at: version.confirmedAt } : undefined;
  const refusal = wrongType ? homeWords.wrongType : props.uploadError;
  /** Opens the file picker for a new policy PDF. */
  const chooseFile = () => picker.current?.click();
  /** Takes a file from the picker: an accepted policy document goes to onFile, anything else is refused with Home's line. */
  const takeFile = (file: File) => {
    const accepted = isAccepted(file, POLICY_ACCEPT);
    setWrongType(!accepted);
    if (accepted) props.onFile(file);
  };
  const retry = props.canRetry ? props.onRetry : version ? undefined : chooseFile;
  const readingStage = job.state === 'running' ? buildReadingStage(job, { pdfName: props.pdfName, replacing: Boolean(version) }) : null;

  return (
    <div className="flex flex-col gap-gutter">
      <ReadingCheckBar
        model={version?.model ?? null}
        confirmed={confirmed}
        job={job}
        unsavedClauses={props.unsavedClauses}
        confirming={props.confirming}
        stillConfirming={props.stillConfirming}
        onChip={view.goToClause}
        onConfirm={props.onConfirm}
        onRetry={retry}
        onNext={props.onNext}
      />
      <Notices {...props} uploadError={refusal} />
      {version ? (
        <>
          {readingStage && <StageLoader {...readingStage} variant="inline" />}
          <div className="grid grid-cols-1 items-start gap-gutter split:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)]">
            <ReadingPane
              version={version}
              filter={view.filter}
              onFilter={view.setFilter}
              focusedClause={view.focused}
              onFocusClause={view.focusClause}
              registerClause={view.registerClause}
              saving={props.saving}
              confirming={props.confirming}
              answerError={props.answerError}
              onAnswer={props.onAnswer}
              onDraftChange={props.onDraftChange}
            />
            <PdfPagePane
              model={version.model}
              pdfName={props.pdfName}
              page={view.page}
              onPage={view.setPage}
              focusedClause={view.focused}
              onReplace={confirmed || job.state === 'running' ? undefined : chooseFile}
            />
          </div>
        </>
      ) : readingStage ? (
        <StageLoader {...readingStage} variant="stage" />
      ) : (
        <NoReadingPane job={job} uploadError={refusal} onChooseFile={chooseFile} />
      )}
      <input
        ref={picker}
        type="file"
        accept={POLICY_ACCEPT}
        hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) takeFile(file);
        }}
      />
    </div>
  );
}

/** Shows the notices between the bar and the panels: the leave question and a failed Confirm. */
function Notices({ leave, confirmError, uploadError, version }: PrepareScreenProps) {
  return (
    <div className="grid gap-3 empty:hidden">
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

/** Fills the reading panel before anything is read: a refused file, a stopped reading, or where to start. */
function NoReadingPane({ job, uploadError, onChooseFile }: NoReadingPaneProps) {
  const chooseAnother = (
    <Button variant="outline" onClick={onChooseFile}>
      {prepareWords.chooseAnother}
    </Button>
  );
  const body = (() => {
    if (uploadError) return <EmptyState title={uploadError} body={prepareWords.readingUsesAi} action={chooseAnother} />;
    // Try again in the check bar says reading again uses AI, so this says only that nothing was read.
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
      if (!target) return;
      scrollIntoPanel(target);
      target.focus({ preventScroll: true });
    },
    /** Keeps each clause's row, so its chip can find it; a row that goes is forgotten. */
    registerClause: (clauseId: ClauseId, element: HTMLElement | null) => {
      if (element) targets.current.set(clauseId, element);
      else targets.current.delete(clauseId);
    },
  };
}
