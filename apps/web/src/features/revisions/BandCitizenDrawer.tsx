import type { RefObject } from 'react';
import { ArrowRight, Play } from 'lucide-react';
import { OutcomeTag } from '@components/OutcomeTag/OutcomeTag';
import { Button } from '@components/ui/button';
import { outcomeWords } from '@constants/copy';
import type { FlowBand } from './outcomeFlowGeometry';
import { flowChartWords } from './revisionsCopy';

// The citizen list under the "who moved" chart once a band is chosen: who made that move, up to 12 by name, each with
// "Play as this citizen" when Explore is open. Escape or Clear closes it.

const MAX_VISIBLE_CITIZENS = 12;

interface BandCitizenDrawerProps {
  band: FlowBand;
  citizenNames: ReadonlyMap<string, string>;
  canPlay: boolean;
  onPlayCitizen?: (citizenId: string) => void;
  onClear: () => void;
  drawerRef: RefObject<HTMLDivElement | null>;
}

/** Lists up to 12 test citizens in the selected band with optional "Play as this citizen" buttons. */
export function BandCitizenDrawer({ band, citizenNames, canPlay, onPlayCitizen, onClear, drawerRef }: BandCitizenDrawerProps) {
  const beforeWord = outcomeWords[band.before];
  const afterWord = outcomeWords[band.after];
  const heading = flowChartWords.bandHeading(band.count, beforeWord, afterWord);
  const visible = band.citizenIds.slice(0, MAX_VISIBLE_CITIZENS);
  const remaining = band.citizenIds.length - visible.length;

  return (
    <div
      ref={drawerRef}
      tabIndex={-1}
      role="region"
      aria-label={heading}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClear();
        }
      }}
      className="mt-3 rounded-control border border-hairline bg-panel p-3.5 focus:outline-none focus-visible:outline-2 focus-visible:outline-signboard"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-table font-semibold text-ink">{heading}</p>
          <span className="inline-flex items-center gap-1.5" aria-hidden="true">
            <OutcomeTag outcome={band.before} />
            <ArrowRight className="size-3.5 text-ink-muted" />
            <OutcomeTag outcome={band.after} />
          </span>
        </div>
        <Button variant="outline" size="xs" onClick={onClear}>
          {flowChartWords.clear}
        </Button>
      </div>

      <ul className="mt-2.5 divide-y divide-hairline">
        {visible.map((citizenId) => {
          const name = citizenNames.get(citizenId);
          const displayName = name ?? citizenId;
          return (
            <li key={citizenId} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-1 last:pb-0">
              <div className="min-w-0 text-table">
                <span className="font-semibold text-ink">{displayName}</span>
                {name && <span className="font-num text-meta text-ink-muted tabular-nums">{` · ${citizenId}`}</span>}
              </div>
              {canPlay && onPlayCitizen && (
                <Button
                  variant="outline"
                  size="xs"
                  aria-label={flowChartWords.playAsCitizenFor(displayName)}
                  onClick={() => onPlayCitizen(citizenId)}
                >
                  <Play aria-hidden="true" className="size-3" />
                  <span>{flowChartWords.playAsCitizen}</span>
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      {remaining > 0 && (
        <p className="mt-2 text-meta text-ink-muted">{flowChartWords.andMore(remaining)}</p>
      )}
    </div>
  );
}
