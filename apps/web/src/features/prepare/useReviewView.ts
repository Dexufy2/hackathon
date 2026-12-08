import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClauseId, PolicyVersion } from '@civic/core';
import { defaultTab, type ReviewTab } from './reviewFacts';
import { scrollIntoPanel } from './scrollIntoPanel';

// What the review screen shows, apart from the reading itself: the open tab, the clarification being worked on, the
// clause in focus, and the original document's page, zoom and whether it is shown. Selecting a clause or a question
// turns the document to its page; "View original passage" also highlights the clause's words there and scrolls to them.

/** Zoom steps of the original document, in percent. */
export const ZOOM_STEPS = [75, 90, 100, 115, 130, 150] as const;
export type Zoom = (typeof ZOOM_STEPS)[number];

/** Holds the review screen's view state and the moves between its panels. */
export function useReviewView(version: PolicyVersion | null) {
  const model = version?.model ?? null;
  const [chosenTab, setChosenTab] = useState<ReviewTab | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<string | null | undefined>(undefined);
  const [focused, setFocused] = useState<ClauseId | undefined>();
  const [highlighted, setHighlighted] = useState<ClauseId | undefined>();
  const [chosenPage, setPage] = useState<number | null>(null);
  const [zoom, setZoom] = useState<Zoom>(100);
  const [documentShown, setDocumentShown] = useState(true);
  const passages = useRef(new Map<ClauseId, HTMLElement>());
  const clarification = useRef<HTMLElement | null>(null);
  const firstPage = model?.clauses[0]?.page ?? 1;
  const tab = chosenTab ?? defaultTab(model, Boolean(version?.confirmedAt));

  /** Looks at one clause: remembers it and turns the document to its page. */
  const focusClause = (clauseId: ClauseId) => {
    setFocused(clauseId);
    const page = model?.clauses.find((clause) => clause.id === clauseId)?.page;
    if (page !== undefined) setPage(page);
  };

  return {
    tab,
    setTab: setChosenTab,
    activeQuestion,
    setActiveQuestion,
    page: chosenPage ?? firstPage,
    setPage,
    focused,
    highlighted,
    focusClause,
    zoom,
    setZoom,
    documentShown,
    setDocumentShown,
    /** Focuses the clarification card on screen, if any. */
    focusClarification: () => clarification.current?.focus(),
    /** Shows a clause's source words in the original document: opens it, turns to the page, marks and scrolls to them. */
    showPassage: (clauseId: ClauseId) => {
      flushSync(() => {
        setDocumentShown(true);
        setHighlighted(clauseId);
        focusClause(clauseId);
      });
      const target = passages.current.get(clauseId);
      if (target) scrollIntoPanel(target);
    },
    /** Opens one clarification in Needs attention and focuses it. */
    openQuestion: (questionId: string, clauseId: ClauseId) => {
      flushSync(() => {
        setChosenTab('attention');
        setActiveQuestion(questionId);
        focusClause(clauseId);
      });
      const card = clarification.current;
      if (!card) return;
      scrollIntoPanel(card);
      card.focus({ preventScroll: true });
    },
    /** Keeps the clarification card (or the all-resolved note) on screen, so a move can focus it. */
    registerClarification: (element: HTMLElement | null) => {
      clarification.current = element;
    },
    /** Keeps each clause's paragraph in the document, so "View original passage" can scroll to it. */
    registerPassage: (clauseId: ClauseId, element: HTMLElement | null) => {
      if (element) passages.current.set(clauseId, element);
      else passages.current.delete(clauseId);
    },
  };
}

export type ReviewView = ReturnType<typeof useReviewView>;
