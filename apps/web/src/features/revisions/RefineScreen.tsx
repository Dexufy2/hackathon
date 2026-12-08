import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import type { Clause, ClauseId, FixSuggestion, Issue, PolicyVersion, Question } from '@civic/core';
import type { ClauseSource } from '@components/CitizenCard/CitizenCard';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { Pane } from '@components/Pane/Pane';
import { QuestionCard, type QuestionAnswer } from '@components/QuestionCard/QuestionCard';
import { StageLoader } from '@components/StageLoader/StageLoader';
import { refineWords, words } from '@constants/copy';
import type { Witness } from '@domain/issues';
import type { JobEvent } from '@domain/jobs';
import type { VersionInput } from '@domain/revisions';
import { ClausePickerDrawer } from './ClausePickerDrawer';
import { ClauseRevisionCard } from './ClauseRevisionCard';
import { ClauseStrip, type DraftClauseTab } from './ClauseStrip';
import { IntentPicker, IntentSummary } from './IntentPicker';
import { ProblemLine } from './ProblemLine';
import { RefineActions, type LeaveQuestion } from './RefineActions';
import { buildRefineStage, versionInputOf } from './refineFacts';
import { refineWorkbenchWords } from './refineLocalCopy';
import { RefineWho } from './RefineWho';
import type { SuggestionView } from './SuggestionSlot';
import { useRefineDraft, type RefineDraft } from './useRefineDraft';
import { useRevealMotion } from './useRefineMotion';

// The Refine screen, drawn from data alone. On the left, the multi-clause drafting workbench: a live clause strip
// with a searchable policy clause picker, per-clause before/after revision cards (with the AI suggestion integrated
// on the issue's primary clause), and what the change should achieve. Once sent, it shows each changed clause's
// before-and-after wording read-only, the intent summary, and any questions the reading raised inline before the
// retest runs. On the right, who the change is for. RefineRoute feeds it and runs the jobs.

/** What a read version is going through after Retest is pressed: its reading confirmed, then its retest. */
export type VersionStep = 'confirming' | 'retesting';

/** Where the new version is: still a draft, being read by the AI, or read and waiting for its questions and retest.
 * A read version's error says which step stopped, since only a stopped retest is simply tried again. */
export type VersionPhase =
  | { kind: 'draft'; error?: string }
  | { kind: 'reading'; version: number; last?: JobEvent; sent?: VersionInput }
  | { kind: 'read'; version: PolicyVersion; base?: PolicyVersion; step?: VersionStep; error?: { step: VersionStep; message: string } };

export interface RefineScreenProps {
  issue: Issue;
  /** The clause as it stands in the latest confirmed version. */
  clause: Clause;
  /** Other clauses in the latest confirmed version that the officer may also edit in the same version. */
  otherClauses?: Clause[];
  /** The latest confirmed version, which the change starts from. */
  baseVersion: number;
  witnesses: Witness[];
  clauseText: (clauseId: ClauseId) => ClauseSource | undefined;
  suggestion: SuggestionView;
  onSuggest: () => void;
  onDismissSuggestion: () => void;
  phase: VersionPhase;
  /** The draft the version being read was made from, so the screen starts from it when the officer comes back. */
  sentDraft?: RefineDraft;
  /** Why this issue is shown instead of the one the address asked for. */
  notice?: string;
  onCreate: (draft: RefineDraft) => void;
  /** The question whose answer is saving. */
  answeringId?: string;
  /** Why the last answer didn't save, as the API said it. */
  answerError?: string;
  onAnswer: (questionId: string, answer: QuestionAnswer) => void;
  onRetest: () => void;
  suiteSize: number;
  /** Says whether a move away would lose words: changed wording, or Clarify words not saved yet. */
  onUnsavedChange?: (unsaved: boolean) => void;
  /** A move away is held: the action bar asks before leaving. */
  leave?: LeaveQuestion | null;
}

/** Shows the multi-clause change workbench beside who it is for. */
export function RefineScreen(props: RefineScreenProps) {
  const { issue, clause, witnesses, clauseText, phase, sentDraft, onUnsavedChange } = props;
  // Coming back while a version of this clause is read starts from the words that were sent, so a failed reading
  // still has them.
  const readingThis = phase.kind === 'reading' && (
    sentDraft?.primaryClauseId
      ? sentDraft.primaryClauseId === clause.id
      : phase.sent?.edits.some((edit) => edit.clauseId === clause.id) === true
  );
  const draftState = useRefineDraft(clause.id, clause.text, readingThis ? sentDraft : undefined);
  const [clarifyDrafts, setClarifyDrafts] = useState<Record<string, string>>({});
  // Only the cards on screen count: a card that went away (its version confirmed) reports nothing more, and each
  // entry is kept under its version, so a later version reusing a question id starts clean.
  const shownVersion = phase.kind === 'read' ? phase.version.number : 0;
  const typedClarify = openQuestions(phase).some((question) => (clarifyDrafts[`${shownVersion}:${question.id}`] ?? '').trim() !== '');
  const unsaved = (phase.kind === 'draft' && draftState.changed) || typedClarify;

  useEffect(() => {
    onUnsavedChange?.(unsaved);
  }, [unsaved, onUnsavedChange]);

  const used = draftState.draft.usedSuggestion;
  return (
    <div className="grid grid-cols-1 items-start gap-gutter split:grid-cols-[minmax(0,1.8fr)_minmax(300px,360px)] design:grid-cols-[minmax(0,1fr)_360px]">
      <ChangePanel
        {...props}
        draftState={draftState}
        onClarifyDraft={(id, text) => setClarifyDrafts((all) => ({ ...all, [`${shownVersion}:${id}`]: text }))}
      />
      <RefineWho issue={issue} witnesses={witnesses} clauseText={clauseText} expectedEffect={used?.expectedEffect} />
    </div>
  );
}

interface ChangePanelProps extends RefineScreenProps {
  draftState: ReturnType<typeof useRefineDraft>;
  onClarifyDraft: (questionId: string, text: string) => void;
}

/** The left panel: the multi-clause draft workbench or the read version comparison, and the action bar. */
function ChangePanel(props: ChangePanelProps) {
  const { issue, clause, otherClauses, baseVersion, phase, draftState, suiteSize, notice, onCreate, onRetest, leave } = props;
  const headingId = useId();
  const firstQuestion = useRef<HTMLElement>(null);
  const retestButton = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const suggestButton = useRef<HTMLButtonElement>(null);
  const phaseBodyRef = useRef<HTMLDivElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const draftVersion = phase.kind === 'read' ? phase.version.number : baseVersion + 1;
  const questions = openQuestions(phase);
  const unanswered = questions.filter((question) => !question.answer).length;
  const changedIds = changedClauseIdsOf(phase, clause.id, draftState.draft);
  const beforeQuotes = changedIds.map((id) => quoteBefore(phase, id, clause, otherClauses, baseVersion));
  const primaryBefore = beforeQuotes[0] ?? quoteBefore(phase, clause.id, clause, otherClauses, baseVersion);

  useFocusOnceRead(phase, questions.length > 0 ? firstQuestion : retestButton);
  useRevealMotion(phaseBodyRef, phase.kind, { fromY: 8, duration: 0.22, skipInitial: true });

  return (
    <Pane
      aria-labelledby={headingId}
      header={
        <>
          <h2 id={headingId} className="text-title text-ink">{refineWords.changeTitle(changedIds)}</h2>
          <p className="truncate text-meta text-ink-muted">{refineWords.forIssue(issue.id, issue.title)}</p>
          {notice && <p className="mt-1 text-meta text-ink">{notice}</p>}
        </>
      }
      actions={
        <RefineActions
          clauseId={primaryBefore.clauseId}
          phase={phase}
          draftVersion={draftVersion}
          baseVersion={primaryBefore.version}
          ready={draftState.ready}
          touched={draftState.touched}
          modifiedCount={draftState.modifiedCount}
          hasEmptyChange={draftState.hasEmptyChange}
          intentsCount={draftState.draft.intents.length}
          unanswered={unanswered}
          suiteSize={suiteSize}
          onCreate={() => onCreate(draftState.draft)}
          onDiscard={() => {
            setPickerOpen(false);
            draftState.reset();
            // A suggestion that was taken stands in place of the editor again once the draft is gone, so focus goes
            // to Suggest a wording when the editor isn't drawn.
            requestAnimationFrame(() => (editor.current ?? suggestButton.current)?.focus());
          }}
          onRetest={onRetest}
          leave={leave}
          retestRef={retestButton}
        />
      }
    >
      <div ref={phaseBodyRef} className="min-w-0">
        {phase.kind === 'draft' ? (
          <DraftBody
            {...props}
            draftVersion={draftVersion}
            pickerOpen={pickerOpen}
            onPickerOpenChange={setPickerOpen}
            editorRef={editor}
            suggestRef={suggestButton}
          />
        ) : (
          <SentBody
            {...props}
            changedIds={changedIds}
            beforeQuotes={beforeQuotes}
            firstQuestionRef={firstQuestion}
          />
        )}
      </div>
    </Pane>
  );
}

interface DraftBodyProps extends ChangePanelProps {
  draftVersion: number;
  pickerOpen: boolean;
  onPickerOpenChange: (open: boolean) => void;
  editorRef: RefObject<HTMLTextAreaElement | null>;
  suggestRef: RefObject<HTMLButtonElement | null>;
}

/** The draft workbench: multi-clause strip, searchable clause picker, per-clause revision cards, and intent picker. */
function DraftBody({
  clause,
  otherClauses,
  baseVersion,
  draftVersion,
  suggestion,
  onSuggest,
  onDismissSuggestion,
  draftState,
  pickerOpen,
  onPickerOpenChange,
  editorRef,
  suggestRef,
}: DraftBodyProps) {
  const { draft, setText, setIntents, setNote, setExtraText, addClause, removeClause, resetClause, takeSuggestion } = draftState;
  const pickerId = useId();
  const intentsRef = useRef<HTMLDivElement>(null);
  const addTriggerRef = useRef<HTMLButtonElement>(null);
  const extraRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const cardsContainerRef = useRef<HTMLDivElement>(null);
  const [activeClauseId, setActiveClauseId] = useState<ClauseId>(clause.id);

  const extras = draft.extraEdits ?? [];
  const addedIds = new Set(extras.map((extra) => extra.clauseId));
  const allOthers = otherClauses ?? [];
  const availableCount = allOthers.filter((candidate) => !addedIds.has(candidate.id)).length;

  // A suggestion stands in place of the editor until its wording is taken.
  const taken = suggestion.suggestion !== undefined && draft.usedSuggestion?.at === suggestion.suggestion.at;
  const typedOwn = draft.primaryChanged === true && draft.text.trim() !== (draft.usedSuggestion?.newText.trim() ?? '');

  const clauseTabs: DraftClauseTab[] = [
    {
      clauseId: clause.id,
      primary: true,
      modified: draft.primaryChanged === true,
      empty: draft.primaryChanged === true && draft.text.trim() === '',
    },
    ...extras.map((extra) => {
      const trimmed = extra.text.trim();
      const modified = trimmed !== extra.original.trim();
      return {
        clauseId: extra.clauseId,
        primary: false,
        modified,
        empty: modified && trimmed === '',
      };
    }),
  ];

  const resolvedActiveId = clauseTabs.some((tab) => tab.clauseId === activeClauseId) ? activeClauseId : clause.id;

  /** Puts the suggestion's wording in the editor, then moves focus on: into the editor to change it, or to the intents. */
  const take = (how: 'use' | 'edit', chosen: FixSuggestion) => {
    takeSuggestion(chosen);
    requestAnimationFrame(() => (how === 'edit' ? editorRef.current?.focus() : intentsRef.current?.querySelector('input')?.focus()));
  };

  /** Focuses and scrolls smoothly to a clause's revision card when picked from the top strip. */
  const jumpToClause = (targetId: ClauseId) => {
    setActiveClauseId(targetId);
    const card = cardsContainerRef.current?.querySelector<HTMLElement>(`[data-clause-card="${targetId}"]`);
    card?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    const targetInput = targetId === clause.id ? editorRef.current : extraRefs.current[targetId];
    requestAnimationFrame(() => targetInput?.focus());
  };

  /** Adds a clause from the policy picker and marks it active. */
  const handleAddClause = (picked: Clause) => {
    addClause(picked);
    setActiveClauseId(picked.id);
  };

  /** Removes an added clause and returns focus safely to the add trigger or primary editor. */
  const handleRemoveClause = (targetId: ClauseId) => {
    removeClause(targetId);
    if (resolvedActiveId === targetId) setActiveClauseId(clause.id);
    requestAnimationFrame(() => (addTriggerRef.current ?? editorRef.current)?.focus());
  };

  return (
    <div className="grid gap-4">
      <div>
        <ClauseStrip
          draftVersion={draftVersion}
          clauses={clauseTabs}
          activeClauseId={resolvedActiveId}
          availableCount={availableCount}
          pickerOpen={pickerOpen}
          pickerId={pickerId}
          addTriggerRef={addTriggerRef}
          onSelectClause={jumpToClause}
          onRemoveClause={handleRemoveClause}
          onTogglePicker={() => onPickerOpenChange(!pickerOpen)}
        />
        {pickerOpen && allOthers.length > 0 && (
          <ClausePickerDrawer
            id={pickerId}
            draftVersion={draftVersion}
            otherClauses={allOthers}
            addedIds={addedIds}
            onAdd={handleAddClause}
            onRemove={(targetId) => removeClause(targetId)}
            onClose={() => {
              onPickerOpenChange(false);
              requestAnimationFrame(() => {
                if (!document.activeElement || document.activeElement === document.body) addTriggerRef.current?.focus();
              });
            }}
          />
        )}
      </div>

      <div ref={cardsContainerRef} className="grid gap-4">
        <ClauseRevisionCard
          clauseId={clause.id}
          page={clause.page}
          baseVersion={baseVersion}
          draftVersion={draftVersion}
          originalText={clause.text}
          draftText={draft.text}
          primary
          active={resolvedActiveId === clause.id}
          editorRef={editorRef}
          suggestRef={suggestRef}
          onFocusCard={() => setActiveClauseId(clause.id)}
          onChangeText={setText}
          onResetWording={() => resetClause(clause.id)}
          ai={{
            suggestion,
            taken,
            replacesTyping: typedOwn,
            fromAi: draft.usedSuggestion !== undefined,
            onSuggest,
            onTake: take,
            onDismissSuggestion,
          }}
        />

        {extras.map((extra) => {
          const source = allOthers.find((candidate) => candidate.id === extra.clauseId);
          return (
            <ClauseRevisionCard
              key={extra.clauseId}
              clauseId={extra.clauseId}
              page={source?.page}
              baseVersion={baseVersion}
              draftVersion={draftVersion}
              originalText={extra.original}
              draftText={extra.text}
              primary={false}
              active={resolvedActiveId === extra.clauseId}
              animateOnMount
              editorRef={(node) => {
                extraRefs.current[extra.clauseId] = node;
              }}
              onFocusCard={() => setActiveClauseId(extra.clauseId)}
              onChangeText={(value) => setExtraText(extra.clauseId, value)}
              onResetWording={() => resetClause(extra.clauseId)}
              onRemove={() => handleRemoveClause(extra.clauseId)}
            />
          );
        })}
      </div>

      <div ref={intentsRef}>
        <IntentPicker chosen={draft.intents} note={draft.note} onChosenChange={setIntents} onNoteChange={setNote} />
      </div>
    </div>
  );
}

interface BeforeQuote {
  clauseId: ClauseId;
  text: string;
  page?: number;
  version: number;
}

interface SentBodyProps extends ChangePanelProps {
  changedIds: ClauseId[];
  beforeQuotes: BeforeQuote[];
  firstQuestionRef: RefObject<HTMLElement | null>;
}

/** The sent version: each changed clause's before-and-after wording read-only, what it should do, and inline questions. */
function SentBody({
  changedIds,
  beforeQuotes,
  phase,
  draftState,
  suiteSize,
  answeringId,
  answerError,
  onAnswer,
  onClarifyDraft,
  firstQuestionRef,
}: SentBodyProps) {
  const { draft } = draftState;
  const questionsRef = useRef<HTMLElement>(null);
  const read = phase.kind === 'read' ? phase.version : undefined;
  const sent = phase.kind === 'reading' ? phase.sent : undefined;
  const number = read?.number ?? (phase.kind === 'reading' ? phase.version : 0);
  const sentText = (clauseId: string) =>
    sent?.edits.find((edit) => edit.clauseId === clauseId)?.newText
    ?? draft.extraEdits?.find((extra) => extra.clauseId === clauseId)?.text
    ?? draft.text;
  const fromAi = read?.aiSuggested === true
    || sent?.suggestionIssueId !== undefined
    || (draft.primaryChanged !== false && draft.usedSuggestion !== undefined);
  const questions = openQuestions(phase);
  const stage = buildRefineStage(phase, suiteSize);

  useRevealMotion(questionsRef, questions.length, { fromY: 8, duration: 0.22 });

  return (
    <div className="grid gap-4">
      {stage && <StageLoader {...stage} variant="inline" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta font-semibold tabular-nums text-ink-muted">
          {refineWorkbenchWords.sentChangesHeading(changedIds.length, number)}
        </p>
        {fromAi && <p className="text-meta font-semibold text-draft-violet">{refineWords.editedFromAi}</p>}
      </div>

      <div className="grid gap-4">
        {beforeQuotes.map((before) => {
          const afterText = read?.model.clauses.find((candidate) => candidate.id === before.clauseId)?.text ?? sentText(before.clauseId);
          return (
            <article key={before.clauseId} className="rounded-panel border border-hairline bg-panel p-4">
              <header className="flex flex-wrap items-center gap-2 border-b border-hairline pb-2.5">
                <span className="inline-flex h-6 items-center rounded-tag border border-quote-frame/70 bg-clause-tab px-2 text-meta font-semibold tabular-nums text-ink">
                  {`${words.clause} ${before.clauseId}`}
                </span>
                {before.page !== undefined && (
                  <span className="text-meta tabular-nums text-ink-muted">{refineWorkbenchWords.pageMeta(before.page)}</span>
                )}
              </header>
              <div className="mt-3 grid gap-3">
                <div>
                  <p className="text-meta font-semibold text-ink-muted">{refineWords.version(before.version)}</p>
                  <ClauseQuote clauseId={before.clauseId} text={before.text} page={before.page} version={before.version} />
                </div>
                <div>
                  <p className="text-meta font-semibold text-ink-muted">{refineWords.newWording}</p>
                  <ClauseQuote clauseId={before.clauseId} text={afterText} version={number} />
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <IntentSummary chosen={read?.intent ?? sent?.intents ?? draft.intents} note={read ? read.intentNote : (sent?.note ?? draft.note)} />

      {questions.length > 0 && (
        <section ref={questionsRef} aria-label={refineWords.questionsTitle(number)} className="mt-1">
          <h3 className="text-table font-semibold text-ink">{refineWords.questionsTitle(number)}</h3>
          <p className="text-meta text-ink-muted">{refineWords.questionsLead}</p>
          {answerError && <ProblemLine live className="mt-2">{answerError}</ProblemLine>}
          <div className="mt-2.5 grid gap-3">
            {questions.map((question, index) => (
              <QuestionCard
                key={question.id}
                ref={index === 0 ? firstQuestionRef : undefined}
                question={question}
                busy={answeringId === question.id}
                onAnswer={(answer) => onAnswer(question.id, answer)}
                onDraftChange={(text) => onClarifyDraft(question.id, text)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Moves focus to the target once, when a version the officer just sent comes back read. */
function useFocusOnceRead(phase: VersionPhase, target: RefObject<HTMLElement | null>) {
  const sawReading = useRef(false);
  useEffect(() => {
    if (phase.kind === 'reading') sawReading.current = true;
    if (phase.kind !== 'read' || !sawReading.current) return;
    sawReading.current = false;
    target.current?.focus();
  }, [phase.kind, target]);
}

/** The questions still to answer on screen: those of a read version not yet confirmed. */
function openQuestions(phase: VersionPhase): Question[] {
  return phase.kind === 'read' && !phase.version.confirmedAt ? phase.version.model.questions : [];
}

/** Lists the clause ids that this phase is changing, so the heading and before/after quotes stay aligned. */
function changedClauseIdsOf(phase: VersionPhase, primaryId: ClauseId, draft: RefineDraft): ClauseId[] {
  if (phase.kind === 'draft') {
    const extras = (draft.extraEdits ?? []).map((extra) => extra.clauseId);
    return [primaryId, ...extras];
  }
  if (phase.kind === 'read') return phase.version.editedClauseIds.length > 0 ? phase.version.editedClauseIds : [primaryId];
  if (phase.sent) return phase.sent.edits.map((edit) => edit.clauseId);
  return versionInputOf(primaryId, draft).edits.map((edit) => edit.clauseId);
}

/** One clause as it stood before the change: the latest confirmed wording for a draft/reading, or the version before a read one. */
function quoteBefore(phase: VersionPhase, clauseId: ClauseId, primary: Clause, otherClauses: Clause[] | undefined, baseVersion: number): BeforeQuote {
  const pool = [primary, ...(otherClauses ?? [])];
  const current = pool.find((candidate) => candidate.id === clauseId) ?? primary;
  if (phase.kind !== 'read') return { clauseId, text: current.text, page: current.page, version: baseVersion };
  const old = phase.base?.model.clauses.find((candidate) => candidate.id === clauseId);
  return { clauseId, text: old?.text ?? current.text, page: old?.page ?? current.page, version: phase.base?.number ?? phase.version.number - 1 };
}
