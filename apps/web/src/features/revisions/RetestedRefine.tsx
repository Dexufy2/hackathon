import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, PenLine } from 'lucide-react';
import { ActionBar, ActionBarActions, ActionBarLead } from '@components/ActionBar/ActionBar';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { retestWords } from '@constants/copy';
import type { ClauseEdit } from '@domain/revisions';
import { ClauseDiff, DiffLegend } from './ClauseDiff';
import { ProblemLine } from './ProblemLine';
import type { LeaveQuestion } from './RefineActions';
import { retestedEditWords as words } from './retestedEditCopy';
import type { ChangedClause, RetestChange } from './retestFacts';
import { refineStepWords, resultsWords } from './revisionsCopy';
import { useRevealMotion } from './useRefineMotion';

// Refine once its latest version is retested and nothing new is drafted. It says so plainly and shows what that version
// changed, each clause once with its change marked. Each changed clause has an Edit button in its frame's top-right
// corner: it opens a text box under the clause, filled with its current wording, with Cancel and Done. Done keeps the
// edit on screen only (no API call); the clause then shows the officer's change against version N, an "Edited, not
// saved" tag, and Edit and Undo. While any edit is kept, the action bar offers Save & retest, which makes version N+1
// from every kept edit at once and retests it. The kept edits live with the caller (controlled), so a failed start
// keeps them. Cancel with typed words and Undo ask first, as every discard does.

/** The officer's kept wordings, by clause id, not saved yet. */
export type KeptEdits = Readonly<Record<string, string>>;

/** One open text box: the wording it opened with, the wording in it now, and whether Done found it empty. */
interface Draft { start: string; text: string; empty: boolean }

interface RetestedRefineProps {
  version: number;
  change?: RetestChange;
  issuesHref: string;
  resultsHref: string;
  reportHref: string;
  edits: KeptEdits;
  onEditsChange: (edits: KeptEdits) => void;
  /** Saves the kept edits as the next version and retests it. */
  onSave: (edits: ClauseEdit[]) => void;
  /** Why the last Save & retest did not start or finish. */
  saveError?: string;
  /** Told whether any open text box holds words the officer typed, for the leave guard. */
  onTypingChange?: (typing: boolean) => void;
  /** The leave question, while a move away is held. */
  leave?: LeaveQuestion | null;
}

/** Returns a copy of the record with the key set to the value, or without the key when the value is undefined. */
function withEntry<T>(record: Readonly<Record<string, T>>, key: string, value: T | undefined): Record<string, T> {
  const rest = Object.fromEntries(Object.entries(record).filter(([candidate]) => candidate !== key));
  return value === undefined ? rest : { ...rest, [key]: value };
}

/** Shows that the latest version is retested, what it changed with an inline editor per clause, and where to go next. */
export function RetestedRefine(props: RetestedRefineProps) {
  const { version, change, edits, onEditsChange, onTypingChange } = props;
  const headingId = useId();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const clauses = change?.clauses ?? [];
  const typing = Object.values(drafts).some((draft) => draft.text !== draft.start);

  useEffect(() => onTypingChange?.(typing), [typing, onTypingChange]);

  const setDraft = useCallback((clauseId: string, draft?: Draft) => setDrafts((all) => withEntry(all, clauseId, draft)), []);
  const setKept = (clauseId: string, text?: string) => onEditsChange(withEntry(edits, clauseId, text));
  const kept: ClauseEdit[] = clauses.flatMap(({ clauseId }) => {
    const newText = edits[clauseId];
    return newText === undefined ? [] : [{ clauseId, newText }];
  });

  return (
    <div className="flex min-w-0 flex-col gap-gutter">
      <Pane aria-labelledby={headingId} header={<RetestedHeader headingId={headingId} version={version} clauseIds={clauses.map((clause) => clause.clauseId)} />}>
        {change && clauses.length > 0 && (
          <section aria-label={refineStepWords.changedTitle(version)} className="grid gap-4">
            <h3 className="text-table font-semibold text-ink">{refineStepWords.changedTitle(version)}</h3>
            <DiffLegend fromVersion={change.fromVersion} toVersion={change.toVersion} />
            {clauses.map((clause) => (
              <EditableClause key={clause.clauseId} clause={clause} change={change} kept={edits[clause.clauseId]} draft={drafts[clause.clauseId]} onDraftChange={setDraft} onKeptChange={setKept} />
            ))}
          </section>
        )}
      </Pane>
      <RetestedBar {...props} kept={kept} openCount={Object.keys(drafts).length} />
    </div>
  );
}

/** The pane header: the retested title and what the version changed. */
function RetestedHeader({ headingId, version, clauseIds }: { headingId: string; version: number; clauseIds: string[] }) {
  return (
    <>
      <h2 id={headingId} className="text-title text-ink">{refineStepWords.retestedTitle(version)}</h2>
      <p className="mt-0.5 text-body text-ink-muted">
        {clauseIds.length > 0 ? refineStepWords.retestedBody(clauseIds, version) : refineStepWords.retestedNoClauses(version)}
      </p>
    </>
  );
}

interface EditableClauseProps {
  clause: ChangedClause;
  change: RetestChange;
  /** The officer's kept wording, when they edited this clause. */
  kept?: string;
  /** The open text box, when there is one. */
  draft?: Draft;
  onDraftChange: (clauseId: string, draft?: Draft) => void;
  onKeptChange: (clauseId: string, text?: string) => void;
}

/** One changed clause: its marked change (or the officer's edit), Edit and Undo, and the text box while it is open. */
function EditableClause(props: EditableClauseProps) {
  const { clause, change, kept, draft } = props;
  const editRef = useRef<HTMLButtonElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const editor = useClauseEditor(props, { editRef, textRef });
  const editorId = useId();
  const edited = kept !== undefined;
  return (
    <div>
      <ClauseDiff
        clauseId={clause.clauseId}
        page={clause.page}
        before={edited ? clause.after : clause.before}
        after={kept ?? clause.after}
        fromVersion={edited ? change.toVersion : change.fromVersion}
        toVersion={edited ? change.toVersion + 1 : change.toVersion}
        caption={edited ? words.editedTab(clause.clauseId, change.toVersion) : undefined}
        fill
        actionRow={edited}
        action={<ClauseActions clauseId={clause.clauseId} edited={edited} open={draft !== undefined} editorId={editorId} editRef={editRef} editor={editor} />}
      />
      <InlineConfirm
        open={editor.asking === 'undo'}
        tone="destructive"
        title={words.undoTitle}
        body={words.undoBody(clause.clauseId, change.toVersion)}
        confirmLabel={words.undoConfirm}
        onConfirm={editor.confirmUndo}
        onCancel={() => editor.setAsking(null)}
        returnFocusRef={editRef}
      />
      {draft && <WordingBox id={editorId} clauseId={clause.clauseId} draft={draft} textRef={textRef} editor={editor} />}
    </div>
  );
}

type Editor = ReturnType<typeof useClauseEditor>;

/** The clause's Edit button and text box, where focus goes as the box opens and closes. */
interface EditorRefs { editRef: RefObject<HTMLButtonElement | null>; textRef: RefObject<HTMLTextAreaElement | null> }

/** Holds one clause's editing moves: open, type, Done, Cancel (asking first when words were typed) and Undo. */
function useClauseEditor({ clause, kept, draft, onDraftChange, onKeptChange }: EditableClauseProps, { editRef, textRef }: EditorRefs) {
  const [asking, setAsking] = useState<'discard' | 'undo' | null>(null);
  const id = clause.clauseId;
  const close = () => {
    setAsking(null);
    onDraftChange(id, undefined);
    editRef.current?.focus();
  };
  const open = () => {
    setAsking(null);
    if (draft) textRef.current?.focus();
    else onDraftChange(id, { start: kept ?? clause.after, text: kept ?? clause.after, empty: false });
  };
  const type = (text: string) => {
    if (draft) onDraftChange(id, { ...draft, text, empty: false });
  };
  const done = () => {
    const text = draft?.text.trim() ?? '';
    if (!text) {
      if (draft) onDraftChange(id, { ...draft, empty: true });
      textRef.current?.focus();
      return;
    }
    onKeptChange(id, text === clause.after.trim() ? undefined : text);
    close();
  };
  const cancel = () => (draft && draft.text !== draft.start ? setAsking('discard') : close());
  const keepEditing = () => {
    setAsking(null);
    textRef.current?.focus();
  };
  const confirmUndo = () => {
    onKeptChange(id, undefined);
    close();
  };
  return { asking, setAsking, open, type, done, cancel, close, keepEditing, confirmUndo };
}

interface ClauseActionsProps {
  clauseId: string;
  edited: boolean;
  open: boolean;
  editorId: string;
  editRef: EditorRefs['editRef'];
  editor: Editor;
}

/** The clause's top-right corner: the Edited tag and Undo once an edit is kept, and Edit, always there. */
function ClauseActions({ clauseId, edited, open, editorId, editRef, editor }: ClauseActionsProps) {
  return (
    <>
      {edited && (
        <span className="mr-auto inline-flex h-6 items-center gap-1.5 rounded-tag border border-signboard/30 bg-selected-soft px-2 text-meta font-semibold text-signboard">
          <PenLine aria-hidden="true" className="size-3.5" />
          {words.editedTag}
        </span>
      )}
      <Button ref={editRef} variant="outline" size="sm" aria-label={words.editLabel(clauseId)} aria-expanded={open} aria-controls={open ? editorId : undefined} onClick={editor.open}>
        <PenLine aria-hidden="true" />
        {words.edit}
      </Button>
      {edited && !open && (
        <Button variant="outline" size="sm" aria-label={words.undoLabel(clauseId)} aria-expanded={editor.asking === 'undo'} onClick={() => editor.setAsking('undo')}>
          {words.undo}
        </Button>
      )}
    </>
  );
}

interface WordingBoxProps {
  id: string;
  clauseId: string;
  draft: Draft;
  textRef: EditorRefs['textRef'];
  editor: Editor;
}

/** The open text box under a clause: its label, the wording, a problem line when Done found it empty, Cancel and Done. */
function WordingBox({ id, clauseId, draft, textRef, editor }: WordingBoxProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const fieldId = useId();
  const problemId = useId();
  useRevealMotion(boxRef, clauseId, { fromY: -6, duration: 0.2 });
  useEffect(() => textRef.current?.focus(), [textRef]);
  return (
    <div ref={boxRef} id={id} className="mt-3 grid gap-2">
      <label htmlFor={fieldId} className="text-meta font-semibold text-ink">{words.wordingLabel(clauseId)}</label>
      <textarea
        ref={textRef}
        id={fieldId}
        value={draft.text}
        onChange={(event) => editor.type(event.target.value)}
        aria-invalid={draft.empty || undefined}
        aria-describedby={draft.empty ? problemId : undefined}
        className="min-h-40 w-full resize-y rounded-control border border-control bg-panel px-3 py-2.5 font-policy text-policy-compact text-ink"
      />
      {draft.empty && <div id={problemId}><ProblemLine live>{words.emptyWording}</ProblemLine></div>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" size="sm" aria-expanded={editor.asking === 'discard'} onClick={editor.cancel}>{words.cancel}</Button>
        <Button size="sm" onClick={editor.done}>{words.done}</Button>
      </div>
      <InlineConfirm
        open={editor.asking === 'discard'}
        tone="destructive"
        title={words.discardTitle}
        body={words.discardBody(clauseId)}
        confirmLabel={words.discardConfirm}
        cancelLabel={words.keepEditing}
        onConfirm={editor.close}
        onCancel={editor.keepEditing}
      />
    </div>
  );
}

interface RetestedBarProps extends RetestedRefineProps {
  kept: ClauseEdit[];
  /** How many text boxes are open; Save & retest waits for Done on each. */
  openCount: number;
}

/** The action bar: Back to Issues and the edit count, See results, Go to Report, and Save & retest while edits are kept. */
function RetestedBar({ version, issuesHref, resultsHref, reportHref, kept, openCount, onSave, saveError, leave }: RetestedBarProps) {
  const lineId = useId();
  const editing = kept.length > 0;
  return (
    <ActionBar>
      <ActionBarLead>
        <Button asChild variant="outline">
          <Link to={issuesHref} className="no-underline">
            <ArrowLeft aria-hidden="true" className="size-4" />
            {resultsWords.backToIssues}
          </Link>
        </Button>
        <p id={lineId} aria-live="polite" className="text-table text-ink">
          {editing && (openCount > 0 ? words.finishFirst : words.editedLine(kept.length, version + 1))}
        </p>
      </ActionBarLead>
      <ActionBarActions>
        <Button asChild variant="outline">
          <Link to={resultsHref} className="no-underline">{refineStepWords.seeResults}</Link>
        </Button>
        <Button asChild variant={editing ? 'outline' : 'default'}>
          <Link to={reportHref} className="no-underline">
            {retestWords.goToReport}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
        {editing && (
          <Button disabled={openCount > 0} aria-describedby={lineId} onClick={() => onSave(kept)}>{words.save}</Button>
        )}
      </ActionBarActions>
      {saveError && <ProblemLine live className="basis-full">{saveError}</ProblemLine>}
      <InlineConfirm
        open={Boolean(leave)}
        tone="destructive"
        title={words.leaveTitle}
        body={words.leaveBody}
        confirmLabel={words.leaveConfirm}
        onConfirm={() => leave?.onLeave()}
        onCancel={() => leave?.onStay()}
      />
    </ActionBar>
  );
}
