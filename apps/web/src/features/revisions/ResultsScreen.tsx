import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { issueTally, readableIssueTitle, type ProjectResponse as Project, type RetestResult } from '@civic/core';
import { ActionBar, ActionBarActions, ActionBarLead } from '@components/ActionBar/ActionBar';
import { Banner } from '@components/Banner/Banner';
import { Button } from '@components/ui/button';
import { retestWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { ClauseDiff, DiffLegend } from './ClauseDiff';
import { IntentSummary } from './IntentPicker';
import { OutcomeFlowChart } from './OutcomeFlowChart';
import { ResolutionSummary, VerdictTag } from './ResolutionSummary';
import { ResultsHeadline } from './ResultsHeadline';
import { assumedIn, householdsLine, scorecardOf, type Scorecard } from './resultsFacts';
import { RetestCounts } from './RetestCounts';
import { RetestImpactDeltaCard } from './RetestImpactDeltaCard';
import type { RetestChange } from './retestFacts';
import { basisWords, resultsWords, reviewWords } from './revisionsCopy';
import { SideEffectBanner, type DecideHandler } from './SideEffectBanner';
import { TransitionTable } from './TransitionTable';

// Step 6, "Policy improvement results": the executive scorecard of one retest, answering four questions in order.
// (1) What improved: the headline and the before-and-after barrier comparison against version 1. (2) Which issues are
// resolved: the four counts and each issue's evidence-based status, a page at a time. (3) What broke: the regression
// analysis, with the officer's call on each side effect. Then the details (clause changes, citizen transitions and
// methodology) as tabs, one shown at a time, so the scorecard stays short. The version record is on the Report.
// The next step sits in the action bar pinned to the foot of the window, as on every step, so it is in reach without
// scrolling: Go to Report, Back to Issues while issues are open, and, when the version left a targeted issue unfixed
// or made things worse, Start the next version in Refine's own editor. Issues are counted as Issues counts them
// (issueTally), so "Issues still open" here and "Open" there always agree.

interface ResultsScreenProps {
  project: Project;
  result: RetestResult;
  change?: RetestChange;
  fresh?: boolean;
  onDecide?: DecideHandler;
  onOpenReport: () => void;
  issueHref: (issueId: string) => string;
  /** Issues, to review what is still open. */
  issuesHref: string;
  /** Refine's own editor for one issue, to try another wording; Refine with no issue for a draft waiting there. */
  refineHref: string;
  /** True when Explore (step 8) is open and "Play as this citizen" controls may appear. */
  canExplore?: boolean;
  /** Opens Explore as the chosen test citizen. */
  onPlayCitizen?: (citizenId: string) => void;
}

/** Shows the scorecard for a retest. */
export function ResultsScreen(props: ResultsScreenProps) {
  const { project, result, change, fresh, onDecide, onOpenReport, issueHref, issuesHref, refineHref, canExplore, onPlayCitizen } = props;
  const card = scorecardOf(project, result);
  const worseIssues = card.outcomes.filter((outcome) => card.summary.worseIssueIds.includes(outcome.issueId));
  const households = householdsLine(card.summary, assumedIn(result));
  const version = project.versions.find((candidate) => candidate.number === result.toVersion);
  const latest = Math.max(...project.versions.map((candidate) => candidate.number));
  const newer = latest > result.toVersion ? latest : undefined;
  const open = issueTally(project.issues).open;

  return (
    <div className="flex min-w-0 flex-col gap-gutter">
      <ResultsHeadline headline={card.headline} barriers={card.barriers} toVersion={result.toVersion} />

      {newer !== undefined && (
        <Banner
          tone="info"
          title={retestWords.newerVersionNote(result.toVersion, newer)}
          actions={
            <Button asChild variant="outline" size="sm">
              <Link to={refineHref} className="no-underline">{resultsWords.openLaterDraft(newer)}</Link>
            </Button>
          }
        />
      )}

      <ResolutionSummary
        summary={card.summary}
        open={open}
        outcomes={card.outcomes}
        issues={project.issues}
        version={result.toVersion}
        targeted={card.targeted}
        issueHref={issueHref}
      />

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
                    <span>{readableIssueTitle(project.issues.find((issue) => issue.id === outcome.issueId)?.title ?? '')}</span>
                    <span className="text-meta text-ink-muted">{basisWords[outcome.basis](result.toVersion)}</span>
                    <span className="text-meta text-ink-muted tabular-nums">{resultsWords.witnessMove(outcome.witnessesBefore, outcome.witnessesAfter)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Section>
      )}

      <DetailTabs
        tabs={[
          change && {
            id: 'changes',
            title: resultsWords.changesTitle,
            body: <ClauseChanges change={change} amendments={version?.amendments ?? []} />,
          },
          {
            id: 'transitions',
            title: resultsWords.transitionsTitle,
            body: (
              <>
                <RetestCounts result={result} regressions={card.summary.regressions} newIssues={card.summary.newIssues} />
                <OutcomeFlowChart
                  result={result}
                  citizens={project.suite}
                  canExplore={canExplore}
                  onPlayCitizen={onPlayCitizen}
                  className="mt-4"
                />
                {result.impactDelta && <RetestImpactDeltaCard delta={result.impactDelta} impacts={result.impacts} className="mt-4" />}
                <TransitionTable
                  result={result}
                  citizens={project.suite}
                  earlier={project.retests.filter((r) => r !== result)}
                  fresh={fresh}
                  canExplore={canExplore}
                  onPlayCitizen={onPlayCitizen}
                  className="mt-5"
                />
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
        ]}
      />

      <NextStepBar card={card} open={open} version={result.toVersion} newer={newer} onOpenReport={onOpenReport} issuesHref={issuesHref} refineHref={refineHref} />
    </div>
  );
}

interface NextStepBarProps {
  card: Scorecard;
  /** Issues still open on the register, as Issues counts them. */
  open: number;
  /** The version this page retested. */
  version: number;
  /** A newer version already in Refine, not yet retested. */
  newer?: number;
  onOpenReport: () => void;
  issuesHref: string;
  refineHref: string;
}

/**
 * The pinned action bar. On the left, how many issues are still open. On the right, Go to Report last; before it,
 * Back to Issues while any are open, and, when the version left a targeted issue unfixed or more now face a barrier,
 * the way to the next version: Start version N+1 opens Refine, where the officer edits this version's clauses in place,
 * or Open version N+1 when it is already in Refine.
 */
function NextStepBar({ card, open, version, newer, onOpenReport, issuesHref, refineHref }: NextStepBarProps) {
  const unfixed = card.targeted.find((id) => card.remaining.includes(id));
  const retry = unfixed !== undefined || card.headline.tone === 'worse' ? (unfixed ?? card.remaining[0]) : undefined;
  return (
    <ActionBar>
      <ActionBarLead>
        <p className="font-semibold text-ink tabular-nums">{resultsWords.openLine(open)}</p>
      </ActionBarLead>
      <ActionBarActions>
        {open > 0 && (
          <Button asChild variant="outline">
            <Link to={issuesHref} className="no-underline">
              <ArrowLeft aria-hidden="true" className="size-4" />
              {resultsWords.backToIssues}
            </Link>
          </Button>
        )}
        {newer !== undefined ? (
          <Button asChild variant="outline">
            <Link to={refineHref} className="no-underline">{resultsWords.openLaterDraft(newer)}</Link>
          </Button>
        ) : (
          retry !== undefined && (
            <Button asChild variant="outline">
              <Link to={refineHref} className="no-underline">{retestWords.startNext(version + 1)}</Link>
            </Button>
          )
        )}
        <Button onClick={onOpenReport}>
          {retestWords.goToReport}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Button>
      </ActionBarActions>
    </ActionBar>
  );
}

interface ClauseChangesProps {
  change: RetestChange;
  amendments: NonNullable<Project['versions'][number]['amendments']>;
}

/**
 * The Clause changes tab: each changed clause once, its change marked inline, with why it changed beside it (the
 * amendment's reason and the issues it addresses, or what the officer said the change should do). Beside each other
 * on a wide screen, so the page is not a stack of half-empty boxes.
 */
function ClauseChanges({ change, amendments }: ClauseChangesProps) {
  return (
    <div className="grid min-w-0 gap-5">
      <DiffLegend fromVersion={change.fromVersion} toVersion={change.toVersion} />
      {change.clauses.map((clause) => {
        const amendment = amendments.find((candidate) => candidate.clauseId === clause.clauseId);
        return (
          <div key={clause.clauseId} className="grid min-w-0 grid-cols-1 items-start gap-4 split:grid-cols-[minmax(0,auto)_minmax(16rem,1fr)]">
            <ClauseDiff
              clauseId={clause.clauseId}
              page={clause.page}
              before={clause.before}
              after={clause.after}
              fromVersion={change.fromVersion}
              toVersion={change.toVersion}
            />
            <aside aria-label={reviewWords.clause(clause.clauseId)} className="min-w-0 split:pt-3">
              {amendment ? (
                <div className="rounded-control border border-hairline bg-subtle/50 px-3.5 py-3">
                  <p className="text-table font-semibold text-ink">{resultsWords.why}</p>
                  <p className="mt-1 text-table text-ink">{amendment.rationale}</p>
                  <p className="mt-2 text-meta text-ink-muted">{resultsWords.rationale(amendment.addressesIssueIds)}</p>
                </div>
              ) : (
                change.intents.length > 0 && <IntentSummary chosen={change.intents} note={change.note} />
              )}
            </aside>
          </div>
        );
      })}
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
