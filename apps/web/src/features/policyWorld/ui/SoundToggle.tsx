import { Volume2, VolumeX } from 'lucide-react';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import type { HudController } from './useHudController';
import { useSoundMuted } from './useWorldSound';
import { KeyCap } from './WorldTags';

/** Mutes or unmutes Policy World's sound effects; N does the same. */
export function SoundToggle({ hud, className, showLabel = false }: { hud: HudController; className?: string; showLabel?: boolean }) {
  const { t } = hud;
  const { muted, toggleMuted } = useSoundMuted();
  const label = t(muted ? 'sound.unmute' : 'sound.mute');
  return (
    <Button
      type="button"
      variant="outline"
      aria-label={showLabel ? undefined : label}
      title={label}
      data-testid="sound-toggle"
      data-muted={muted ? 'true' : 'false'}
      className={cn('gap-1.5 px-2', className)}
      onClick={toggleMuted}
    >
      {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
      {showLabel && label}
      <KeyCap className="ml-0.5">N</KeyCap>
    </Button>
  );
}
