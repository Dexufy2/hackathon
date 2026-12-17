import { ArrowRight } from 'lucide-react';
import { OutcomeTag } from '@components/OutcomeTag/OutcomeTag';
import { outcomeWords } from '@constants/copy';
import { outcomeTones, statusClassNames } from '@constants/theme';
import { cn } from '@utils/cn';
import { figureClass } from '@utils/figure';
import type { FlowBand } from './outcomeFlowGeometry';
import { flowChartWords } from './revisionsCopy';
import type { BandSelection } from './useBandSelection';

// Every band of the "who moved" chart as a button row, "Blocked → Can claim  12". Below the sm breakpoint this list is
// the chart, readable at phone width; from sm up it is visually hidden and stays as the screen-reader and keyboard
// way into the chart's bands, so there is only ever one set of band buttons.

interface FlowBandListProps {
  bands: readonly FlowBand[];
  selection: BandSelection;
}

/** Lists every band as a pressable row with both outcome tags and the count, named "12 test citizens: Blocked to Can claim". */
export function FlowBandList({ bands, selection }: FlowBandListProps) {
  const { activeBand, bandButtonRefs, toggleBand, onBandButtonKeyDown, setFocused } = selection;
  return (
    <ul className="mt-3 grid gap-2 sm:sr-only">
      {bands.map((band) => (
        <li key={band.key}>
          <button
            ref={(el) => {
              if (el) bandButtonRefs.current.set(band.key, el);
              else bandButtonRefs.current.delete(band.key);
            }}
            type="button"
            aria-pressed={activeBand?.key === band.key}
            onClick={() => toggleBand(band.key)}
            onKeyDown={onBandButtonKeyDown}
            onFocus={() => setFocused(band.key, true)}
            onBlur={() => setFocused(band.key, false)}
            className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control border border-control bg-panel px-3 py-2 text-left hover:bg-panel-hover aria-pressed:border-signboard aria-pressed:bg-selected-soft"
          >
            <span className="sr-only">{flowChartWords.bandLabel(band.count, outcomeWords[band.before], outcomeWords[band.after])}</span>
            <span aria-hidden="true" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <OutcomeTag outcome={band.before} />
              <ArrowRight className="size-3.5 shrink-0 text-ink-muted" />
              <OutcomeTag outcome={band.after} />
            </span>
            <span aria-hidden="true" className={cn(figureClass, 'shrink-0 text-title', statusClassNames[outcomeTones[band.after]].ink)}>
              {band.count.toLocaleString('en-GB')}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
