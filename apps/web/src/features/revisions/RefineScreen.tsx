import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import type { Clause, ClauseId, FixSuggestion, Issue, PolicyVersion, Question } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import type { ClauseSource } from '@components/CitizenCard/CitizenCard';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { Pane } from '@components/Pane/Pane';
import { QuestionCard, type QuestionAnswer } from '@components/QuestionCard/QuestionCard';
import { Button } from '@components/ui/button';
import { refineWords } from '@constants/copy';
import type { Witness } from '@domain/issues';
import type { JobEvent } from '@domain/jobs';
import type { VersionInput } from '@domain/revisions';
import { ClauseEditor } from './ClauseEditor';
import { IntentPicker, IntentSummary } from './IntentPicker';
import { ProblemLine } from './ProblemLine';
import { RefineActions, type LeaveQuestion } from './RefineActions';
import { versionInputOf } from './refineFacts';
import { RefineWho } from './RefineWho';
import { SuggestionSlot, type SuggestionView } from './SuggestionSlot';
import { useRefineDraft, type RefineDraft } from './useRefineDraft';

// The Refine screen, drawn from data alone. On the left, the change: the clause as it stands ("Version 1") directly
// above the editable copy, the AI's suggestion in its slot, Suggest a wording, and what the change should do. Once the
// draft is sent it shows the new wording read-only, the AI's reading, and any questions the reading raised, inline,
// before the retest runs. On the right, who the change is for. RefineRoute feeds it and runs the jobs.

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

/** Shows the change beside who it is for. */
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
    <div className="grid h-full min-h-0 grid-cols-[482px_minmax(0,1fr)] gap-gutter design:grid-cols-[532px_minmax(0,1fr)]">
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

/** The left panel: the clause, the draft or the read version, and the action bar. */
function ChangePanel(props: ChangePanelProps) {
  const { issue, clause, otherClauses, baseVersion, phase, draftState, suiteSize, notice, onCreate, onRetest, leave } = props;
  const headingId = useId();
  const firstQuestion = useRef<HTMLElement>(null);
  const retestButton = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const suggestButton = useRef<HTMLButtonElement>(null);
  const draftVersion = phase.kind === 'read' ? phase.version.number : baseVersion + 1;
  const questions = openQuestions(phase);
  const unanswered = questions.filter((question) => !question.answer).length;
  const changedIds = changedClauseIdsOf(phase, clause.id, draftState.draft);
  const beforeQuotes = changedIds.map((id) => quoteBefore(phase, id, clause, otherClauses, baseVersion));
  const primaryBefore = beforeQuotes[0] ?? quoteBefore(phase, clause.id, clause, otherClauses, baseVersion);
  useFocusOnceRead(phase, questions.length > 0 ? firstQuestion : retestButton);

  return (
    <Pane
      aria-labelledby={headingId}
      header={
        <>
          <h2 id={headingId} className="text-title text-ink">{refineWords.changeTitle(changedIds)}</h2>
          <p className="truncate text-meta text-ink-muted">{refineWords.forIssue(issue.id, issue.title)}</p>
          {notice && <p className="text-meta text-ink">{notice}</p>}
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
          unanswered={unanswered}
          suiteSize={suiteSize}
          onCreate={() => onCreate(draftState.draft)}
          onDiscard={() => {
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
      <p className="text-meta font-semibold text-ink-muted">{refineWords.version(primaryBefore.version)}</p>
      {beforeQuotes.map((before) => (
        <ClauseQuote key={before.clauseId} clauseId={before.clauseId} text={before.text} page={before.page} version={before.version} />
      ))}
      {phase.kind === 'draft' ? (
        <DraftBody {...props} draftVersion={draftVersion} editorRef={editor} suggestRef={suggestButton} />
      ) : (
        <SentBody {...props} changedIds={changedIds} firstQuestionRef={firstQuestion} />
      )}
    </Pane>
  );
}

interface DraftBodyProps extends ChangePanelProps {
  draftVersion: number;
  editorRef: RefObject<HTMLTextAreaElement | null>;
  suggestRef: RefObject<HTMLButtonElement | null>;
}

/** The draft: the suggestion slot, the editable copy, Suggest a wording, extra clauses and what the change should do. */
function DraftBody({
  clause, otherClauses, baseVersion, draftVersion, suggestion, onSuggest, onDismissSuggestion, draftState, editorRef, suggestRef,
}: DraftBodyProps) {
  const { draft, setText, setIntents, setNote, takeSuggestion } = draftState;
  const intentsRef = useRef<HTMLDivElement>(null);
  // A suggestion stands in place of the editor until its wording is taken.
  const taken = suggestion.suggestion !== undefined && draft.usedSuggestion?.at === suggestion.suggestion.at;
  const showing = suggestion.status === 'shown' && !taken;
  // Words the officer typed for this clause: anything other than the clause as it stands or the suggestion they last took.
  const typedOwn = draft.primaryChanged === true && draft.text.trim() !== (draft.usedSuggestion?.newText.trim() ?? '');

  /** Puts the suggestion's wording in the editor, then moves focus on: into the editor to change it, or to the intents. */
  const take = (how: 'use' | 'edit', chosen: FixSuggestion) => {
    takeSuggestion(chosen);
    // The editor is drawn again once the suggestion steps aside, so focus moves after that render.
    requestAnimationFrame(() => (how === 'edit' ? editorRef.current?.focus() : intentsRef.current?.querySelector('input')?.focus()));
  };

  return (
    <>
      <SuggestionSlot
        clauseId={clause.id}
        view={taken ? { status: 'idle' } : suggestion}
        replacesTyping={typedOwn}
        onTake={take}
        onDismiss={onDismissSuggestion}
        className="mt-3"
      />
      {!showing && (
        <ClauseEditor
          ref={editorRef}
          clauseId={clause.id}
          draftVersion={draftVersion}
          value={draft.text}
          onChange={setText}
          fromAi={draft.usedSuggestion !== undefined}
          className="mt-3"
        />
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <ActionWithReason
          ref={suggestRef}
          label={refineWords.suggest}
          variant="secondary"
          size="sm"
          disabledReason={suggestion.status === 'running' ? refineWords.suggestRunning : undefined}
          onClick={onSuggest}
        />
        {suggestion.status !== 'running' && <span className="text-meta text-ink-muted">{refineWords.suggestUsesAi}</span>}
      </div>
      <ExtraClauses
        otherClauses={otherClauses}
        baseVersion={baseVersion}
        draftVersion={draftVersion}
        draftState={draftState}
        editorRef={editorRef}
      />
      <div ref={intentsRef}>
        <IntentPicker chosen={draft.intents} note={draft.note} onChosenChange={setIntents} onNoteChange={setNote} className="mt-4" />
      </div>
    </>
  );
}

interface ExtraClausesProps {
  otherClauses?: Clause[];
  baseVersion: number;
  draftVersion: number;
  draftState: ReturnType<typeof useRefineDraft>;
  editorRef: RefObject<HTMLTextAreaElement | null>;
}

/** Additional clauses added to the same version, plus a compact picker to add more. */
function ExtraClauses({ otherClauses, baseVersion, draftVersion, draftState, editorRef }: ExtraClausesProps) {
  const selectId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const extraRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const extras = draftState.draft.extraEdits ?? [];
  const addedIds = new Set(extras.map((extra) => extra.clauseId));
  const available = (otherClauses ?? []).filter((candidate) => !addedIds.has(candidate.id));
  if (extras.length === 0 && available.length === 0) return null;

  return (
    <div className="mt-4 grid gap-3">
      {extras.map((extra) => {
        const source = otherClauses?.find((candidate) => candidate.id === extra.clauseId);
        return (
          <div key={extra.clauseId} className="border-t border-hairline pt-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-meta font-semibold text-ink-muted">{refineWords.version(baseVersion)}</p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  draftState.removeClause(extra.clauseId);
                  requestAnimationFrame(() => (selectRef.current ?? editorRef.current)?.focus());
                }}
              >
                {refineWords.removeClause(extra.clauseId)}
              </Button>
            </div>
            <ClauseQuote clauseId={extra.clauseId} text={extra.original} page={source?.page} version={baseVersion} />
            <ClauseEditor
              ref={(node) => {
                extraRefs.current[extra.clauseId] = node;
              }}
              clauseId={extra.clauseId}
              draftVersion={draftVersion}
              label={refineWords.newWordingFor(extra.clauseId)}
              value={extra.text}
              onChange={(value) => draftState.setExtraText(extra.clauseId, value)}
              className="mt-2"
            />
          </div>
        );
      })}
      {available.length > 0 && (
        <div className="grid gap-1">
          <label htmlFor={selectId} className="text-meta font-semibold text-ink-muted">
            {refineWords.alsoChange}
          </label>
          <select
            ref={selectRef}
            id={selectId}
            value=""
            onChange={(event) => {
              const picked = available.find((candidate) => candidate.id === event.target.value);
              if (!picked) return;
              draftState.addClause(picked);
              requestAnimationFrame(() => extraRefs.current[picked.id]?.focus());
            }}
            className="w-full rounded-control border border-control bg-panel px-2.5 py-1.5 text-table text-ink"
          >
            <option value="">{refineWords.chooseClause}</option>
            {available.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {refineWords.clauseOption(candidate.id, clipPreview(candidate.text))}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

/** Shortens a clause's text to a single-line preview for the clause picker. */
function clipPreview(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= 64 ? clean : `${clean.slice(0, 61)}…`;
}

interface SentBodyProps extends ChangePanelProps {
  changedIds: ClauseId[];
  firstQuestionRef: RefObject<HTMLElement | null>;
}

/** The sent version: its new wording read-only, what it should do, and the reading's questions once read. */
function SentBody({ changedIds, phase, draftState, answeringId, answerError, onAnswer, onClarifyDraft, firstQuestionRef }: SentBodyProps) {
  const { draft } = draftState;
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

  return (
    <>
      <p className="mt-3 text-meta font-semibold text-ink-muted">{refineWords.newWording}</p>
      {changedIds.map((clauseId) => (
        <ClauseQuote
          key={clauseId}
          clauseId={clauseId}
          text={read?.model.clauses.find((candidate) => candidate.id === clauseId)?.text ?? sentText(clauseId)}
          version={number}
        />
      ))}
      {fromAi && <p className="mt-1 text-meta text-draft-violet">{refineWords.editedFromAi}</p>}
      <IntentSummary chosen={read?.intent ?? sent?.intents ?? draft.intents} note={read ? read.intentNote : (sent?.note ?? draft.note)} className="mt-3" />
      {questions.length > 0 && (
        <section aria-label={refineWords.questionsTitle(number)} className="mt-4">
          <h3 className="text-table font-semibold text-ink">{refineWords.questionsTitle(number)}</h3>
          <p className="text-meta text-ink-muted">{refineWords.questionsLead}</p>
          {answerError && <ProblemLine live className="mt-2">{answerError}</ProblemLine>}
          <div className="mt-2 grid gap-3">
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
    </>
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
  if (phase.kind === 'draft') return [primaryId];
  if (phase.kind === 'read') return phase.version.editedClauseIds.length > 0 ? phase.version.editedClauseIds : [primaryId];
  if (phase.sent) return phase.sent.edits.map((edit) => edit.clauseId);
  return versionInputOf(primaryId, draft).edits.map((edit) => edit.clauseId);
}

/** One clause as it stood before the change: the latest confirmed wording for a draft/reading, or the version before a read one. */
function quoteBefore(phase: VersionPhase, clauseId: ClauseId, primary: Clause, otherClauses: Clause[] | undefined, baseVersion: number) {
  const pool = [primary, ...(otherClauses ?? [])];
  const current = pool.find((candidate) => candidate.id === clauseId) ?? primary;
  if (phase.kind !== 'read') return { clauseId, text: current.text, page: current.page, version: baseVersion };
  const old = phase.base?.model.clauses.find((candidate) => candidate.id === clauseId);
  return { clauseId, text: old?.text ?? current.text, page: old?.page ?? current.page, version: phase.base?.number ?? phase.version.number - 1 };
}
