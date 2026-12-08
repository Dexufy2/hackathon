import { useId, useRef, useState } from 'react';
import { Database, FileSpreadsheet, type LucideIcon } from 'lucide-react';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { populationWords } from '@constants/copy';
import type { PopulationMode, SwitchConsequence } from './populationTypes';

// The choice at the top of Population: two radio cards, Official DOSM data or Upload custom population, each with its
// one line, a little tighter on a short window so the map below stays in view. Switching
// away from a mode that already holds a choice (chosen places, a loaded list) asks first, saying what the switch does;
// the radio stays where it was until the officer confirms, and then takes focus.

const w = populationWords;

const MODES: { mode: PopulationMode; Icon: LucideIcon; title: string; line: string; switchLabel: string }[] = [
  { mode: 'public', Icon: Database, title: w.publicData, line: w.publicDataLine, switchLabel: w.switchToPublic },
  { mode: 'private', Icon: FileSpreadsheet, title: w.ownList, line: w.ownListLine, switchLabel: w.switchToOwnList },
];

export interface ModeChoiceProps {
  mode: PopulationMode;
  /** What leaving the current mode does, such as "Your 3 chosen places are cleared."; null when it holds no choice yet. */
  consequence: SwitchConsequence | null;
  /** Called with the new mode once it is chosen, and confirmed when something would be cleared. */
  onChange: (mode: PopulationMode) => void;
}

/** Shows the two mode cards and, when the current mode holds a choice, the question that confirms switching. */
export function ModeChoice({ mode, consequence, onChange }: ModeChoiceProps) {
  const [asking, setAsking] = useState<PopulationMode | null>(null);
  const publicRadio = useRef<HTMLInputElement>(null);
  const privateRadio = useRef<HTMLInputElement>(null);
  const labelId = useId();
  const confirmId = useId();
  const name = useId();
  const target = MODES.find((option) => option.mode === asking);

  /** Switches at once, or first asks when the current mode holds a choice. */
  const choose = (next: PopulationMode) => {
    if (next === mode) return;
    if (consequence) setAsking(next);
    else onChange(next);
  };

  return (
    <div className="flex flex-wrap">
      <h2 id={labelId} className="sr-only">{w.modeGroup}</h2>
      <div role="radiogroup" aria-labelledby={labelId} className="grid w-full grid-cols-1 gap-gutter sm:grid-cols-2">
        {MODES.map((option) => (
          <label
            key={option.mode}
            className="flex min-h-[84px] cursor-pointer items-start gap-3.5 rounded-panel border border-hairline bg-panel px-5 py-4 transition-colors [@media(max-height:800px)]:min-h-0 [@media(max-height:800px)]:py-3 hover:bg-panel-hover has-checked:border-signboard has-checked:bg-selected has-checked:ring-1 has-checked:ring-signboard has-checked:ring-inset has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-signboard"
          >
            <input
              ref={option.mode === 'public' ? publicRadio : privateRadio}
              type="radio"
              name={name}
              value={option.mode}
              checked={mode === option.mode}
              aria-controls={asking === option.mode ? confirmId : undefined}
              onChange={() => choose(option.mode)}
              className="mt-1 size-4 shrink-0 cursor-pointer accent-signboard focus-visible:outline-none"
            />
            <span aria-hidden="true" className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-control border border-hairline bg-panel text-signboard">
              <option.Icon className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-title text-ink">{option.title}</span>
              <span className="mt-0.5 block text-table text-ink-muted">{option.line}</span>
            </span>
          </label>
        ))}
      </div>
      <InlineConfirm
        id={confirmId}
        open={target !== undefined}
        title={target ? `${target.switchLabel}?` : ''}
        body={consequence?.words}
        confirmLabel={target?.switchLabel ?? ''}
        tone={consequence?.removes ? 'destructive' : 'default'}
        returnFocusRef={asking === 'private' ? privateRadio : publicRadio}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null);
          if (target) onChange(target.mode);
        }}
      />
    </div>
  );
}
