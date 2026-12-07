import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@components/ui/button';
import { testRunUiWords } from './testRunCopy';

gsap.registerPlugin(useGSAP);

// Completion banner shown when a watched live test finishes: lets the officer preview the Situation Map, 10k
// household impact, and citizens first, with a clear "Open Issues" button whenever they are ready to continue.

interface CompletionRouteBarProps {
  onOpenNow: () => void;
  onStay: () => void;
}

/** Shows the live-completion banner with manual Open Issues and Dismiss actions (never auto-redirects). */
export function CompletionRouteBar({ onOpenNow, onStay }: CompletionRouteBarProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const container = containerRef.current;
      if (!container) return;
      gsap.fromTo(
        container,
        { opacity: 0, y: -8 },
        {
          opacity: 1,
          y: 0,
          duration: 0.28,
          ease: 'power2.out',
          onComplete: () => {
            container.style.removeProperty('transform');
            container.style.removeProperty('opacity');
          },
        },
      );
    },
    { scope: containerRef },
  );

  return (
    <div
      ref={containerRef}
      role="status"
      aria-live="polite"
      className="relative overflow-hidden rounded-panel border border-can/35 bg-can-tint/60 px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-can" />
          <div className="min-w-0">
            <p className="text-body font-semibold text-ink">{testRunUiWords.autoRouteTitle}</p>
            <p className="mt-0.5 text-meta text-ink-muted">{testRunUiWords.autoRouteNote}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={onOpenNow}>
            {testRunUiWords.openIssuesNow}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onStay}>
            {testRunUiWords.stayHere}
          </Button>
        </div>
      </div>
    </div>
  );
}
