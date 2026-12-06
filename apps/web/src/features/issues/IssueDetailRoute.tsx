import { useState } from 'react';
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

// The open issue, /projects/:id/issues/:issueId: a link that can be shared. It is the child of IssuesRoute and draws
// in the list's Outlet, in the wide column, as two panels: the issue and Who this affects. Moving between issues
// keeps it mounted, so the question typed and the citizen chosen are kept per issue. The impact line comes only with
// the issue list, which IssuesRoute hands down, so on first open the panels wait for both and nothing arrives late.
// While the next issue loads, the one shown stays, dimmed and inert, then the new one opens at its top.

const COLUMNS = 'grid h-full min-h-0 grid-cols-[minmax(0,1fr)_var(--side-panel-width)] grid-rows-[minmax(0,1fr)] gap-gutter';
/** Dims the issue being left, only once the next one takes a moment, so a quick switch never blinks. */
const WAITING = 'opacity-60 transition-opacity delay-150';

/** Loads the open issue and draws its panels, with Ask about this issue and the chosen citizen. */
export function IssueDetailRoute() {
  const { project, reload } = useProjectOutlet();
  const { issueId = '' } = useParams();
  const listed = useListedIssues();
  const { result, pending } = useIssueDetail(project.id, issueId);
  const shownId = result?.ok ? result.data.issue.id : issueId;
  const asked = useAskAboutIssue(project.id, shownId, reload);
  const [chosen, setChosen] = useState<Record<string, string>>({});

  if (!result || !listed) {
    return (
      <div className={COLUMNS}>
        <IssueDetailLoading issueId={issueId} />
        <IssueWitnessesLoading />
      </div>
    );
  }
  if (!result.ok) {
    return (
      <div className={COLUMNS}>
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
    <div className={cn(COLUMNS, pending && WAITING)} aria-busy={pending || undefined} inert={pending || undefined}>
      <IssueDetail
        key={`detail:${issue.id}`}
        issue={issue}
        reach={witnesses.length}
        clause={clause}
        version={version?.number}
        impact={impact}
        evidenceLimit={issuesWords.evidenceLimit(testedPlace(project))}
        link={`${window.location.origin}${issuePath}`}
        refineHref={`${projectPath}/refine?issue=${encodeURIComponent(issue.id)}`}
        ask={
          <AskAboutIssue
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
        clauseText={clauseSourceOf(version)}
      />
    </div>
  );
}
