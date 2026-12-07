import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { Issue } from '@civic/core';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { refineWords, stepNames } from '@constants/copy';
import type { IssueDetail } from '@domain/issues';
import type { ProjectOutletContext } from '@domain/projects';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { getIssue } from '@services/issueApi';
import { HeldVersionChoice, type HeldVersion } from './HeldVersionChoice';
import { recallJob } from './jobMemory';
import { MessagePane } from './MessagePane';
import { clauseLookup, issueToRefine, versionAwaitingRetest } from './refineFacts';
import { RefineScreen } from './RefineScreen';
import { freshRetestState, latestConfirmed } from './retestFacts';
import { useFixJob } from './useFixJob';
import { useLeaveGuard } from './useLeaveGuard';
import { useRevealMotion } from './useRefineMotion';
import { useVersionFlow } from './useVersionFlow';

// The Refine step's route element. It picks the issue (?issue=CZ-001, else the first open one; a version still being
// read or waiting for its retest keeps its own issue). When the address asked for another issue, it never swaps
// silently: a choice says which version is waiting and lets the officer review and retest it here, or go back to the
// issue they asked for on Issues (there is no way to discard a made version, so nothing is thrown away). It opens it with
// its clause and test citizens, runs "Suggest a wording" and the new version's reading, confirmation and retest, then
// opens Retest. Leaving with unsaved words asks first. The top bar says which clause is changing and what each AI job
// cost.

/** Shows the Refine screen for the chosen issue, or the step's locked or empty line. */
export function RefineRoute() {
  const outlet = useProjectOutlet();
  const [params, setParams] = useSearchParams();
  const locked = outlet.steps.refine === 'locked';
  const asked = params.get('issue');
  const readingFor = locked ? undefined : recallJob('version', outlet.project.id)?.about;
  const issue = locked ? undefined : issueToRefine(outlet.project, asked, readingFor);

  // Puts the chosen issue in the address when it has none, so coming back, or the reload after Create, keeps it.
  useEffect(() => {
    if (issue && !asked) setParams({ issue: issue.id }, { replace: true });
  }, [issue, asked, setParams]);

  // Checked before anything reads a version, so a locked project is never read further.
  if (locked) return <MessagePane heading={stepNames.refine} title={refineWords.locked} />;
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
  const { project, reload, setStatusLine, setRunCostUsd } = outlet;
  const navigate = useNavigate();
  const [unsaved, setUnsaved] = useState(false);
  const leave = useLeaveGuard(unsaved);
  const base = latestConfirmed(project);
  const issue = detail.issue;

  // Shows what the suggestion cost in the top bar, labelled as this suggestion.
  const suggestionCost = useCallback((usd: number) => setRunCostUsd(usd, refineWords.thisSuggestion), [setRunCostUsd]);
  // Opens Results once the new version is retested, telling it to play its motion once.
  const openRetest = useCallback(
    () => void navigate(`/projects/${encodeURIComponent(project.id)}/retest`, { state: freshRetestState }),
    [navigate, project.id],
  );

  const fix = useFixJob({ project, issueId: issue.id, clauseId: clause.id, stored: detail.suggestion, reload, onCost: suggestionCost });
  const flow = useVersionFlow({ project, issueId: issue.id, reload, onCost: setRunCostUsd, onRetested: openRetest });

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
    />
  );
}
