import { useRef, useState } from 'react';
import { useParams } from 'react-router';
import { issuesWords } from '@constants/copy';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { cn } from '@utils/cn';
import { AskAboutIssue } from './AskAboutIssue';
import { IssueDetail, IssueDetailFailed, IssueDetailLoading } from './IssueDetail';
import { IssueWitnesses, IssueWitnessesLoading } from './IssueWitnesses';
import { useListedIssues } from './issueListContext';
import { clauseSourceOf, latestConfirmedVersion } from './issueProjectFacts';
import { useAskAboutIssue } from './useAskAboutIssue';
import { useIssueDetail } from './useIssueData';
import { useContentReveal } from './useIssuesMotion';

// The open issue, /projects/:id/issues/:issueId, in the right workspace column in officer triage order: (1) the
// issue's panel (header, the Ask box opened in place under it, impact, the AI's view, the clause), then (2) Who this
// affects with the chosen citizen's card. Animates smoothly between issues and keeps per-issue drafts, answers, the
// Ask box's open state and citizen choices.

const STACK = 'flex min-w-0 flex-col gap-gutter';
/** Dims the issue being left, only once the next one takes a moment, so a quick switch never blinks. */
const WAITING = 'opacity-60 transition-opacity delay-150';

/** Loads the open issue and renders its panel, with the Ask box in place, and the citizens it affects. */
export function IssueDetailRoute() {
  const { project, reload } = useProjectOutlet();
  const { issueId = '' } = useParams();
  const listed = useListedIssues();
  const { result, pending } = useIssueDetail(project.id, issueId);
  const shownId = result?.ok ? result.data.issue.id : issueId;
  const asked = useAskAboutIssue(project.id, shownId, reload);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  // Whether the officer opened or closed the Ask box, per issue; until they do, it is open only with something in it.
  const [askOpenFor, setAskOpenFor] = useState<Record<string, boolean>>({});
  // The issue whose Ask box the header button just opened, so the cursor goes into its question box.
  const [focusAskFor, setFocusAskFor] = useState<string | undefined>(undefined);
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
  const hasAsked = Boolean(asked.draft || asked.answer || asked.asking || asked.error);
  const askOpen = askOpenFor[issue.id] ?? hasAsked;
  const clauseSource = clauseSourceOf(version);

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
        link={`${window.location.origin}${issuePath}`}
        onAsk={() => {
          setAskOpenFor((all) => ({ ...all, [issue.id]: !askOpen }));
          setFocusAskFor(askOpen ? undefined : issue.id);
        }}
        askOpen={askOpen}
        askPanel={
          <AskAboutIssue
            key={`ask:${issue.id}`}
            focusOnOpen={focusAskFor === issue.id}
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
        }
      />
      <IssueWitnesses
        key={`witnesses:${issue.id}`}
        issue={issue}
        witnesses={witnesses}
        selectedId={chosen[issue.id]}
        onSelect={(citizenId) => setChosen((all) => ({ ...all, [issue.id]: citizenId }))}
        // The issue's own clause is quoted in the panel above, so the card doesn't quote it a second time.
        clauseText={(clauseId) => (clauseId === issue.clauseId ? undefined : clauseSource(clauseId))}
      />
    </div>
  );
}
