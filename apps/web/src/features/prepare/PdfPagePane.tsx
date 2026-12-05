import { useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ClauseId, PolicyModel } from '@civic/core';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { prepareWords } from '@constants/copy';
import { clausesOnPage, pagesOf } from './readingFacts';

// The policy as the PDF prints it, one page at a time, beside the reading. The API keeps the words it read from each
// page, not the page image, so the page shows those words in the policy face, clause by clause, with the clause the
// officer is looking at outlined. "Replace the PDF" asks first, because the reading and the answers would be cleared.

export interface PdfPagePaneProps {
  model: PolicyModel;
  pdfName?: string;
  page: number;
  onPage: (page: number) => void;
  focusedClause?: ClauseId;
  /** Given, "Replace the PDF" shows; it is called once the officer confirms. */
  onReplace?: () => void;
}

/** Shows one page of the policy's text with page arrows and, while it can still change, Replace the PDF. */
export function PdfPagePane({ model, pdfName, page, onPage, focusedClause, onReplace }: PdfPagePaneProps) {
  const pages = pagesOf(model);
  const index = Math.max(0, pages.indexOf(page));
  const shown = pages[index] ?? 1;
  return (
    <Pane
      aria-labelledby="prepare-pdf"
      header={
        <div className="grid gap-2">
          <h2 id="prepare-pdf" className="truncate text-title text-ink">{pdfName ?? prepareWords.policyPdf}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <PageArrows pages={pages} index={index} onPage={onPage} />
            {onReplace && <ReplacePdf onReplace={onReplace} />}
          </div>
        </div>
      }
      bodyLabel={prepareWords.pageText(shown)}
      bodyClassName="bg-paper p-3"
    >
      <div className="grid gap-3 rounded-control border border-quote-frame bg-policy-paper px-4 py-4">
        {clausesOnPage(model, shown).map((clause) => (
          <p
            key={clause.id}
            data-focused={focusedClause === clause.id}
            className="rounded-tag font-policy text-policy-compact text-ink data-[focused=true]:outline-2 data-[focused=true]:outline-offset-4 data-[focused=true]:outline-signboard"
          >
            {clause.heading && <span className="mb-1 block font-semibold">{clause.heading}</span>}
            {clause.text}
          </p>
        ))}
      </div>
    </Pane>
  );
}

/** Draws "Page 1 of 2" between the previous and next page buttons. */
function PageArrows({ pages, index, onPage }: { pages: number[]; index: number; onPage: (page: number) => void }) {
  const previous = pages[index - 1];
  const next = pages[index + 1];
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon-sm" aria-label={prepareWords.previousPage} disabled={previous === undefined} onClick={() => previous !== undefined && onPage(previous)}>
        <ChevronLeft aria-hidden="true" />
      </Button>
      <span className="px-1 text-table tabular-nums whitespace-nowrap text-ink">{prepareWords.pageOf(index + 1, pages.length)}</span>
      <Button variant="outline" size="icon-sm" aria-label={prepareWords.nextPage} disabled={next === undefined} onClick={() => next !== undefined && onPage(next)}>
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}

/** Draws "Replace the PDF", which asks first because it clears the reading and the answers. */
function ReplacePdf({ onReplace }: { onReplace: () => void }) {
  const [asking, setAsking] = useState(false);
  const confirmId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button ref={trigger} variant="outline" size="sm" className="ml-auto" aria-expanded={asking} aria-controls={confirmId} onClick={() => setAsking(true)}>
        {prepareWords.replacePdf}
      </Button>
      <InlineConfirm
        id={confirmId}
        open={asking}
        title={prepareWords.replaceTitle}
        body={prepareWords.replaceBody}
        confirmLabel={prepareWords.replacePdf}
        tone="destructive"
        returnFocusRef={trigger}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onReplace();
        }}
      />
    </>
  );
}
