import { useId, useState, type ReactNode } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { versionHistory, type Project, type RetestResult } from '@civic/core';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import { DiscoveryBar, type DiscoveryState } from './DiscoveryBar';
import { ResolutionSummary, VerdictTag } from './ResolutionSummary';
import { ResultsHeadline } from './ResultsHeadline';
import { scorecardOf } from './resultsFacts';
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
// resolved: the four counts and each issue's evidence-based status. (3) What broke: the regression analysis, with the
// officer's call on each side effect. (4) What next: Fix remaining issues (back to Issues for the next version, never
// back to Prepare or Population) and Generate report. The version history follows, and the clause changes, citizen
// transitions, methodology and Look for new issues sit folded below so the scorecard stays short.

interface ResultsScreenProps {
  project: Project;
  result: RetestResult;
  change?: RetestChange;
  fresh?: boolean;
  onDecide?: DecideHandler;
  discovery?: DiscoveryState;
  onFixRemaining: (issueIds: string[]) => void;
  onOpenReport: () => void;
  issueHref: (issueId: string) => string;
}

/** Shows the scorecard for a retest. */
export function ResultsScreen(props: ResultsScreenProps) {
  const { project, result, change, fresh, onDecide, discovery, onFixRemaining, onOpenReport, issueHref } = props;
  const card = scorecardOf(project, result);
  const regressedIssues = card.outcomes.filter((outcome) => outcome.verdict === 'regression' || outcome.verdict === 'reopened');
  const version = project.versions.find((candidate) => candidate.number === result.toVersion);

  return (
    <div className="flex min-w-0 flex-col gap-gutter">
      <ResultsHeadline headline={card.headline} barriers={card.barriers} toVersion={result.toVersion} />

      <ResolutionSummary summary={card.summary} outcomes={card.outcomes} issues={project.issues} version={result.toVersion} issueHref={issueHref} />

      <Section title={resultsWords.regressionTitle}>
        {card.summary.regressions === 0 && regressedIssues.length === 0 ? (
          <p className="text-body text-ink">{resultsWords.regressionNone}</p>
        ) : (
          <div className="grid gap-4">
            {card.summary.regressions > 0 && <p className="text-body text-ink">{resultsWords.regressionLead(card.summary.regressions)}</p>}
            <SideEffectBanner result={result} citizens={project.suite} onDecide={onDecide} />
            {regressedIssues.length > 0 && (
              <ul className="grid gap-2">
                {regressedIssues.map((outcome) => (
                  <li key={outcome.issueId} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-table text-ink">
                    <VerdictTag verdict={outcome.verdict} />
                    <span className="font-num font-semibold tabular-nums">{outcome.issueId}</span>
                    <span>{project.issues.find((issue) => issue.id === outcome.issueId)?.title}</span>
                    <span className="text-meta text-ink-muted">{basisWords[outcome.basis](result.toVersion)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Section>

      <NextActions remaining={card.remaining} onFixRemaining={onFixRemaining} onOpenReport={onOpenReport} />

      <VersionHistoryTable rows={versionHistory(project)} current={result.toVersion} />

      <section aria-label={resultsWords.detailsTitle} className="grid gap-3">
        {change && (
          <Disclosure title={resultsWords.changesTitle}>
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
          </Disclosure>
        )}
        <Disclosure title={resultsWords.transitionsTitle}>
          <RetestCounts result={result} />
          {result.impactDelta && <RetestImpactDeltaCard delta={result.impactDelta} className="mt-4" />}
          <TransitionTable result={result} citizens={project.suite} earlier={project.retests.filter((r) => r !== result)} fresh={fresh} className="mt-5" />
        </Disclosure>
        <Disclosure title={resultsWords.methodologyTitle}>
          <ul className="grid max-w-[80ch] list-disc gap-2 pl-5 text-body text-ink">
            {resultsWords.methodology.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </Disclosure>
        {discovery && (
          <Disclosure title={resultsWords.moreChecksTitle}>
            <DiscoveryBar discovery={discovery} />
          </Disclosure>
        )}
      </section>
    </div>
  );
}

/** The fourth executive answer: the two ways on from this retest. */
function NextActions({ remaining, onFixRemaining, onOpenReport }: { remaining: string[]; onFixRemaining: (ids: string[]) => void; onOpenReport: () => void }) {
  return (
    <Section title={resultsWords.nextTitle}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="max-w-[60ch] text-meta text-ink-muted">
          {remaining.length > 0 ? resultsWords.fixRemainingHint : resultsWords.nothingRemaining}
        </p>
        <div className="flex flex-wrap gap-2">
          {remaining.length > 0 && (
            <Button size="lg" variant="outline" className="h-11" onClick={() => onFixRemaining(remaining)}>
              {resultsWords.fixRemaining(remaining.length)}
            </Button>
          )}
          <Button size="lg" className="h-11 px-5 text-body" onClick={onOpenReport}>
            {resultsWords.generateReport}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>
    </Section>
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

/** A folded detail section: its title is a button that opens and closes it. */
function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  return (
    <section className="min-w-0 rounded-panel border border-hairline bg-panel">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((shown) => !shown)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-panel px-5 py-3.5 text-left text-title text-ink hover:bg-panel-hover design:px-6"
        >
          {title}
          <ChevronDown aria-hidden="true" className={cn('size-4.5 shrink-0 text-ink-muted transition-transform', open && 'rotate-180')} />
        </button>
      </h2>
      <div id={bodyId} hidden={!open} className="min-w-0 border-t border-hairline px-5 py-5 design:px-6">
        {open && children}
      </div>
    </section>
  );
}
