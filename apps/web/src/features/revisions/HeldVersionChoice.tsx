import { Link } from 'react-router';
import { Banner } from '@components/Banner/Banner';
import { Button } from '@components/ui/button';
import { refineWords } from '@constants/copy';

// The choice Refine offers instead of a silent swap: the address asked to change one issue, but a version made for
// another issue still waits for its reading or retest, and only one version can be in progress at a time. The officer
// decides: review and retest the waiting version here (the address then names its issue, so the choice goes away), or
// go back to the issue they asked for on Issues. Nothing is discarded either way.

/** A version that keeps its own issue on Refine while the address asked for another. */
export interface HeldVersion {
  /** The waiting version's number. */
  version: number;
  /** The issue the waiting version was made for, shown on screen. */
  heldIssue: string;
  /** The issue the address asked for. */
  asked: string;
}

interface HeldVersionChoiceProps {
  held: HeldVersion;
  onReview: () => void;
  /** The asked-for issue on the Issues step. */
  backHref: string;
}

/** Says which version is waiting and offers the two ways on. */
export function HeldVersionChoice({ held, onReview, backHref }: HeldVersionChoiceProps) {
  return (
    <Banner
      tone="info"
      title={refineWords.heldTitle(held.version, held.heldIssue)}
      actions={
        <>
          <Button type="button" onClick={onReview}>
            {refineWords.heldReview(held.version)}
          </Button>
          <Button asChild variant="outline">
            <Link to={backHref} className="no-underline">
              {refineWords.heldBack(held.asked)}
            </Link>
          </Button>
        </>
      }
    >
      <p className="text-table text-ink">{refineWords.heldBody(held.version, held.asked)}</p>
    </Banner>
  );
}
