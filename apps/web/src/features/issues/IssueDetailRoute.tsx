import { useRef, useState } from 'react';
import { useParams } from 'react-router';
import { issuesWords } from '@constants/copy';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { cn } from '@utils/cn';
import { AskAboutIssue } from './AskAboutIssue';
import { IssueDetail, IssueDetailFailed, IssueDetailLoading } from './IssueDetail';
import { IssueWitnesses, IssueWitnessesLoading } from './IssueWitnesses';
import { useListedIssues } from './issueListContext';
import { clauseSourceOf, latestConfirmedVersion, testedPlace } from './issueProjectFacts';
import { useAskAboutIssue } from './useAskAboutIssue';
import { useIssueDetail } from './useIssueData';
import { useContentReveal } from './useIssuesMotion';

// The open issue, /projects/:id/issues/:issueId: draws in the right workspace column in real officer triage order:
// (1) Hero Header + Impact + Policy Clause & AI Judgement, (2) Who This Affects + Citizen Card, (3) Ask AI helper
// card at the bottom. Animates smoothly between issues with GSAP and preserves per-issue drafts and citizen choices.

const STACK = 'flex min-w-0 flex-col gap-gutter';
/** Dims the issue being left, only once the next one takes a moment, so a quick switch never blinks. */
const WAITING = 'opacity-60 transition-opacity delay-150';

/** Loads the open issue and renders its hero evidence, affected citizens, and bottom Ask AI helper card. */
export function IssueDetailRoute() {
  const { project, reload } = useProjectOutlet();
  const { issueId = '' } = useParams();
  const listed = useListedIssues();
  const { result, pending } = useIssueDetail(project.id, issueId);
  const shownId = result?.ok ? result.data.issue.id : issueId;
  const asked = useAskAboutIssue(project.id, shownId, reload);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  // Counts presses of the header's Ask button: each one reopens the Ask card with the cursor in its box.
  const [askOpened, setAskOpened] = useState(0);
  const workspaceRef = useRef<HTMLDivElement>(null);

  useContentReveal(workspaceRef, result?.ok ? result.data.issue.id : 'loading');

  if (!result || !listed) {
    return (
      <div className={STACK}>
        <IssueDetailLoading issueId={issueId} />
        <IssueWitnessesLoading />
      </div>
    );
  }
  if (!result.ok) {
    return (
      <div className={STACK}>
        <IssueDetailFailed issueId={issueId} message={result.error} />
      </div>
    );
  }

  const { issue, clause, witnesses } = result.data;
  const version = latestConfirmedVersion(project);
  const impact = listed.find((candidate) => candidate.id === issue.id)?.impact;
  const projectPath = `/projects/${encodeURIComponent(project.id)}`;
  const issuePath = `${projectPath}/issues/${encodeURIComponent(issue.id)}`;

  return (
    <div
      ref={workspaceRef}
      className={cn(STACK, pending && WAITING)}
      aria-busy={pending || undefined}
      inert={pending || undefined}
    >
      <IssueDetail
        key={`detail:${issue.id}`}
        issue={issue}
        reach={witnesses.length}
        clause={clause}
        version={version?.number}
        impact={impact}
        evidenceLimit={issuesWords.evidenceLimit(testedPlace(project))}
        link={`${window.location.origin}${issuePath}`}
        onAsk={() => setAskOpened((count) => count + 1)}
      />
      <IssueWitnesses
        key={`witnesses:${issue.id}`}
        issue={issue}
        witnesses={witnesses}
        selectedId={chosen[issue.id]}
        onSelect={(citizenId) => setChosen((all) => ({ ...all, [issue.id]: citizenId }))}
        clauseText={clauseSourceOf(version)}
      />
      <AskAboutIssue
        key={`ask:${issue.id}:${askOpened}`}
        startOpen={askOpened > 0}
        draft={asked.draft}
        onDraftChange={asked.setDraft}
        onAsk={asked.ask}
        asking={asked.asking}
        question={asked.question}
        answer={asked.answer}
        error={asked.error}
        errorKind={asked.errorKind}
        heldReason={clause ? undefined : issuesWords.clauseGone}
      />
    </div>
  );
}
