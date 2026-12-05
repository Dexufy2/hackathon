import { createContext, useContext } from 'react';
import type { ListedIssue } from '@domain/issues';

// The issue list IssuesRoute loaded, handed down to the open issue drawn in its Outlet. The list is then fetched once
// per project, and the open issue's impact line, which only the list carries, is there as soon as the issue is. The
// Outlet's own context stays exactly the project shell's. Outside the Issues route there is no list to wait for, so the
// open issue simply has no impact line.

/** The loaded issue list, or undefined while it loads. */
export const IssueListContext = createContext<ListedIssue[] | undefined>([]);

/** Gives the issue list the Issues route loaded: undefined while it is still on its way. */
export function useListedIssues(): ListedIssue[] | undefined {
  return useContext(IssueListContext);
}
