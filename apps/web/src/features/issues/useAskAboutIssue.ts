import { useCallback, useRef, useState } from 'react';
import type { Project, Result } from '@civic/core';
import type { IssueAnswer } from '@domain/issues';
import { askAboutIssue } from '@services/issueApi';

// "Ask about this issue": the question being typed, whether it is with the AI, and the answer or failure, kept per
// issue. The detail stays mounted while the officer moves between issues, so nothing typed or answered for one issue
// shows on another, and an answer that lands after they moved on is filed under the issue it was asked about.
// Every question is billed, answered or not, so the project and the spend are reloaded after each one.

export interface AskState {
  draft: string;
  asking: boolean;
  answer?: IssueAnswer;
  error?: string;
}

const NOTHING_ASKED: AskState = { draft: '', asking: false };

export interface AskAboutIssueState extends AskState {
  setDraft: (text: string) => void;
  ask: () => void;
}

/** Holds the officer's question about the open issue and sends it to the AI, one question at a time per issue. */
export function useAskAboutIssue(projectId: string, issueId: string, reload: () => Promise<Result<Project>>): AskAboutIssueState {
  const [byIssue, setByIssue] = useState<Record<string, AskState>>({});
  const inFlight = useRef(new Set<string>());
  const state = byIssue[issueId] ?? NOTHING_ASKED;

  const update = useCallback((id: string, change: Partial<AskState>) => {
    setByIssue((all) => ({ ...all, [id]: { ...(all[id] ?? NOTHING_ASKED), ...change } }));
  }, []);

  const setDraft = (text: string) => update(issueId, { draft: text });

  const ask = () => {
    const id = issueId;
    const question = state.draft.trim();
    if (!question || inFlight.current.has(id)) return;
    inFlight.current.add(id);
    update(id, { asking: true, error: undefined });
    void askAboutIssue(projectId, id, question).then((result) => {
      inFlight.current.delete(id);
      update(id, result.ok ? { asking: false, answer: result.data } : { asking: false, error: result.error });
      void reload();
    });
  };

  return { ...state, setDraft, ask };
}
