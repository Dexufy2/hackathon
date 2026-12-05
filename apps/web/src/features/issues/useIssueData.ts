import { useEffect, useState } from 'react';
import type { Result } from '@civic/core';
import type { IssueDetail, ListedIssue } from '@domain/issues';
import { getIssue, listIssues } from '@services/issueApi';

// Loads the Issues screen's data: the issue list (once per project, by IssuesRoute) and one open issue. Each answer is
// kept with the key it was asked for, so a late answer for an issue the officer has already left is never shown, and a
// project reload (which hands over a new project object after every AI question) doesn't fetch again: the fetches key
// on the IDs alone.

interface Loaded<T> {
  key: string;
  result: Result<T>;
}

/** Loads the project's issues, most severe first; undefined while loading, and nothing is asked while locked. */
export function useIssueList(projectId: string, enabled: boolean): Result<{ issues: ListedIssue[] }> | undefined {
  const [loaded, setLoaded] = useState<Loaded<{ issues: ListedIssue[] }> | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void listIssues(projectId).then((result) => {
      if (live) setLoaded({ key: projectId, result });
    });
    return () => {
      live = false;
    };
  }, [projectId, enabled]);
  return enabled && loaded?.key === projectId ? loaded.result : undefined;
}

export interface IssueDetailLoad {
  /** The issue to draw: the open one, or, while it loads, the one shown before it; undefined with nothing to show. */
  result?: Result<IssueDetail>;
  /** True while the open issue is still on its way, so result is the previous issue's. */
  pending: boolean;
}

/**
 * Loads one issue with its clause and its witnesses' journeys. While the next issue loads, the one shown before stays,
 * so moving between issues never flashes empty panels; a failure is never kept, so it can't stand in for another issue.
 */
export function useIssueDetail(projectId: string, issueId: string): IssueDetailLoad {
  const [loaded, setLoaded] = useState<Loaded<IssueDetail> | null>(null);
  const key = `${projectId}/${issueId}`;
  useEffect(() => {
    let live = true;
    void getIssue(projectId, issueId).then((result) => {
      if (live) setLoaded({ key: `${projectId}/${issueId}`, result });
    });
    return () => {
      live = false;
    };
  }, [projectId, issueId]);
  if (loaded?.key === key) return { result: loaded.result, pending: false };
  return { result: loaded?.result.ok ? loaded.result : undefined, pending: true };
}
