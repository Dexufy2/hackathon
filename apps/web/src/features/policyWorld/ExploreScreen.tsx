import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@components/ui/button';
import { mount, journeyOf, walkLength, JOURNEY_QUEST_ID, type WorldEngine } from './engine';
import { districtName, getDialogue, strings } from './story';
import type { GameEvents, JourneyStepResult, PolicyVersion, WorldCitizen, WorldData } from './types';

// Step 8's screen until the UI lane's HUD lands: pick a resident, then walk them through their journey in the town.
// The canvas fills the panel; the HUD (policy switch, counter, journey list) and the cards (a stop's result, a
// townsperson's story, the ending) sit over it. All words come from story/strings, except the few placeholder lines in
// PLACEHOLDER below.

const PLACEHOLDER = {
  pickTitle: 'Choose a resident to play',
  pickLead: 'You walk their journey through the policy, one step at a time. People the amendment changes come first.',
  journey: 'Journey',
  someoneElse: 'Play someone else',
  continue: 'Continue',
  received: 'Received',
  stoppedAt: 'Stopped at',
  completed: 'Every step passed',
  replay: 'Replay under the other policy',
  household: 'Household income',
  rm: (amount: number) => `RM${amount.toLocaleString('en-MY')}`,
} as const;

const RESULT_TONE: Record<JourneyStepResult, string> = {
  pass: 'bg-[#e6f4ea] text-[#1e6b34]',
  blocked: 'bg-[#fdecea] text-[#a32020]',
  unclear: 'bg-[#fff4d6] text-[#7a5600]',
  info: 'bg-[#e8eef6] text-[#1f4e79]',
};
const RESULT_WORD: Record<JourneyStepResult, string> = { pass: 'Passed', blocked: 'Blocked', unclear: 'Unclear', info: 'Noted' };

type Card = { kind: 'stop'; index: number } | { kind: 'talk'; citizenId: string } | { kind: 'end' } | null;

interface ExploreScreenProps { world: WorldData; onBack: () => void }

/** The game panel: the town canvas with the HUD and cards over it. */
export function ExploreScreen({ world, onBack }: ExploreScreenProps) {
  const words = strings('en');
  const containerRef = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<WorldEngine | null>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const [citizenId, setCitizenId] = useState<string | null>(null);
  const [version, setVersion] = useState<PolicyVersion>('original');
  const [reached, setReached] = useState(0);
  const [card, setCard] = useState<Card>(null);

  const citizen = useMemo(() => world.citizens.find((each) => each.id === citizenId) ?? null, [world, citizenId]);
  const journey = citizen ? journeyOf(citizen, version) : null;
  const total = journey ? walkLength(journey) : 0;

  // The engine calls these; a ref keeps the latest handlers without remounting the game.
  const handlers = useRef<GameEvents>({ onTalk: () => undefined, onToggle: () => undefined, onQuestProgress: () => undefined });
  useLayoutEffect(() => {
    handlers.current = {
    onTalk: (id) => {
      engine?.setPaused(true);
      setCard({ kind: 'talk', citizenId: id });
    },
    onToggle: (next) => {
      setVersion(next);
      setReached(0);
      setCard(null);
    },
    onQuestProgress: (questId, done) => {
      if (questId !== JOURNEY_QUEST_ID) return;
      setReached(done);
      if (done > 0) {
        engine?.setPaused(true);
        setCard({ kind: 'stop', index: done - 1 });
      }
    },
    };
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let live: WorldEngine | null = null;
    let cancelled = false;
    const events: GameEvents = {
      onTalk: (id) => handlers.current.onTalk(id),
      onToggle: (next) => handlers.current.onToggle(next),
      onQuestProgress: (id, done, all) => handlers.current.onQuestProgress(id, done, all),
    };
    mount(container, world, events).then(
      (started) => {
        if (cancelled) started.destroy();
        else {
          live = started;
          setEngine(started);
        }
      },
      (error: unknown) => { if (!cancelled) setFailure(error instanceof Error ? error : new Error(String(error))); },
    );
    return () => {
      cancelled = true;
      live?.destroy();
      setEngine(null);
    };
  }, [world]);

  const closeCard = () => {
    if (card?.kind === 'stop' && reached >= total) setCard({ kind: 'end' });
    else {
      setCard(null);
      engine?.setPaused(false);
    }
  };

  // Esc closes an open card (Enter presses its focused button).
  const closeRef = useRef(closeCard);
  useLayoutEffect(() => {
    closeRef.current = closeCard;
  });
  useEffect(() => {
    if (!card) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card]);

  const play = (id: string, as: PolicyVersion) => {
    setCitizenId(id);
    setVersion(as);
    setReached(0);
    setCard(null);
    engine?.setPaused(false);
    engine?.startJourney(id, as);
    containerRef.current?.focus();
  };

  const switchTo = (next: PolicyVersion) => {
    if (next === version || !world.hasAmendment) return;
    setVersion(next);
    setReached(0);
    setCard(null);
    engine?.setPaused(false);
    engine?.setVersion(next);
  };

  const newlyBlocked = world.citizens.filter((each) => each.change === 'newly_blocked').length;
  // A game that failed to start is thrown here, so GameBoundary shows its plain line.
  if (failure) throw failure;

  return (
    <div className="relative flex min-h-[560px] flex-1 overflow-hidden rounded-panel border border-hairline bg-[#555b63]" style={{ height: 'calc(100dvh - 11rem)' }}>
      <div ref={containerRef} tabIndex={-1} aria-label={words['step.description']} className="absolute inset-0 outline-none" data-testid="policy-world-canvas" />

      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-panel bg-panel/95 p-3 shadow-overlay">
          <p className="text-caption font-semibold tracking-[0.06em] text-signboard uppercase">{words['toggle.label']}</p>
          <div className="mt-1.5 flex gap-1.5" role="group" aria-label={words['toggle.label']}>
            {(['original', 'amended'] as const).map((each) => (
              <Button
                key={each}
                size="sm"
                variant={version === each ? 'default' : 'outline'}
                aria-pressed={version === each}
                disabled={each === 'amended' && !world.hasAmendment}
                onClick={() => switchTo(each)}
              >
                {words[each === 'original' ? 'toggle.original' : 'toggle.amended']}
              </Button>
            ))}
          </div>
          <p className="mt-2 text-table text-ink" data-testid="policy-world-counter">
            {words['counter.helped'].replace('{from}', String(world.totals.original.eligible)).replace('{to}', String(world.totals.amended.eligible))}
            {' · '}
            {words['counter.newlyBlocked'].replace('{count}', String(newlyBlocked))}
          </p>
          <p className="mt-1 text-caption text-ink-muted">{world.hasAmendment ? words['toggle.key'] : words['toggle.noAmendment']}</p>
        </div>
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <Button variant="outline" size="sm" onClick={onBack}>{words['pause.back']}</Button>
          {citizen && journey && (
            <div className="w-72 rounded-panel bg-panel/95 p-3 shadow-overlay" data-testid="policy-world-journey">
              <p className="text-caption font-semibold tracking-[0.06em] text-signboard uppercase">{PLACEHOLDER.journey}</p>
              <p className="text-table font-semibold text-ink">{citizen.displayName}</p>
              <ol className="mt-2 space-y-1">
                {journey.steps.map((step, index) => (
                  <li key={`${index}-${step.label}`} className={`flex items-start gap-2 text-table ${index >= total ? 'text-ink-muted line-through' : 'text-ink'}`}>
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-signboard text-caption text-white">{index + 1}</span>
                    <span className="min-w-0 flex-1">{step.label}</span>
                    {index < reached && <span className={`rounded px-1.5 text-caption ${RESULT_TONE[step.result]}`}>{RESULT_WORD[step.result]}</span>}
                  </li>
                ))}
              </ol>
              <Button className="mt-3" variant="outline" size="sm" onClick={() => { setCitizenId(null); setCard(null); engine?.setPaused(true); }}>
                {PLACEHOLDER.someoneElse}
              </Button>
            </div>
          )}
        </div>
      </div>

      {!citizen && <Picker world={world} onPick={(id) => play(id, version)} />}
      {card?.kind === 'stop' && journey && <StopCard journey={journey} index={card.index} onClose={closeCard} />}
      {card?.kind === 'talk' && (
        <TalkCard citizen={world.citizens.find((each) => each.id === card.citizenId) ?? null} version={version} onClose={closeCard} />
      )}
      {card?.kind === 'end' && citizen && (
        <EndCard
          world={world}
          citizen={citizen}
          version={version}
          onReplay={() => play(citizen.id, version === 'original' ? 'amended' : 'original')}
          onClose={() => { setCard(null); engine?.setPaused(false); }}
        />
      )}
    </div>
  );
}

/** The resident list: those the amendment newly helps or blocks first, then everyone else. */
function Picker({ world, onPick }: { world: WorldData; onPick: (id: string) => void }) {
  const order = (citizen: WorldCitizen) => (citizen.change === 'newly_helped' ? 0 : citizen.change === 'newly_blocked' ? 1 : 2);
  const people = [...world.citizens].sort((a, b) => order(a) - order(b));
  const words = strings('en');
  return (
    <div className="absolute inset-0 grid place-items-center bg-ink/40 p-6">
      <div className="flex max-h-full w-full max-w-3xl flex-col rounded-panel bg-panel p-5 shadow-overlay" role="dialog" aria-label={PLACEHOLDER.pickTitle}>
        <h2 className="text-title text-ink">{PLACEHOLDER.pickTitle}</h2>
        <p className="mt-1 text-table text-ink-muted">{PLACEHOLDER.pickLead}</p>
        <ul className="mt-4 grid min-h-0 grid-cols-2 gap-2 overflow-y-auto pr-1" data-testid="policy-world-picker">
          {people.map((citizen) => {
            const income = citizen.traits.householdIncome;
            const household = citizen.traits.householdType;
            return (
              <li key={citizen.id}>
                <button
                  type="button"
                  onClick={() => onPick(citizen.id)}
                  className="w-full rounded-control border border-hairline bg-paper p-3 text-left hover:border-signboard focus-visible:outline-2 focus-visible:outline-signboard"
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-ink">{citizen.displayName}</span>
                    {citizen.change !== 'same_helped' && citizen.change !== 'same_blocked' && (
                      <span className="text-caption text-signboard">{words[`change.${citizen.change}`]}</span>
                    )}
                  </span>
                  <span className="block text-caption text-ink-muted">
                    {[
                      citizen.age !== null ? words['dialogue.age'].replace('{age}', String(citizen.age)) : null,
                      districtName(world, citizen.district, 'en'),
                      typeof income === 'number' ? `${PLACEHOLDER.household} ${PLACEHOLDER.rm(income)}` : null,
                      typeof household === 'string' ? household : null,
                    ].filter(Boolean).join(' · ')}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** A card over the bottom of the town. */
function CardFrame({ label, children, onClose, closeWord }: { label: string; children: ReactNode; onClose: () => void; closeWord: string }) {
  return (
    <div className="absolute inset-x-0 bottom-0 flex justify-center p-4">
      <div role="dialog" aria-label={label} className="w-full max-w-2xl rounded-panel bg-panel p-5 shadow-overlay" data-testid="policy-world-card">
        {children}
        <div className="mt-4 flex justify-end">
          <Button autoFocus onClick={onClose}>{closeWord}</Button>
        </div>
      </div>
    </div>
  );
}

/** What happened at one journey step: its result, the clause and the reason in plain words. */
function StopCard({ journey, index, onClose }: { journey: ReturnType<typeof journeyOf>; index: number; onClose: () => void }) {
  const step = journey.steps[index];
  const words = strings('en');
  if (!step) return null;
  return (
    <CardFrame label={step.label} onClose={onClose} closeWord={PLACEHOLDER.continue}>
      <div className="flex items-center gap-3">
        <span className="grid size-7 place-items-center rounded-full bg-signboard text-white">{index + 1}</span>
        <h3 className="text-section text-ink">{step.label}</h3>
        <span className={`ml-auto rounded px-2 py-0.5 text-table font-semibold ${RESULT_TONE[step.result]}`}>{RESULT_WORD[step.result]}</span>
      </div>
      {step.clauseRef && <p className="mt-2 text-caption font-semibold text-signboard">{words['dialogue.clause'].replace('{ref}', step.clauseRef)}</p>}
      {step.text && <p className="mt-1 text-body text-ink">{step.text}</p>}
    </CardFrame>
  );
}

/** A townsperson's story under the version on show. */
function TalkCard({ citizen, version, onClose }: { citizen: WorldCitizen | null; version: PolicyVersion; onClose: () => void }) {
  const words = strings('en');
  if (!citizen) return null;
  const lines = getDialogue(citizen, version, 'en');
  return (
    <CardFrame label={citizen.displayName} onClose={onClose} closeWord={words['dialogue.close']}>
      <h3 className="text-section text-ink">{citizen.displayName}</h3>
      <div className="mt-2 space-y-1.5">
        {lines.map((line, index) => (
          <p key={index} className="text-body text-ink">
            {line.speaker !== citizen.displayName && <span className="mr-1.5 font-semibold text-signboard">{line.speaker}:</span>}
            {line.text}
          </p>
        ))}
      </div>
    </CardFrame>
  );
}

/** The ending: what the citizen received under each version, side by side, with where they stopped. */
function EndCard({ world, citizen, version, onReplay, onClose }: {
  world: WorldData; citizen: WorldCitizen; version: PolicyVersion; onReplay: () => void; onClose: () => void;
}) {
  const words = strings('en');
  const versions: PolicyVersion[] = world.hasAmendment ? ['original', 'amended'] : ['original'];
  const summary = (each: PolicyVersion) => {
    const journey = journeyOf(citizen, each);
    const blocked = journey.steps.find((step) => step.result === 'blocked');
    const amount = journey.outcome === 'eligible' ? journey.benefitRm : 0;
    return { journey, blocked, amount };
  };
  const [left, right] = versions.map(summary);
  const differs = Boolean(left && right && (left.journey.outcome !== right.journey.outcome || left.amount !== right.amount));
  return (
    <CardFrame label={citizen.displayName} onClose={onClose} closeWord={words['outro.keepExploring']}>
      <h3 className="text-section text-ink">{citizen.displayName}</h3>
      <div className={`mt-3 grid gap-3 ${versions.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`} data-testid="policy-world-summary">
        {versions.map((each) => {
          const row = summary(each);
          return (
            <div key={each} className={`rounded-control border p-3 ${each === version ? 'border-signboard' : 'border-hairline'}`}>
              <p className="text-caption font-semibold tracking-[0.06em] text-signboard uppercase">{words[each === 'original' ? 'toggle.original' : 'toggle.amended']}</p>
              <p className="mt-1 text-title text-ink">
                {PLACEHOLDER.received} {row.amount === null ? words['outcome.eligible'] : PLACEHOLDER.rm(row.amount)}
              </p>
              <p className="text-table text-ink">{words[`outcome.${row.journey.outcome}`]}</p>
              <p className="mt-1 text-caption text-ink-muted">
                {row.blocked ? `${PLACEHOLDER.stoppedAt}: ${row.blocked.label}` : PLACEHOLDER.completed}
              </p>
            </div>
          );
        })}
      </div>
      {differs && world.hasAmendment && (
        <Button className="mt-3" variant="outline" onClick={onReplay}>{PLACEHOLDER.replay}</Button>
      )}
    </CardFrame>
  );
}
