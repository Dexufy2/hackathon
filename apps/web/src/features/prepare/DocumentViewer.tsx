import { useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, PanelRightClose, Plus } from 'lucide-react';
import type { ClauseId, PolicyModel } from '@civic/core';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { prepareWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { figureTextClass } from '@utils/figure';
import { clausesOnPage, pagesOf } from './readingFacts';
import { markPassages, passageQuotes } from './reviewFacts';
import { ZOOM_STEPS, type Zoom } from './useReviewView';

// The original document beside the review, one page at a time, as the text Civic Zero read from each page of the
// uploaded file (the API keeps the extracted pages' clauses, not the file's bytes, so this is the faithful view it can
// give). Page arrows and a page picker, zoom out / 100% / zoom in, and Hide document. The clause in focus is outlined,
// and after "View original passage" the exact words its interpretation relied on are highlighted.

export interface DocumentViewerProps {
  model: PolicyModel;
  pdfName?: string;
  page: number;
  onPage: (page: number) => void;
  focusedClause?: ClauseId;
  /** The clause whose source words are highlighted. */
  highlightedClause?: ClauseId;
  zoom: Zoom;
  onZoom: (zoom: Zoom) => void;
  onHide: () => void;
  /** Hands each clause's paragraph to the screen, so it can scroll there. */
  registerPassage: (clauseId: ClauseId, element: HTMLElement | null) => void;
  /** Given, "Replace the policy file" shows; it is called once the officer confirms. */
  onReplace?: () => void;
}

/** Shows one page of the policy's text with page, zoom and hide controls. */
export function DocumentViewer(props: DocumentViewerProps) {
  const { model, page, focusedClause, highlightedClause, zoom } = props;
  const pages = pagesOf(model);
  const index = Math.max(0, pages.indexOf(page));
  const shown = pages[index] ?? 1;
  const titleId = useId();
  return (
    <Pane
      aria-labelledby={titleId}
      scrollable
      className="max-h-[75dvh] split:sticky split:top-[calc(var(--spacing-topbar)+1.5rem)] split:max-h-[calc(100dvh-var(--spacing-topbar)-10rem)]"
      header={
        // grid-cols-1 caps the column at the panel's width, so a long file name ellipsizes instead of pushing
        // Hide document past the panel's edge.
        <div className="grid grid-cols-1 gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={titleId} className="text-title text-ink">{prepareWords.documentTitle}</h2>
              <p className="truncate text-meta text-ink-muted" title={props.pdfName}>{props.pdfName ?? prepareWords.policyPdf}</p>
            </div>
            <Button variant="outline" size="sm" onClick={props.onHide}>
              <PanelRightClose aria-hidden="true" />
              {prepareWords.hideDocument}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <PageControls pages={pages} index={index} onPage={props.onPage} />
            <ZoomControls zoom={zoom} onZoom={props.onZoom} />
            {props.onReplace && <ReplacePdf onReplace={props.onReplace} />}
          </div>
        </div>
      }
      bodyLabel={prepareWords.pageText(shown)}
      bodyClassName="bg-paper/70 p-4"
    >
      <div
        className="grid gap-3.5 rounded-control border border-quote-frame bg-policy-paper px-5 py-5 font-policy text-ink"
        style={{ fontSize: `${(15 * zoom) / 100}px`, lineHeight: 1.6 }}
      >
        {clausesOnPage(model, shown).map((clause) => {
          const marked = clause.id === highlightedClause;
          return (
            <p
              key={clause.id}
              ref={(element) => props.registerPassage(clause.id, element)}
              data-clause={clause.id}
              data-focused={focusedClause === clause.id}
              className="scroll-mt-4 rounded-tag data-[focused=true]:outline-2 data-[focused=true]:outline-offset-4 data-[focused=true]:outline-signboard"
            >
              {clause.heading && <span className="mb-1 block font-semibold">{clause.heading}</span>}
              {marked
                ? markPassages(clause.text, passageQuotes(model, clause.id)).map((segment, at) =>
                    segment.marked ? (
                      <mark key={at} className="rounded-[2px] bg-selection px-0.5 text-ink [box-decoration-break:clone]">{segment.text}</mark>
                    ) : (
                      <span key={at}>{segment.text}</span>
                    ),
                  )
                : clause.text}
            </p>
          );
        })}
      </div>
    </Pane>
  );
}

/** Draws previous and next page buttons around a page picker that reads "Page 1 of 2". */
function PageControls({ pages, index, onPage }: { pages: number[]; index: number; onPage: (page: number) => void }) {
  const previous = pages[index - 1];
  const next = pages[index + 1];
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon-sm" aria-label={prepareWords.previousPage} disabled={previous === undefined} onClick={() => previous !== undefined && onPage(previous)}>
        <ChevronLeft aria-hidden="true" />
      </Button>
      <select
        aria-label={prepareWords.goToPage}
        value={pages[index]}
        onChange={(event) => onPage(Number(event.target.value))}
        className="h-8 cursor-pointer rounded-control border border-control bg-panel px-2 text-table tabular-nums text-ink"
      >
        {pages.map((page, at) => (
          <option key={page} value={page}>{prepareWords.pageOf(at + 1, pages.length)}</option>
        ))}
      </select>
      <Button variant="outline" size="icon-sm" aria-label={prepareWords.nextPage} disabled={next === undefined} onClick={() => next !== undefined && onPage(next)}>
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}

/** Draws zoom out, the current zoom (which resets to 100%) and zoom in. */
function ZoomControls({ zoom, onZoom }: { zoom: Zoom; onZoom: (zoom: Zoom) => void }) {
  const at = ZOOM_STEPS.indexOf(zoom);
  const smaller = ZOOM_STEPS[at - 1];
  const larger = ZOOM_STEPS[at + 1];
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon-sm" aria-label={prepareWords.zoomOut} disabled={smaller === undefined} onClick={() => smaller !== undefined && onZoom(smaller)}>
        <Minus aria-hidden="true" />
      </Button>
      <Button variant="outline" size="sm" aria-label={prepareWords.zoomReset(zoom)} className={cn(figureTextClass, 'min-w-16 px-2')} onClick={() => onZoom(100)}>
        {`${zoom}%`}
      </Button>
      <Button variant="outline" size="icon-sm" aria-label={prepareWords.zoomIn} disabled={larger === undefined} onClick={() => larger !== undefined && onZoom(larger)}>
        <Plus aria-hidden="true" />
      </Button>
    </div>
  );
}

/** Draws "Replace the policy file", which asks first because it clears the reading and the answers. */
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
