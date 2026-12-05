import { useEffect, useState } from 'react';
import type { Result } from '@civic/core';
import type { IssueDetail, ListedIssue } from '@domain/issues';
import { getIssue, listIssues } from '@services/issueApi';

// Loads the Issues screen's data: the issue list and one open issue. Each answer is kept with the key it was asked
// for, so a late answer for an issue the officer has already left is never shown, and a project reload (which hands
// over a new project object after every AI question) doesn't fetch again: the fetches key on the IDs alone.
// undefined means still loading.

interface Loaded<T> {
  key: string;
  result: Result<T>;
}

/** Loads the project's issues, most severe first; does nothing while the step is locked. */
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

/** Loads one issue with its clause and its witnesses' journeys. */
export function useIssueDetail(projectId: string, issueId: string): Result<IssueDetail> | undefined {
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
  return loaded?.key === key ? loaded.result : undefined;
}
