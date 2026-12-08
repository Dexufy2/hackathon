import { useId } from 'react';
import { ArrowRight } from 'lucide-react';
import { issueTally } from '@civic/core';
import { ActionBar, ActionBarActions, ActionBarLead } from '@components/ActionBar/ActionBar';
import { Button } from '@components/ui/button';
import type { ListedIssue } from '@domain/issues';
import { fixRoundWords } from './issuesCopy';

// The step's pinned action bar once the fix round has been retested, in the place the batch fix stood: on the left,
// what the round did, in the words Results uses ("Issues fixed", "Issues still open"), and why there is no second batch
// fix; on the right, the way on: Go to Results, the next step, last as the primary action, with Go to Report beside it.

interface FixRoundBarProps {
  issues: readonly ListedIssue[];
  /** The retested version, as in "Version 3 has been retested". */
  version: number;
  onOpenResults: () => void;
  onOpenReport: () => void;
}

/** Says the fix round is done, with its counts, and leads on to Results or the Report. */
export function FixRoundBar({ issues, version, onOpenResults, onOpenReport }: FixRoundBarProps) {
  const headingId = useId();
  const { fixed, open } = issueTally(issues);
  return (
    <ActionBar aria-labelledby={headingId}>
      <ActionBarLead className="grid gap-0.5">
        <h2 id={headingId} className="text-table font-semibold text-ink">{fixRoundWords.heading(version)}</h2>
        <p className="text-meta">{`${fixRoundWords.counts(fixed, open)} ${fixRoundWords.why}`}</p>
      </ActionBarLead>
      <ActionBarActions>
        <Button variant="outline" onClick={onOpenReport}>{fixRoundWords.goToReport}</Button>
        <Button onClick={onOpenResults}>
          {fixRoundWords.goToResults}
          <ArrowRight aria-hidden="true" data-icon="inline-end" />
        </Button>
      </ActionBarActions>
    </ActionBar>
  );
}
