import { useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, OctagonAlert } from 'lucide-react';
import type { ClauseId, Issue } from '@civic/core';
import { CitizenCard, type ClauseSource } from '@components/CitizenCard/CitizenCard';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { issuesWords, refineWords, words } from '@constants/copy';
import type { Witness } from '@domain/issues';
import { cn } from '@utils/cn';
import { figureTextClass } from '@utils/figure';
import { refineStepWords } from './revisionsCopy';
import { useRevealMotion } from './useRefineMotion';

// Refine's reference panel, "Who this change is for": flows naturally with zero nested scrollbars. Uses a compact
// switcher (pills up to 5 citizens, or a clean dropdown + Prev/Next arrows for 6+), surfaces the selected citizen's
// exact blocking reason up front, and renders the full CitizenCard unclipped below. Above them, the expected effect
// from the suggestion taken; without one, what the retest checks for the citizen blocked at this issue's clause, and
// nothing at all when neither is known, never an empty box.

const COMPACT_PILL_LIMIT = 5;

interface RefineWhoProps {
  issue: Issue;
  witnesses: Witness[];
  clauseText: (clauseId: ClauseId) => ClauseSource | undefined;
  /** The used suggestion's expected effect; left out, the box says what the retest checks, or isn't shown. */
  expectedEffect?: string;
}

/** Shows the issue's affected citizens with a compact switcher, blocking reason, expected effect, and full card. */
export function RefineWho({ issue, witnesses, clauseText, expectedEffect }: RefineWhoProps) {
  const headingId = useId();
  const [selectedId, setSelectedId] = useState<string>();
  const cardSlotRef = useRef<HTMLDivElement>(null);

  const selectedIndex = Math.max(0, witnesses.findIndex((witness) => witness.citizen.id === selectedId));
  const open = witnesses[selectedIndex] ?? witnesses[0];
  const allBlocked = witnesses.length > 0 && witnesses.every(({ journey }) => journey.blockedBy?.clauseId === issue.clauseId);
  const countLine = allBlocked ? refineWords.whoBlocked(witnesses.length, issue.clauseId) : refineWords.whoInIssue(witnesses.length);
  const blocked = open?.journey.blockedBy;
  const blockedReason = blocked
    ? (open?.journey.steps.find((step) => step.clauseId === blocked.clauseId && step.result === 'fail')?.detail ?? blocked.requirement)
    : undefined;

  useRevealMotion(cardSlotRef, open?.citizen.id ?? '', { fromY: 6, duration: 0.18, skipInitial: true });

  /** Steps to the previous or next affected citizen, wrapping at both ends. */
  const stepCitizen = (delta: -1 | 1) => {
    if (witnesses.length <= 1) return;
    const nextIndex = (selectedIndex + delta + witnesses.length) % witnesses.length;
    const next = witnesses[nextIndex];
    if (next) setSelectedId(next.citizen.id);
  };

  return (
    <Pane
      aria-labelledby={headingId}
      bodyLabel={open ? issuesWords.citizenCard(open.citizen.name) : undefined}
      header={
        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 id={headingId} className="text-title text-ink">{refineWords.whoTitle}</h2>
              <p className="mt-0.5 text-meta text-ink-muted">{countLine}</p>
            </div>
            {witnesses.length > 1 && (
              <CitizenPager
                index={selectedIndex}
                total={witnesses.length}
                onPrev={() => stepCitizen(-1)}
                onNext={() => stepCitizen(1)}
              />
            )}
          </div>
          {witnesses.length > 1 && open && (
            <CitizenSwitcher
              witnesses={witnesses}
              selectedId={open.citizen.id}
              onSelect={setSelectedId}
            />
          )}
        </div>
      }
    >
      <div ref={cardSlotRef} className="grid gap-4">
        {expectedEffect ? (
          <p className="rounded-control border border-hairline bg-subtle/70 px-3.5 py-2.5 text-meta text-ink">
            <span className="font-semibold">{`${refineWords.expectedEffect}: `}</span>
            <span className="text-ink-muted">{expectedEffect}</span>
          </p>
        ) : (
          open && blocked?.clauseId === issue.clauseId && (
            <p className="rounded-control border border-hairline bg-subtle/70 px-3.5 py-2.5 text-meta text-ink">
              <span className="font-semibold">{`${refineStepWords.retestChecks} `}</span>
              <span className="text-ink-muted">{refineStepWords.getsPast(open.citizen.name, issue.clauseId)}</span>
            </p>
          )
        )}

        {open ? (
          <>
            {blocked && blockedReason && (
              <div className="flex items-start gap-2.5 rounded-control border border-blocked/25 bg-blocked-tint/70 px-3.5 py-3">
                <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-blocked" />
                <div className="min-w-0">
                  <p className="text-caption font-semibold text-blocked">{`Blocked at ${words.clause} ${blocked.clauseId}`}</p>
                  <p className="mt-0.5 text-meta leading-snug text-ink">{blockedReason}</p>
                </div>
              </div>
            )}
            <CitizenCard key={open.citizen.id} citizen={open.citizen} journey={open.journey} clauseText={clauseText} />
          </>
        ) : (
          <EmptyState title={refineWords.noWitnesses} className="px-0" />
        )}
      </div>
    </Pane>
  );
}

interface CitizenPagerProps {
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}

/** Compact previous/next controls showing which affected citizen is currently open. */
function CitizenPager({ index, total, onPrev, onNext }: CitizenPagerProps) {
  return (
    <div className="flex flex-none items-center gap-1">
      <Button type="button" variant="outline" size="icon-xs" aria-label="Previous affected citizen" onClick={onPrev}>
        <ChevronLeft aria-hidden="true" className="size-3.5" />
      </Button>
      <span className={cn(figureTextClass, 'min-w-[3.25rem] text-center text-caption font-semibold text-ink-muted')}>
        {`${index + 1} / ${total}`}
      </span>
      <Button type="button" variant="outline" size="icon-xs" aria-label="Next affected citizen" onClick={onNext}>
        <ChevronRight aria-hidden="true" className="size-3.5" />
      </Button>
    </div>
  );
}

interface CitizenSwitcherProps {
  witnesses: Witness[];
  selectedId: string;
  onSelect: (citizenId: string) => void;
}

/** Compact switcher with zero nested scrollbars: pills for 2–5 citizens, or a clean dropdown for 6+. */
function CitizenSwitcher({ witnesses, selectedId, onSelect }: CitizenSwitcherProps) {
  const selectId = useId();
  if (witnesses.length > COMPACT_PILL_LIMIT) {
    return (
      <div className="min-w-0">
        <label htmlFor={selectId} className="sr-only">
          Choose an affected citizen
        </label>
        <select
          id={selectId}
          value={selectedId}
          onChange={(event) => onSelect(event.target.value)}
          className="h-9 w-full min-w-0 rounded-control border border-control bg-panel px-2.5 text-meta font-medium text-ink"
        >
          {witnesses.map(({ citizen }) => (
            <option key={citizen.id} value={citizen.id}>
              {`${citizen.name} (${citizen.id})`}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div role="list" aria-label="Affected citizens" className="flex flex-wrap gap-1.5">
      {witnesses.map(({ citizen, journey }) => {
        const active = citizen.id === selectedId;
        const dotClass = journey.outcome === 'blocked' ? 'bg-blocked' : journey.outcome === 'route_open' ? 'bg-can' : 'bg-unknown';
        return (
          <button
            key={citizen.id}
            type="button"
            aria-current={active || undefined}
            onClick={() => onSelect(citizen.id)}
            className={cn(
              'inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-control border px-2.5 py-1 text-caption font-semibold transition-colors',
              active
                ? 'border-signboard bg-selected-soft text-signboard'
                : 'border-hairline bg-subtle/60 text-ink hover:border-control hover:bg-panel-hover',
            )}
          >
            <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', dotClass)} />
            <span className="truncate">{citizen.name}</span>
          </button>
        );
      })}
    </div>
  );
}
