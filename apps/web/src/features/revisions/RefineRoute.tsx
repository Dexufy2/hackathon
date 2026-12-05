import { useCallback, useEffect, useState } from 'react';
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
import { MessagePane } from './MessagePane';
import { clauseLookup, issueToRefine, versionInputOf } from './refineFacts';
import { RefineScreen } from './RefineScreen';
import { freshRetestState, latestConfirmed } from './retestFacts';
import { useFixJob } from './useFixJob';
import { useLeaveGuard } from './useLeaveGuard';
import { useVersionFlow } from './useVersionFlow';

// The Refine step's route element. It picks the issue (?issue=CZ-001, else the first open one), opens it with its
// clause and test citizens, runs "Suggest a wording" and the new version's reading, confirmation and retest, then opens
// Retest. Leaving with unsaved words asks first. The top bar says which clause is changing and what each AI job cost.

/** Shows the Refine screen for the chosen issue, or the step's locked or empty line. */
export function RefineRoute() {
  const outlet = useProjectOutlet();
  const [params] = useSearchParams();
  // Checked before anything reads a version, so a locked project is never read further.
  if (outlet.steps.refine === 'locked') return <MessagePane heading={stepNames.refine} title={refineWords.locked} />;
  const issue = issueToRefine(outlet.project, params.get('issue'));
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
  return <RefineLoader key={issue.id} outlet={outlet} issue={issue} />;
}

type Loaded = { status: 'loading' } | { status: 'failed'; error: string } | { status: 'ready'; detail: IssueDetail };

/** Opens the issue with its clause, test citizens and kept suggestion, showing still rows meanwhile. */
function RefineLoader({ outlet, issue }: { outlet: ProjectOutletContext; issue: Issue }) {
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

/** The two panels while the issue loads: their titles and still rows. */
function RefineLoading({ clauseId }: { clauseId: string }) {
  return (
    <div className="grid h-full min-h-0 grid-cols-[482px_minmax(0,1fr)] gap-gutter design:grid-cols-[532px_minmax(0,1fr)]">
      <Pane header={<h2 className="text-title text-ink">{refineWords.changeTitle(clauseId)}</h2>}>
        <LoadingRows rows={4} />
      </Pane>
      <Pane header={<h2 className="text-title text-ink">{refineWords.whoTitle}</h2>}>
        <LoadingRows rows={3} />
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

  const suggestionCost = useCallback((usd: number) => setRunCostUsd(usd, refineWords.thisSuggestion), [setRunCostUsd]);
  const readingCost = useCallback((usd: number) => setRunCostUsd(usd, refineWords.thisReading), [setRunCostUsd]);
  const openRetest = useCallback(
    () => void navigate(`/projects/${encodeURIComponent(project.id)}/retest`, { state: freshRetestState }),
    [navigate, project.id],
  );

  const fix = useFixJob({ project, issueId: issue.id, clauseId: clause.id, stored: detail.suggestion, reload, onCost: suggestionCost });
  const flow = useVersionFlow({ project, reload, onCost: readingCost, onRetested: openRetest });

  useEffect(() => {
    setStatusLine(refineWords.statusLine(clause.id, issue.id));
  }, [clause.id, issue.id, setStatusLine]);

  return (
    <RefineScreen
      issue={issue}
      clause={clause}
      baseVersion={base?.number ?? 1}
      witnesses={detail.witnesses}
      clauseText={clauseLookup(base)}
      suggestion={fix.view}
      onSuggest={fix.start}
      onDismissSuggestion={fix.dismiss}
      phase={flow.phase}
      onCreate={(draft) => flow.create(versionInputOf(clause.id, draft))}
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
