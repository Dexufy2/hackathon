import { ArrowRight, CheckCircle2, ClipboardList } from 'lucide-react';
import { Button } from '@components/ui/button';
import { retestWords } from '@constants/copy';
import { nothingLeftOpen, type RetestVerdictFacts } from './retestFacts';

// The head of Results: one sentence on what the version fixed and what still needs the officer, then the two ways
// out of the fix loop side by side. Go to Report leads once nothing is left open; while side effects or open issues
// remain, Start the next version leads and Go to Report stays one press away.

interface RetestVerdictProps {
  verdict: RetestVerdictFacts;
  onStartNextVersion?: () => void;
  onOpenReport?: () => void;
}

/** Shows the Results verdict with Start version N+1 and Go to Report, the right one primary. */
export function RetestVerdict({ verdict, onStartNextVersion, onOpenReport }: RetestVerdictProps) {
  const done = nothingLeftOpen(verdict);
  const next = verdict.version + 1;
  const Sign = done ? CheckCircle2 : ClipboardList;
  const report = onOpenReport && (
    <Button type="button" variant={done ? 'default' : 'outline'} onClick={onOpenReport}>
      {retestWords.goToReport}
      <ArrowRight aria-hidden="true" className="size-4" />
    </Button>
  );
  const nextVersion = onStartNextVersion && (
    <Button type="button" variant={done ? 'outline' : 'default'} onClick={onStartNextVersion}>
      {retestWords.startNext(next)}
    </Button>
  );
  return (
    <section
      aria-label={retestWords.verdictLabel}
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-panel border border-hairline bg-panel px-5 py-4 shadow-xs"
    >
      <div className="flex min-w-0 flex-1 basis-[28rem] items-start gap-3">
        <Sign aria-hidden="true" className={done ? 'mt-0.5 size-5 shrink-0 text-can' : 'mt-0.5 size-5 shrink-0 text-signboard'} />
        <div className="min-w-0">
          <p className="text-body font-semibold text-ink">
            {retestWords.verdict(verdict.version, verdict.fixed, verdict.sideEffects, verdict.openIssues)}
          </p>
          <p className="mt-0.5 text-meta text-ink-muted">{done ? retestWords.verdictNextDone(next) : retestWords.verdictNextOpen(next)}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {done ? <>{report}{nextVersion}</> : <>{nextVersion}{report}</>}
      </div>
    </section>
  );
}
