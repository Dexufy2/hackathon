import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { versionHistory, type ProjectResponse as Project, type RetestResult } from '@civic/core';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import { DiscoveryBar, type DiscoveryState } from './DiscoveryBar';
import { ResolutionSummary, VerdictTag } from './ResolutionSummary';
import { ResultsHeadline } from './ResultsHeadline';
import { householdsLine, scorecardOf } from './resultsFacts';
import { ClauseDiff } from './ClauseDiff';
import { RetestCounts } from './RetestCounts';
import { RetestImpactDeltaCard } from './RetestImpactDeltaCard';
import type { RetestChange } from './retestFacts';
import { basisWords, resultsWords, reviewWords } from './revisionsCopy';
import { SideEffectBanner, type DecideHandler } from './SideEffectBanner';
import { TransitionTable } from './TransitionTable';
import { VersionHistoryTable } from './VersionHistoryTable';

// Step 6, "Policy improvement results": the executive scorecard of one retest, answering four questions in order.
// (1) What improved: the headline and the before-and-after barrier comparison against version 1. (2) Which issues are
// resolved: the four counts and each issue's evidence-based status, a page at a time. (3) What broke: the regression
// analysis, with the officer's call on each side effect. The version history follows, then the details (clause changes,
// citizen transitions, methodology and Look for new issues) as tabs, one shown at a time, so the scorecard stays short.
// Generate report closes the page. There is no Fix remaining issues: the fix loop ends here, so it can't go round again.

interface ResultsScreenProps {
  project: Project;
  result: RetestResult;
  change?: RetestChange;
  fresh?: boolean;
  onDecide?: DecideHandler;
  discovery?: DiscoveryState;
  onOpenReport: () => void;
  issueHref: (issueId: string) => string;
}

/** Shows the scorecard for a retest. */
export function ResultsScreen(props: ResultsScreenProps) {
  const { project, result, change, fresh, onDecide, discovery, onOpenReport, issueHref } = props;
  const card = scorecardOf(project, result);
  const worseIssues = card.outcomes.filter((outcome) => card.summary.worseIssueIds.includes(outcome.issueId));
  const households = householdsLine(card.summary);
  const version = project.versions.find((candidate) => candidate.number === result.toVersion);

  return (
    <div className="flex min-w-0 flex-col gap-gutter">
      <ResultsHeadline headline={card.headline} barriers={card.barriers} toVersion={result.toVersion} />

      <ResolutionSummary summary={card.summary} outcomes={card.outcomes} issues={project.issues} version={result.toVersion} issueHref={issueHref} />

      {card.summary.gotWorse && (
        <Section title={resultsWords.regressionTitle}>
          <div className="grid gap-4">
            {card.summary.regressions > 0 && <p className="text-body text-ink">{resultsWords.regressionLead(card.summary.regressions)}</p>}
            {households && <p className="text-body text-ink tabular-nums">{households}</p>}
            <SideEffectBanner result={result} citizens={project.suite} onDecide={onDecide} />
            {worseIssues.length > 0 && (
              <ul className="grid gap-2">
                {worseIssues.map((outcome) => (
                  <li key={outcome.issueId} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-table text-ink">
                    <VerdictTag verdict={outcome.verdict} />
                    <span className="font-num font-semibold tabular-nums">{outcome.issueId}</span>
                    <span>{project.issues.find((issue) => issue.id === outcome.issueId)?.title}</span>
                    <span className="text-meta text-ink-muted">{basisWords[outcome.basis](result.toVersion)}</span>
                    <span className="font-num text-meta text-ink-muted tabular-nums">{resultsWords.witnessMove(outcome.witnessesBefore, outcome.witnessesAfter)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Section>
      )}

      <VersionHistoryTable rows={versionHistory(project)} current={result.toVersion} />

      <DetailTabs
        tabs={[
          change && {
            id: 'changes',
            title: resultsWords.changesTitle,
            body: (
              <>
                {version?.amendments && version.amendments.length > 0 && (
                  <ul className="mb-4 grid gap-2">
                    {version.amendments.map((amendment) => (
                      <li key={amendment.clauseId} className="text-table text-ink">
                        <span className="font-semibold">{`${reviewWords.clause(amendment.clauseId)}: `}</span>
                        {amendment.rationale}
                        <span className="ml-1 text-meta text-ink-muted">{`(${resultsWords.rationale(amendment.addressesIssueIds)})`}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="grid min-w-0 grid-cols-1 gap-4">
                  {change.clauses.map((clause) => (
                    <ClauseDiff
                      key={clause.clauseId}
                      clauseId={clause.clauseId}
                      before={clause.before}
                      after={clause.after}
                      fromVersion={change.fromVersion}
                      toVersion={change.toVersion}
                    />
                  ))}
                </div>
              </>
            ),
          },
          {
            id: 'transitions',
            title: resultsWords.transitionsTitle,
            body: (
              <>
                <RetestCounts result={result} />
                {result.impactDelta && <RetestImpactDeltaCard delta={result.impactDelta} className="mt-4" />}
                <TransitionTable result={result} citizens={project.suite} earlier={project.retests.filter((r) => r !== result)} fresh={fresh} className="mt-5" />
              </>
            ),
          },
          {
            id: 'methodology',
            title: resultsWords.methodologyTitle,
            body: (
              <ul className="grid max-w-[80ch] list-disc gap-2 pl-5 text-body text-ink">
                {resultsWords.methodology.map((line) => <li key={line}>{line}</li>)}
              </ul>
            ),
          },
          discovery && { id: 'checks', title: resultsWords.moreChecksTitle, body: <DiscoveryBar discovery={discovery} /> },
        ]}
      />

      <div className="flex justify-end">
        <Button size="lg" className="h-11 px-5 text-body" onClick={onOpenReport}>
          {resultsWords.generateReport}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </div>
  );
}

/** A titled panel of the scorecard. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="rounded-panel border border-hairline bg-panel px-5 py-4 design:px-6">
      <h2 id={headingId} className="mb-3 text-section text-ink">{title}</h2>
      {children}
    </section>
  );
}

interface DetailTab {
  id: string;
  title: string;
  body: ReactNode;
}

/** The scorecard's details as one panel of tabs: one section shown at a time instead of a stack of folds. Arrow keys,
 * Home and End move between the tabs, and only the selected tab sits in the Tab order. */
function DetailTabs({ tabs: given }: { tabs: (DetailTab | false | undefined)[] }) {
  const tabs = given.filter((tab): tab is DetailTab => Boolean(tab));
  const [chosen, setChosen] = useState(tabs[0]?.id);
  const baseId = useId();
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const active = tabs.find((tab) => tab.id === chosen) ?? tabs[0];
  if (!active) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.indexOf(active);
    const moves: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    const to = moves[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    if (!next) return;
    setChosen(next.id);
    buttons.current.get(next.id)?.focus();
  };

  return (
    <section aria-label={resultsWords.detailsTitle} className="min-w-0 rounded-panel border border-hairline bg-panel">
      <div role="tablist" aria-label={resultsWords.detailsTitle} onKeyDown={onKeyDown} className="flex min-w-0 gap-x-1 overflow-x-auto border-b border-hairline px-3 design:px-4">
        {tabs.map((tab) => {
          const selected = tab.id === active.id;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                if (element) buttons.current.set(tab.id, element);
                else buttons.current.delete(tab.id);
              }}
              type="button"
              role="tab"
              id={`${baseId}-${tab.id}-tab`}
              aria-selected={selected}
              aria-controls={`${baseId}-${tab.id}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setChosen(tab.id)}
              className={cn(
                '-mb-px inline-flex h-12 shrink-0 cursor-pointer items-center border-b-2 px-2 text-table font-semibold whitespace-nowrap transition-colors sm:px-3',
                selected ? 'border-signboard text-signboard' : 'border-transparent text-ink-muted hover:border-control hover:text-ink',
              )}
            >
              {tab.title}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${baseId}-${active.id}-panel`} aria-labelledby={`${baseId}-${active.id}-tab`} className="min-w-0 px-5 py-5 design:px-6">
        {active.body}
      </div>
    </section>
  );
}
