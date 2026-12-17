import { Button } from '@components/ui/button';
import type { HudKey } from './hudText';
import { GameCard } from './GameCard';
import type { HudController } from './useHudController';
import { KeyCap } from './WorldTags';
import { SoundToggle } from './SoundToggle';

// The pause menu: resume, pick another citizen, or go back to the report, with the controls listed as key caps.

const CONTROLS: { keys: string[]; word: HudKey }[] = [
  { keys: ['W', 'A', 'S', 'D'], word: 'controls.move' },
  { keys: ['Drag mouse', 'Q', 'C'], word: 'controls.look' },
  { keys: ['E'], word: 'controls.talk' },
  { keys: ['F'], word: 'controls.car' },
  { keys: ['V'], word: 'controls.camera' },
  { keys: ['T'], word: 'controls.toggle' },
  { keys: ['N'], word: 'controls.sound' },
  { keys: ['Esc'], word: 'controls.pause' },
];

interface PauseCardProps {
  hud: HudController;
  onBackToReport(): void;
  isFullscreen?: boolean;
  onToggleFullscreen?(): void;
}

/** The pause card, opened with Esc. */
export function PauseCard({ hud, onBackToReport, isFullscreen = false, onToggleFullscreen }: PauseCardProps) {
  const { t, resume, chooseAnother } = hud;
  const titleId = 'policy-world-pause-title';
  return (
    <GameCard
      size="md"
      labelledBy={titleId}
      header={<h2 id={titleId} className="text-section font-semibold">{t('pause.title')}</h2>}
      actions={(
        <>
          <SoundToggle hud={hud} showLabel />
          {isFullscreen && onToggleFullscreen && (
            <Button variant="outline" onClick={onToggleFullscreen}>{t('controls.exitFullscreen')}</Button>
          )}
          <Button variant="outline" onClick={onBackToReport}>{t('pause.back')}</Button>
          <Button variant="outline" onClick={chooseAnother}>{t('ending.chooseAnother')}</Button>
          <Button data-autofocus onClick={resume}>{t('pause.resume')}</Button>
        </>
      )}
    >
      <ControlsList hud={hud} />
    </GameCard>
  );
}

/** The game's keys and what each does. */
export function ControlsList({ hud }: { hud: HudController }) {
  const { t } = hud;
  return (
    <section aria-labelledby="policy-world-controls">
      <h3 id="policy-world-controls" className="text-meta font-semibold text-ink-muted">{t('intro.controls')}</h3>
      <dl className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
        {CONTROLS.map(({ keys, word }) => (
          <div key={word} className="contents">
            <dt className="flex gap-1">{keys.map((key) => <KeyCap key={key}>{key}</KeyCap>)}</dt>
            <dd className="text-body">{t(word)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
