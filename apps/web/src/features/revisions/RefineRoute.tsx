import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { fixRetested, type AmendmentDraft, type Issue, type ProjectResponse as Project } from '@civic/core';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { UnlockStepAction } from '@components/UnlockStepAction/UnlockStepAction';
import { refineWords, stepNames } from '@constants/copy';
import type { IssueDetail } from '@domain/issues';
import type { ProjectOutletContext } from '@domain/projects';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { getIssue } from '@services/issueApi';
import { AmendmentReview } from './AmendmentReview';
import { DraftingProgress, VerificationProgress } from './BatchProgress';
import { HeldVersionChoice, type HeldVersion } from './HeldVersionChoice';
import { recallJob } from './jobMemory';
import { MessagePane } from './MessagePane';
import { ProblemLine } from './ProblemLine';
import { clauseLookup, issueToRefine, versionAwaitingRetest } from './refineFacts';
import { RefineScreen } from './RefineScreen';
import { RetestedRefine, type KeptEdits } from './RetestedRefine';
import { freshRetestState, latestConfirmed, retestChangeOf } from './retestFacts';
import { draftWords, reviewWords } from './revisionsCopy';
import { useBatchFlow, type ApproveState } from './useBatchFlow';
import { useFixJob } from './useFixJob';
import { useLeaveGuard } from './useLeaveGuard';
import { useRevealMotion } from './useRefineMotion';
import { useVersionFlow } from './useVersionFlow';

// The Refine step's route element (step 5, "Review proposed amendments"). By default it runs click 2 of the batch
// remediation loop: Issues sends the issues to fix in the location state ({ amend }), one AI call drafts coordinated
// amendments (a stored draft for the same issues on the same version is reused, never asked for twice), the officer
// reviews them, and "Approve Version N+1 & retest" saves the version and verifies it at once, opening Results when the
// retest is done. The per-issue editor below has no link from the batch review; it opens at its own address
// (?issue=CZ-001), and for a version still being read or waiting for its questions or retest.

/** Shows the Refine step: the batch review, its waits, or the per-issue editor. */
export function RefineRoute() {
  const outlet = useProjectOutlet();
  // Checked before anything reads a version, so a locked project is never read further.
  if (outlet.steps.refine === 'locked') return <MessagePane heading={stepNames.refine} title={refineWords.locked} action={<UnlockStepAction project={outlet.project} />} />;
  return <BatchRefine outlet={outlet} />;
}

/** The draft to review: the latest, when it was made against the version the next one would start from. */
function usableDraft(project: Project): AmendmentDraft | undefined {
  const draft = project.amendmentDraft;
  return draft && draft.baseVersion === latestConfirmed(project)?.number ? draft : undefined;
}

/** Reads the issue ids Issues sent to fix, from the location state ({ amend: [...] }). */
function amendIdsOf(state: unknown): string[] | undefined {
  const amend = (state as { amend?: unknown } | null)?.amend;
  const ids = Array.isArray(amend) ? amend.filter((id): id is string => typeof id === 'string') : [];
  return ids.length > 0 ? ids : undefined;
}

/** Says whether two lists hold the same ids. */
function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** Lists the ids of every open issue, as Issues' one fix button does. */
function openIssueIds(project: Project): string[] {
  return project.issues.filter((issue) => issue.status !== 'fixed').map((issue) => issue.id);
}

/** Kept clause edits and the confirmed version they were made against. */
interface KeptEditsFor { version: number; edits: KeptEdits }

const NO_EDITS: KeptEditsFor = { version: 0, edits: {} };

interface RetestedBranchProps {
  project: Project;
  edits: KeptEdits;
  onEditsChange: (edits: KeptEdits) => void;
  approve: ApproveState;
}

/** The retested screen with its inline editor, saving the officer's own wording, and asking before a leave would lose
 * it. The leave guard lives here, mounted only with this screen, because a router holds one blocker at a time (the
 * per-issue editor has its own) and so it is gone once Save & retest swaps to the verification screen. */
function RetestedBranch({ project, edits, onEditsChange, approve }: RetestedBranchProps) {
  const [typing, setTyping] = useState(false);
  const leave = useLeaveGuard(Object.keys(edits).length > 0 || typing);
  const projectPath = `/projects/${encodeURIComponent(project.id)}`;
  const version = latestConfirmed(project)?.number ?? 0;
  return (
    <RetestedRefine
      version={version}
      change={retestChangeOf(project, version - 1, version)}
      issuesHref={`${projectPath}/issues`}
      resultsHref={`${projectPath}/retest`}
      reportHref={`${projectPath}/report`}
      edits={edits}
      onEditsChange={onEditsChange}
      onSave={(clauseEdits) => approve.start({ edits: clauseEdits, officer: true })}
      saveError={approve.error}
      onTypingChange={setTyping}
      leave={leave}
    />
  );
}

/** Chooses what Refine shows and runs the batch loop's two jobs. */
function BatchRefine({ outlet }: { outlet: ProjectOutletContext }) {
  const { project, reload, setStatusLine } = outlet;
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const projectPath = `/projects/${encodeURIComponent(project.id)}`;
  const latestNumber = latestConfirmed(project)?.number ?? 0;
  // The officer's kept clause edits on the retested screen, tied to the version they were made against. They live here,
  // not in RetestedRefine, so a Save & retest that fails to start (the screen swaps away and back) keeps them.
  const [kept, setKept] = useState<KeptEditsFor>(NO_EDITS);
  const openResults = useCallback(() => {
    setKept(NO_EDITS);
    void navigate(`${projectPath}/retest`, { state: freshRetestState });
  }, [navigate, projectPath]);
  const batch = useBatchFlow({ project, reload, onVerified: openResults });
  const draft = usableDraft(project);
  const awaiting = versionAwaitingRetest(project);
  const manual = params.get('issue') !== null || awaiting !== undefined || recallJob('version', project.id) !== undefined;
  const claimed = useRef<string | null>(null);
  const askedIds = amendIdsOf(location.state);
  const startAmend = batch.amend.start;

  // Starts the amendments Issues asked for, once per arrival, then drops the ask so a reload never starts it again.
  useEffect(() => {
    if (!askedIds || claimed.current === location.key) return;
    claimed.current = location.key;
    void navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    if (awaiting || (draft && sameIds(draft.issueIds, askedIds))) return;
    startAmend(askedIds);
  }, [askedIds, location.key, location.pathname, location.search, navigate, awaiting, draft, startAmend]);

  useEffect(() => {
    if (!manual && draft) setStatusLine(reviewWords.statusLine(draft.baseVersion + 1));
  }, [manual, draft, setStatusLine]);

  if (batch.approve.active) {
    return (
      <VerificationProgress
        version={batch.approve.version}
        stage={batch.approve.stage}
        message={batch.approve.message}
        finished={batch.approve.finished}
        error={batch.approve.error}
        onBack={() => {
          batch.approve.dismiss();
          void reload();
        }}
      />
    );
  }
  if (manual) return <ManualRefine outlet={outlet} />;
  const willDraft = askedIds !== undefined && !awaiting && !(draft && sameIds(draft.issueIds, askedIds));
  if (batch.amend.running || willDraft) return <DraftingProgress issueCount={batch.amend.issueCount ?? askedIds?.length} />;
  if (draft) {
    return (
      <AmendmentReview
        key={draft.at}
        draft={draft}
        clauses={latestConfirmed(project)?.model.clauses ?? []}
        issues={project.issues}
        issueHref={(issueId) => `${projectPath}/issues/${encodeURIComponent(issueId)}`}
        issuesHref={`${projectPath}/issues`}
        onApprove={batch.approve.start}
        error={batch.approve.error}
      />
    );
  }
  const fixIds = openIssueIds(project);
  if (fixRetested(project)) {
    return (
      <RetestedBranch
        project={project}
        edits={kept.version === latestNumber ? kept.edits : NO_EDITS.edits}
        onEditsChange={(edits) => setKept({ version: latestNumber, edits })}
        approve={batch.approve}
      />
    );
  }
  return (
    <MessagePane
      heading={draftWords.emptyTitle}
      title={draftWords.emptyBody}
      action={
        <div className="grid justify-items-center gap-3">
          <div className="flex flex-wrap justify-center gap-2">
            {fixIds.length > 0 && <Button onClick={() => startAmend(fixIds)}>{reviewWords.fixOpen(fixIds.length)}</Button>}
            <Button asChild variant="outline">
              <Link to={`${projectPath}/issues`} className="no-underline">{draftWords.openIssues}</Link>
            </Button>
          </div>
          {batch.amend.error && <ProblemLine live>{batch.amend.error}</ProblemLine>}
        </div>
      }
    />
  );
}

/** The per-issue editor (advanced manual editing): one issue's clause, its Suggest a wording, and its version's
 * reading, questions and retest. It picks the issue (?issue=CZ-001, else the first open one; a version still being read
 * or waiting for its retest keeps its own issue). When the address asked for another issue, it never swaps silently:
 * a choice says which version is waiting and lets the officer review and retest it here, or go back to the issue they
 * asked for on Issues. Leaving with unsaved words asks first. */
function ManualRefine({ outlet }: { outlet: ProjectOutletContext }) {
  const [params, setParams] = useSearchParams();
  const asked = params.get('issue');
  const readingFor = recallJob('version', outlet.project.id)?.about;
  const issue = issueToRefine(outlet.project, asked, readingFor);

  // Puts the chosen issue in the address when it has none, so coming back, or the reload after Create, keeps it.
  useEffect(() => {
    if (issue && !asked) setParams({ issue: issue.id }, { replace: true });
  }, [issue, asked, setParams]);

  if (!issue) {
    const issuesPath = `/projects/${encodeURIComponent(outlet.project.id)}/issues`;
    return (
      <MessagePane
        heading={stepNames.refine}
        title={refineWords.noIssue}
        action={
          <Button asChild variant="outline">
            <Link to={issuesPath} className="no-underline">
              {refineWords.openIssues}
            </Link>
          </Button>
        }
      />
    );
  }
  const held = heldVersion(outlet, asked, issue.id, readingFor);
  const projectPath = `/projects/${encodeURIComponent(outlet.project.id)}`;
  return (
    <div className="flex flex-col gap-gutter">
      {held && (
        <HeldVersionChoice
          held={held}
          onReview={() => setParams({ issue: held.heldIssue }, { replace: true })}
          backHref={`${projectPath}/issues/${encodeURIComponent(held.asked)}`}
        />
      )}
      <RefineLoader key={issue.id} outlet={outlet} issue={issue} />
    </div>
  );
}

/** Finds the version that keeps the issue on screen when the address asked for another: one still being read, or
 * read but not yet retested. Nothing when the address asked for the issue shown. */
function heldVersion(outlet: ProjectOutletContext, asked: string | null, shown: string, readingFor?: string): HeldVersion | undefined {
  if (!asked || asked === shown) return undefined;
  const version = versionAwaitingRetest(outlet.project)?.version.number ?? (readingFor ? (latestConfirmed(outlet.project)?.number ?? 0) + 1 : undefined);
  return version === undefined ? undefined : { version, heldIssue: shown, asked };
}

type Loaded = { status: 'loading' } | { status: 'failed'; error: string } | { status: 'ready'; detail: IssueDetail };

interface RefineLoaderProps {
  outlet: ProjectOutletContext;
  issue: Issue;
}

/** Opens the issue with its clause, test citizens and kept suggestion, showing still rows meanwhile. */
function RefineLoader({ outlet, issue }: RefineLoaderProps) {
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const projectId = outlet.project.id;

  useEffect(() => {
    let current = true;
    void getIssue(projectId, issue.id).then((answer) => {
      if (current) setLoaded(answer.ok ? { status: 'ready', detail: answer.data } : { status: 'failed', error: answer.error });
    });
    return () => {
      current = false;
    };
  }, [projectId, issue.id]);

  if (loaded.status === 'loading') return <RefineLoading clauseId={issue.clauseId} />;
  if (loaded.status === 'failed') {
    return <MessagePane heading={refineWords.changeTitle(issue.clauseId)} title={refineWords.loadFailed(loaded.error)} />;
  }
  if (!loaded.detail.clause) return <MessagePane heading={refineWords.changeTitle(issue.clauseId)} title={refineWords.noClause} />;
  return <RefineFlow outlet={outlet} detail={loaded.detail} clause={loaded.detail.clause} />;
}

/** The two panels while the issue loads: their titles and gently pulsing placeholder rows. */
function RefineLoading({ clauseId }: { clauseId: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  useRevealMotion(rootRef, clauseId, { fromY: 6, duration: 0.2 });

  return (
    <div ref={rootRef} className="grid grid-cols-1 items-start gap-gutter split:grid-cols-[minmax(0,1.55fr)_minmax(300px,1fr)]">
      <Pane header={<h2 className="text-title text-ink">{refineWords.changeTitle(clauseId)}</h2>}>
        <div className="animate-pulse">
          <LoadingRows rows={4} />
        </div>
      </Pane>
      <Pane header={<h2 className="text-title text-ink">{refineWords.whoTitle}</h2>}>
        <div className="animate-pulse">
          <LoadingRows rows={3} />
        </div>
      </Pane>
    </div>
  );
}

interface RefineFlowProps {
  outlet: ProjectOutletContext;
  detail: IssueDetail;
  clause: NonNullable<IssueDetail['clause']>;
}

/** Runs the Refine step for one opened issue. */
function RefineFlow({ outlet, detail, clause }: RefineFlowProps) {
  const { project, reload, setStatusLine } = outlet;
  const navigate = useNavigate();
  const [unsaved, setUnsaved] = useState(false);
  const leave = useLeaveGuard(unsaved);
  const base = latestConfirmed(project);
  const issue = detail.issue;

  // Opens Results once the new version is retested, telling it to play its motion once.
  const openRetest = useCallback(
    () => void navigate(`/projects/${encodeURIComponent(project.id)}/retest`, { state: freshRetestState }),
    [navigate, project.id],
  );

  const fix = useFixJob({ project, issueId: issue.id, clauseId: clause.id, stored: detail.suggestion, reload });
  const flow = useVersionFlow({ project, issueId: issue.id, reload, onRetested: openRetest });

  useEffect(() => {
    setStatusLine(refineWords.statusLine(clause.id, issue.id));
  }, [clause.id, issue.id, setStatusLine]);

  return (
    <RefineScreen
      issue={issue}
      clause={clause}
      otherClauses={base?.model.clauses.filter((candidate) => candidate.id !== clause.id)}
      baseVersion={base?.number ?? 1}
      witnesses={detail.witnesses}
      clauseText={clauseLookup(base)}
      suggestion={fix.view}
      onSuggest={fix.start}
      onDismissSuggestion={fix.dismiss}
      phase={flow.phase}
      sentDraft={flow.sent}
      onCreate={(draft) => flow.create(clause.id, draft)}
      answeringId={flow.answeringId}
      answerError={flow.answerError}
      onAnswer={flow.answer}
      onRetest={flow.retest}
      suiteSize={project.suite.length}
      onUnsavedChange={setUnsaved}
      leave={leave}
      issuesHref={`/projects/${encodeURIComponent(project.id)}/issues`}
    />
  );
}
