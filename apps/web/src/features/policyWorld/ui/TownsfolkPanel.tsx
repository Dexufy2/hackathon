import { useEffect, useRef } from 'react';
import { Button } from '@components/ui/button';
import { useCardMotion } from './useCardMotion';
import { cn } from '@utils/cn';
import type { WorldCitizen } from '../types';
import { stepReason } from './stepText';
import type { HudController } from './useHudController';
import { ChangeBadge, ClauseTab, OutcomeBadge } from './WorldTags';

// A neighbour the officer stops to talk to while playing someone else: who they are, how the policy on show treats
// them and why, and, when there is an amendment, what the other version would do for them. Text comes from story/.

interface TownsfolkPanelProps {
  hud: HudController;
  citizen: WorldCitizen;
  className?: string;
}

/** The conversation panel for one townsperson. */
export function TownsfolkPanel({ hud, citizen, className }: TownsfolkPanelProps) {
  const { world, story, t, state, closeTalk } = hud;
  const dialogue = story.getCitizenDialogue(citizen, state.version, state.lang);
  const reason = citizen.reason[state.version];
  const why = dialogue.reason ?? reason?.text;
  const titleId = 'policy-world-talk-title';
  const card = useRef<HTMLElement>(null);
  useCardMotion(card);
  useEffect(() => { card.current?.querySelector('button')?.focus(); }, []);

  return (
    <section
      ref={card}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      className={cn('pointer-events-auto flex max-h-full w-[25rem] flex-col overflow-hidden rounded-panel border border-hairline bg-panel text-ink shadow-overlay', className)}
    >
      <header className="shrink-0 border-b border-hairline px-5 pt-4 pb-3.5">
        <h2 id={titleId} className="text-title font-semibold">{citizen.displayName}</h2>
        <p className="text-meta text-ink-muted">
          {citizen.age === null ? '' : `${t('dialogue.age', { age: citizen.age })} · `}
          {story.districtName(world, citizen.district, state.lang)}
        </p>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <p className="text-body">{dialogue.situation}</p>
        {dialogue.lines.map((line, index) => (
          <p key={index} className="mt-2 rounded-control bg-subtle px-3 py-2 text-body">{line.text}</p>
        ))}
        <p className="mt-4 text-meta font-semibold text-ink-muted">{t(state.version === 'original' ? 'dialogue.underOriginal' : 'dialogue.underAmended')}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <OutcomeBadge outcome={citizen.outcome[state.version]} t={t} />
          {world.hasAmendment && (citizen.change === 'newly_helped' || citizen.change === 'newly_blocked') && <ChangeBadge change={citizen.change} t={t} />}
          {reason?.clauseRef && <ClauseTab clauseRef={reason.clauseRef} t={t} />}
        </div>
        {why && <p className="mt-2 text-meta text-ink-muted [overflow-wrap:anywhere]">{stepReason(why, state.lang)}</p>}
        {world.hasAmendment && <p className="mt-4 border-t border-hairline pt-3 text-body">{dialogue.otherVersion}</p>}
      </div>
      <footer className="flex shrink-0 justify-end border-t border-hairline bg-subtle px-5 py-3">
        <Button variant="outline" size="sm" onClick={closeTalk}>{t('dialogue.close')}</Button>
      </footer>
    </section>
  );
}
