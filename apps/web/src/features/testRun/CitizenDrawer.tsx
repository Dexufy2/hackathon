import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowRight, Check, CircleHelp, Dot, X, type LucideIcon } from 'lucide-react';
import type { Citizen, Fact, FactKey, JourneyStep, PolicyModel } from '@civic/core';
import { AiNotice } from '@components/AiNotice/AiNotice';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { factValueText } from '@components/CitizenCard/factValueText';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import { clauseOf, consequenceOf, decidingClauseOf, stepsToList, type JourneyRow } from './citizenJourneys';
import { EvidenceLabel, OutcomeWord } from './Step3Parts';
import { journeyWords } from './testRunCopy';

// The citizen detail drawer: opens beside the Citizen journeys table rather than navigating away. It is a modal
// dialog (focus moves into it, stays inside, Escape or the close button shut it, and focus returns to the row's
// button) holding one synthetic citizen's profile, their walk through the policy, the clause that decided it with its
// source passage, the potential consequence, and the issue that names them.

const w = journeyWords.drawer;

export interface CitizenDrawerProps {
  row: JourneyRow;
  model?: PolicyModel;
  onClose: () => void;
  onOpenIssue?: (issueId: string) => void;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

const STEP_SIGNS: Record<JourneyStep['result'], { Icon: LucideIcon; className: string; word: string }> = {
  pass: { Icon: Check, className: 'text-can', word: 'Met' },
  fail: { Icon: X, className: 'text-blocked', word: 'Not met' },
  unknown: { Icon: CircleHelp, className: 'text-unknown', word: 'Unclear' },
  info: { Icon: Dot, className: 'text-ink-muted', word: 'Noted' },
};

const EMPLOYMENT: Record<string, string> = { employed: 'Employed', unemployed: 'Unemployed', outside_labour_force: 'Outside the labour force' };
const POVERTY: Record<string, string> = { hardcore: 'Hardcore poverty', absolute: 'Absolute poverty', none: 'Not in poverty' };

interface ProfileItem { term: string; value: string; source?: string }

/** A fact's value and where it came from, or nothing when the citizen has no such fact. */
function factItem(citizen: Citizen, key: FactKey, term: string): ProfileItem | undefined {
  const fact: Fact | undefined = citizen.facts.find((candidate) => candidate.key === key);
  return fact ? { term, value: factValueText(fact), source: fact.source } : undefined;
}

/** The demographic profile in reading order: facts first, then the OpenDOSM profile fields when the citizen has one. */
function profileItems(citizen: Citizen): ProfileItem[] {
  const f = w.fields;
  const profile = citizen.profile;
  const from = (key: string) => profile?.provenance?.[key];
  const items: (ProfileItem | undefined)[] = [
    factItem(citizen, 'state', f.region),
    factItem(citizen, 'age', f.age),
    profile ? { term: f.sex, value: profile.sex === 'female' ? 'Female' : 'Male', source: from('sex') } : undefined,
    profile ? { term: f.citizenship, value: profile.citizenship === 'citizen' ? 'Malaysian citizen' : 'Non-citizen', source: from('citizenship') } : undefined,
    profile ? { term: f.employment, value: EMPLOYMENT[profile.employmentStatus] ?? profile.employmentStatus, source: from('employmentStatus') } : undefined,
    factItem(citizen, 'householdIncome', f.income),
    profile ? { term: f.percentile, value: `p${profile.incomePercentile}`, source: from('incomePercentile') } : undefined,
    profile ? { term: f.poverty, value: POVERTY[profile.povertyStatus] ?? profile.povertyStatus, source: from('povertyStatus') } : undefined,
    factItem(citizen, 'householdType', f.household),
    factItem(citizen, 'eligibleChildren', f.children),
    profile ? { term: f.internet, value: profile.hasInternet ? 'Yes' : 'No', source: from('hasInternet') } : undefined,
    factItem(citizen, 'onRecipientList', f.recipientList),
    factItem(citizen, 'counterReachable', f.counter),
    factItem(citizen, 'hasHelper', f.helper),
    factItem(citizen, 'actsOnDay', f.timing),
  ];
  return items.filter((item): item is ProfileItem => item !== undefined);
}

/** Shows one synthetic citizen in a side drawer. */
export function CitizenDrawer({ row, model, onClose, onOpenIssue }: CitizenDrawerProps) {
  const { citizen, journey, issue } = row;
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [showPassage, setShowPassage] = useState(false);
  const clauseId = decidingClauseOf(journey);
  const clause = clauseId ? clauseOf(model, clauseId) : undefined;
  const simulation = journey.simulation;

  useEffect(() => {
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    return () => returnTo?.focus();
  }, []);

  /** Keeps Tab inside the drawer and closes it on Escape. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !panelRef.current) return;
    const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onKeyDown={onKeyDown}>
      <div aria-hidden="true" className="absolute inset-0 bg-ink/30" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex h-full w-full max-w-[30rem] flex-col border-l border-hairline bg-panel shadow-overlay"
      >
        <header className="flex flex-none items-start justify-between gap-3 border-b border-hairline px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-section text-ink">{citizen.name}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-2">
              <EvidenceLabel kind="simulated" />
              <span className="text-meta text-ink-muted">{w.synthetic}</span>
              <span className="font-num text-meta tabular-nums text-ink-muted">{citizen.id}</span>
            </p>
          </div>
          <Button ref={closeRef} type="button" variant="ghost" size="icon-sm" aria-label={w.close} onClick={onClose}>
            <X aria-hidden="true" className="size-4" />
          </Button>
        </header>

        <div className="grid flex-1 content-start gap-6 overflow-y-auto px-5 py-5">
          <DrawerSection title={w.outcome}>
            <p className="text-body"><OutcomeWord outcome={journey.outcome} /></p>
            <p className="text-meta text-ink-muted">{`${row.circumstance} · ${row.source}`}</p>
            {row.assumed && <p className="text-table text-ink">{row.assumed}</p>}
          </DrawerSection>

          <DrawerSection title={w.profile}>
            <dl className="grid divide-y divide-hairline/70">
              {profileItems(citizen).map((item) => (
                <div key={item.term} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 first:pt-0 last:pb-0">
                  <dt className="text-meta text-ink-muted">{item.term}</dt>
                  <dd className="flex flex-wrap items-baseline gap-x-2 text-table font-semibold text-ink">
                    <span className="tabular-nums">{item.value}</span>
                    {item.source && <span className="text-caption font-normal text-ink-muted">{w.sourceWords[item.source] ?? item.source}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </DrawerSection>

          <DrawerSection title={w.journey}>
            <p className="text-meta text-ink-muted">{w.journeyVersion(journey.version)}</p>
            <ol className="grid gap-2">
              {stepsToList(journey).map((step, index) => {
                const sign = STEP_SIGNS[step.result];
                return (
                  <li key={`${index}-${step.ruleId ?? step.label}`} className="flex items-start gap-2.5">
                    <sign.Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', sign.className)} />
                    <div className="min-w-0">
                      <p className="text-table text-ink">
                        <span className="font-semibold">{step.label}</span>
                        <span className="sr-only">{`: ${sign.word}`}</span>
                        {step.clauseId && <span className="text-ink-muted">{` · Clause ${step.clauseId}`}</span>}
                      </p>
                      <p className="text-meta text-ink-muted">{step.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </DrawerSection>

          {clauseId && (
            <DrawerSection title={journey.outcome === 'blocked' ? w.blocking : w.deciding}>
              <p className="text-table font-semibold text-ink">{w.clause(clauseId)}</p>
              {clause ? (
                <>
                  <Button type="button" variant="outline" size="sm" aria-expanded={showPassage} onClick={() => setShowPassage((value) => !value)} className="justify-self-start">
                    {showPassage ? w.hidePassage : w.showPassage}
                  </Button>
                  {showPassage && <ClauseQuote compact clauseId={clauseId} text={clause.text} page={clause.page} version={journey.version} />}
                </>
              ) : (
                <p className="text-meta text-ink-muted">{w.noPassage}</p>
              )}
            </DrawerSection>
          )}

          {simulation && (simulation.practicalBarriers.length > 0 || simulation.unclearClauseNote) && (
            <DrawerSection title={w.barriers} aside={<EvidenceLabel kind="potential" />}>
              {simulation.practicalBarriers.length > 0 && (
                <ul className="grid list-disc gap-1 pl-5 text-table text-ink">
                  {simulation.practicalBarriers.map((barrier, index) => <li key={`${index}-${barrier}`}>{barrier}</li>)}
                </ul>
              )}
              {simulation.unclearClauseNote && (
                <p className="text-table text-ink"><span className="font-semibold">{`${w.unclearNote}: `}</span>{simulation.unclearClauseNote}</p>
              )}
            </DrawerSection>
          )}

          <DrawerSection title={w.consequence}>
            <p className="text-table text-ink">{consequenceOf(journey)}</p>
          </DrawerSection>

          {citizen.story.trim() && (citizen.origin === 'stratified' || citizen.origin === 'architect' || simulation) && (
            <DrawerSection title={w.story}>
              <p className="text-table text-ink">{citizen.story}</p>
            </DrawerSection>
          )}

          {(simulation || citizen.origin === 'architect') && <AiNotice about="simulation" />}
        </div>

        <footer className="flex flex-none flex-wrap items-center justify-between gap-3 border-t border-hairline bg-subtle/60 px-5 py-4">
          {issue && onOpenIssue ? (
            <Button type="button" onClick={() => onOpenIssue(issue.id)}>
              {w.relatedIssue(issue.id)}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Button>
          ) : (
            <p className="text-meta text-ink-muted">{w.noIssue}</p>
          )}
        </footer>
      </div>
    </div>
  );
}

/** One titled block of the drawer. */
function DrawerSection({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-meta font-semibold text-ink-muted">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}
