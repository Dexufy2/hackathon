import { useState } from 'react';
import { useParams } from 'react-router';
import { issuesWords } from '@constants/copy';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { AskAboutIssue } from './AskAboutIssue';
import { IssueDetail, IssueDetailFailed, IssueDetailLoading } from './IssueDetail';
import { IssueWitnesses, IssueWitnessesLoading } from './IssueWitnesses';
import { clauseSourceOf, latestConfirmedVersion, testedPlace } from './issueProjectFacts';
import { useAskAboutIssue } from './useAskAboutIssue';
import { useIssueDetail, useIssueList } from './useIssueData';

// The open issue, /projects/:id/issues/:issueId: a link that can be shared. It is the child of IssuesRoute and draws
// in the list's Outlet, in the wide column, as two panels: the issue and Who this affects. Moving between issues
// keeps it mounted, so the question typed and the citizen chosen are kept per issue. The impact line comes only with
// the issue list, so the list is read here too.

const COLUMNS = 'grid h-full min-h-0 grid-cols-[minmax(0,1fr)_var(--side-panel-width)] grid-rows-[minmax(0,1fr)] gap-gutter';

/** Loads the open issue and draws its panels, with Ask about this issue and the chosen citizen. */
export function IssueDetailRoute() {
  const { project, reload } = useProjectOutlet();
  const { issueId = '' } = useParams();
  const loaded = useIssueDetail(project.id, issueId);
  const listed = useIssueList(project.id, true);
  const asked = useAskAboutIssue(project.id, issueId, reload);
  const [chosen, setChosen] = useState<Record<string, string>>({});

  if (!loaded) {
    return (
      <div className={COLUMNS}>
        <IssueDetailLoading issueId={issueId} />
        <IssueWitnessesLoading />
      </div>
    );
  }
  if (!loaded.ok) {
    return (
      <div className={COLUMNS}>
        <IssueDetailFailed issueId={issueId} message={loaded.error} />
      </div>
    );
  }

  const { issue, clause, witnesses } = loaded.data;
  const version = latestConfirmedVersion(project);
  const impact = listed?.ok ? listed.data.issues.find((candidate) => candidate.id === issue.id)?.impact : undefined;
  const projectPath = `/projects/${encodeURIComponent(project.id)}`;
  const issuePath = `${projectPath}/issues/${encodeURIComponent(issue.id)}`;
  return (
    <div className={COLUMNS}>
      <IssueDetail
        issue={issue}
        clause={clause}
        version={version?.number}
        impact={impact}
        evidenceLimit={issuesWords.evidenceLimit(testedPlace(project))}
        link={`${window.location.origin}${issuePath}`}
        refineHref={`${projectPath}/refine?issue=${encodeURIComponent(issue.id)}`}
        ask={
          <AskAboutIssue
            key={issue.id}
            draft={asked.draft}
            onDraftChange={asked.setDraft}
            onAsk={asked.ask}
            asking={asked.asking}
            answer={asked.answer}
            error={asked.error}
          />
        }
      />
      <IssueWitnesses
        issue={issue}
        witnesses={witnesses}
        selectedId={chosen[issue.id]}
        onSelect={(citizenId) => setChosen((all) => ({ ...all, [issue.id]: citizenId }))}
        clauseText={clauseSourceOf(version)}
      />
    </div>
  );
}
