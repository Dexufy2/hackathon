import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClauseId, PolicyVersion } from '@civic/core';
import { AiNotice } from '@components/AiNotice/AiNotice';
import { Banner } from '@components/Banner/Banner';
import { FileDropzone } from '@components/FileDropzone/FileDropzone';
import { isAccepted } from '@components/FileDropzone/fileAccept';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Pane } from '@components/Pane/Pane';
import { StageLoader } from '@components/StageLoader/StageLoader';
import { homeWords, POLICY_ACCEPT, prepareWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { ConfirmFooter } from './ConfirmFooter';
import { DocumentViewer } from './DocumentViewer';
import { unsavedOf, type PendingAnswer, type QuestionAnswer } from './pendingAnswers';
import { prepareLocalWords } from './prepareCopy';
import { ReadingStatus, type BarJob } from './ReadingStatus';
import { buildReadingStage } from './readingProgress';
import { ReviewPanel } from './ReviewPanel';
import { nextOpenQuestion, reviewCounts } from './reviewFacts';
import { SummaryStrip } from './SummaryStrip';
import { useReviewView } from './useReviewView';

// Step 1, "Review policy interpretation": review by exception, verify by evidence, confirm before simulation. The
// summary strip counts clauses, rules and open questions; the review column opens on what needs attention, beside
// the original document; the footer keeps clarification progress next to Confirm & continue. Pure presentation:
// PrepareRoute handles fetching, saving, and following the reading job.

/** Asked when the officer leaves with an answer that isn't saved. */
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
  /** The project's latest version number; above the reading's own, the footer says where the later versions came from. */
  latestVersion?: number;
  job: BarJob;
  /** Why the last file was refused, such as the scan message, shown with "Choose another file". */
  uploadError?: string;
  /** The question whose answer is being saved. */
  saving?: string;
  answerError?: { questionId: string; message: string };
  /** The clauses whose clarifications hold an answer that isn't saved; Confirm waits for them. */
  unsavedClauses?: string[];
  confirming?: boolean;
  /** While a Confirm that timed out is checked again. */
  stillConfirming?: boolean;
  confirmError?: string;
  leave?: LeaveQuestion | null;
  onAnswer: (questionId: string, answer: QuestionAnswer) => void;
  /** Reports, per question, the answer chosen but not saved ('' when none), for the leave guard and Confirm. */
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

/** Lays out the review: lead line, job status, summary strip, notices, review beside document, then the footer. */
export function PrepareScreen(props: PrepareScreenProps) {
  const { version, job } = props;
  const picker = useRef<HTMLInputElement>(null);
  const [wrongType, setWrongType] = useState(false);
  const view = useReviewView(version);
  const answers = useClarifications(props, view);
  const confirmed = version?.confirmedAt ? { what: props.confirmedWhat ?? prepareWords.confirmed, at: version.confirmedAt } : undefined;
  const laterVersion = version && props.latestVersion && props.latestVersion > version.number ? props.latestVersion : undefined;
  const refusal = wrongType ? homeWords.wrongType : props.uploadError;
  /** Opens the file picker for a new policy document. */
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
    // flex-1 fills the page's height, so while the first reading runs its loader centres between the status line and
    // the footer.
    <div className="flex flex-1 flex-col gap-gutter">
      <ReadingStatus job={job} onRetry={retry} />
      {version && <SummaryStrip counts={reviewCounts(version.model)} confirmed={Boolean(confirmed)} />}
      <Notices {...props} uploadError={refusal} />
      {version ? (
        <>
          <AiNotice />
          {readingStage && <StageLoader {...readingStage} variant="inline" />}
          <div
            className={cn(
              'grid grid-cols-1 items-start gap-gutter',
              view.documentShown && 'split:grid-cols-[minmax(0,1.3fr)_minmax(340px,1fr)]',
            )}
          >
            <ReviewPanel
              version={version}
              view={view}
              pending={answers.pending}
              onPending={answers.setPending}
              saving={props.saving}
              confirming={props.confirming}
              answerError={props.answerError}
              onSave={answers.save}
              onEditInterpretation={answers.edit}
            />
            {view.documentShown && (
              <DocumentViewer
                model={version.model}
                pdfName={props.pdfName}
                page={view.page}
                onPage={view.setPage}
                focusedClause={view.focused}
                highlightedClause={view.highlighted}
                zoom={view.zoom}
                onZoom={view.setZoom}
                onHide={() => view.setDocumentShown(false)}
                registerPassage={view.registerPassage}
                onReplace={confirmed || job.state === 'running' ? undefined : chooseFile}
              />
            )}
          </div>
        </>
      ) : readingStage ? (
        <StageLoader {...readingStage} variant="stage" />
      ) : (
        <NoReadingPane job={job} uploadError={refusal} onFile={takeFile} />
      )}
      <ConfirmFooter
        model={version?.model ?? null}
        confirmed={confirmed}
        versionNote={confirmed && version && laterVersion ? prepareLocalWords.versionNote(version.number, laterVersion) : undefined}
        job={job}
        unsavedClauses={props.unsavedClauses}
        confirming={props.confirming}
        stillConfirming={props.stillConfirming}
        onConfirm={props.onConfirm}
        onNext={props.onNext}
      />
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

/** Shows the notices between the summary and the panels: the leave question, a failed Confirm, a refused file. */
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
  /** Takes the chosen policy document; the screen checks its type and sends it to the reading. */
  onFile: (file: File) => void;
}

/**
 * Fills the review before anything is read: the empty policy check, a refused file or a stopped reading. Each offers
 * the same drop zone as New Policy right here, so the officer uploads into this policy check without leaving it.
 */
function NoReadingPane({ job, uploadError, onFile }: NoReadingPaneProps) {
  const [title, body] = (() => {
    if (uploadError) return [uploadError, prepareWords.readingGuidance];
    if (job.state === 'failed') return [prepareWords.nothingRead, prepareLocalWords.failedBody];
    return [prepareLocalWords.emptyTitle, prepareLocalWords.emptyBody];
  })();
  return (
    <Pane header={<h2 className="text-title text-ink">{prepareWords.understood}</h2>}>
      <div className="grid gap-5">
        <div>
          <p className="text-title text-ink">{title}</p>
          <p className="mt-1.5 max-w-[60ch] text-body text-ink-muted">{body}</p>
        </div>
        <FileDropzone accept={POLICY_ACCEPT} prompt={homeWords.dropPrompt} wrongTypeText={homeWords.wrongType} onFile={onFile} />
      </div>
    </Pane>
  );
}

/**
 * Holds the answers chosen on clarifications but not saved, reports them for the leave guard and Confirm, and after
 * Save and continue moves on to the next open clarification once the saved answer arrives (or stays on a refusal).
 */
function useClarifications(props: PrepareScreenProps, view: ReturnType<typeof useReviewView>) {
  const { version } = props;
  const questions = useMemo(() => (version && !version.confirmedAt ? version.model.questions : []), [version]);
  const { focusClarification } = view;
  const [pending, setPendingMap] = useState<Record<string, PendingAnswer>>({});
  const [advanceFrom, setAdvanceFrom] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const onAttention = useRef(false);
  useEffect(() => {
    onAttention.current = view.tab === 'attention';
  });

  // Once the saved answer is back, move on; a refusal keeps the officer on the same clarification.
  if (advanceFrom && props.saving !== advanceFrom) {
    const saved = questions.find((question) => question.id === advanceFrom);
    if (!saved || props.answerError?.questionId === advanceFrom) setAdvanceFrom(null);
    else if (saved.answer) {
      setAdvanceFrom(null);
      const done = advanceFrom;
      setPendingMap((all) => Object.fromEntries(Object.entries(all).filter(([id]) => id !== done)));
      view.setActiveQuestion(nextOpenQuestion(questions, advanceFrom)?.id ?? null);
      setFocusTick((tick) => tick + 1);
    }
  }

  const report = useEffectEvent((questionId: string, text: string) => props.onDraftChange(questionId, text));
  useEffect(() => {
    for (const question of questions) report(question.id, unsavedOf(question, pending[question.id]));
  }, [questions, pending]);

  // Moves focus once per move to the next clarification. focusClarification is a new function on every render, so as a
  // dependency it made this run on every keystroke and pulled focus out of the "Write my own reading" box.
  const moveFocus = useEffectEvent(() => {
    if (onAttention.current) focusClarification();
  });
  useEffect(() => {
    if (focusTick > 0) moveFocus();
  }, [focusTick]);

  /** Records a chosen answer for one question. */
  const setPending = (questionId: string, next: PendingAnswer) => setPendingMap((all) => ({ ...all, [questionId]: next }));

  return {
    pending,
    setPending,
    /** Saves one answer; from its clarification, the officer moves on once it is saved. */
    save: (questionId: string, answer: QuestionAnswer) => {
      setAdvanceFrom(questionId);
      // Pin the tab in view, so it doesn't switch under the officer when the last open question is answered.
      view.setTab(view.tab);
      props.onAnswer(questionId, answer);
    },
    /** Opens a clause's clarification with "Write my own reading" chosen, keeping any saved own words. */
    edit: (questionId: string, clauseId: ClauseId) => {
      const question = questions.find((q) => q.id === questionId);
      const saved = question?.answer?.kind === 'clarify' ? (question.answer.text ?? '') : '';
      flushSync(() => setPending(questionId, { kind: 'clarify', text: pending[questionId]?.text ?? saved }));
      view.openQuestion(questionId, clauseId);
    },
  };
}
