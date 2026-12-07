import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ArrowRight, CheckCircle2, ClipboardList } from 'lucide-react';
import { Button } from '@components/ui/button';
import { testRunUiWords } from './testRunCopy';

gsap.registerPlugin(useGSAP);

// The headline of a finished test, above everything else: one sentence that answers "what did it find?" (the version,
// the share of households blocked when the household estimate ran, and the issues by severity), with Review issues as
// the screen's primary action whenever there are issues. When the test has just finished on screen it settles in once
// and is announced; a saved run shows it still.

interface TestVerdictProps {
  verdict: string;
  /** True when the run found issues: Review issues leads. */
  hasIssues: boolean;
  /** True right after a watched run finished: the line settles in and is announced once. */
  fresh?: boolean;
  onReviewIssues?: () => void;
  onOpenReport?: () => void;
}

/** Shows the finished test's one-line verdict with its next step. */
export function TestVerdict({ verdict, hasIssues, fresh = false, onReviewIssues, onOpenReport }: TestVerdictProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const container = containerRef.current;
      if (!fresh || !container) return;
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
    { scope: containerRef, dependencies: [fresh] },
  );

  const Sign = hasIssues ? ClipboardList : CheckCircle2;
  return (
    <div
      ref={containerRef}
      role={fresh ? 'status' : undefined}
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-panel border border-hairline bg-panel px-5 py-4 shadow-xs"
    >
      <div className="flex min-w-0 flex-1 basis-[28rem] items-start gap-3">
        <Sign aria-hidden="true" className={hasIssues ? 'mt-0.5 size-5 shrink-0 text-signboard' : 'mt-0.5 size-5 shrink-0 text-can'} />
        <div className="min-w-0">
          <p className="text-body font-semibold text-ink">{verdict}</p>
          <p className="mt-0.5 text-meta text-ink-muted">{hasIssues ? testRunUiWords.verdictNoteIssues : testRunUiWords.verdictNoteClear}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {hasIssues && onReviewIssues && (
          <Button type="button" onClick={onReviewIssues}>
            {testRunUiWords.reviewIssues}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        )}
        {!hasIssues && onOpenReport && (
          <Button type="button" variant="outline" onClick={onOpenReport}>
            {testRunUiWords.goToReport}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
