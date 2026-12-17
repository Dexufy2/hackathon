import { lazy } from 'react';

// Every route element, loaded lazily through its feature's door so the app ships one small chunk per feature and the
// first chunk holds only React, the router and the route table. Each feature exports its route element as <Name>Route;
// the shell exports its two layouts, the redirect into an opened project, and RouteError for a screen that fails.
// IssueDetailRoute is the child of IssuesRoute (issues/:issueId), drawn in the list's own Outlet.

export const HomeLayout = lazy(() => import('@features/home').then((door) => ({ default: door.HomeLayout })));
export const ProjectLayout = lazy(() => import('@features/shell').then((door) => ({ default: door.ProjectLayout })));
export const FirstStepRedirect = lazy(() =>
  import('@features/shell').then((door) => ({ default: door.FirstStepRedirect })),
);
export const RouteError = lazy(() => import('@features/shell').then((door) => ({ default: door.RouteError })));

export const ShowcaseRoute = lazy(() => import('@features/home').then((door) => ({ default: door.ShowcaseRoute })));
export const HomeRoute = lazy(() => import('@features/home').then((door) => ({ default: door.HomeRoute })));
export const NewPolicyCheckRoute = lazy(() =>
  import('@features/home').then((door) => ({ default: door.NewPolicyCheckRoute })),
);
export const PrepareRoute = lazy(() => import('@features/prepare').then((door) => ({ default: door.PrepareRoute })));
export const PopulationRoute = lazy(() =>
  import('@features/population').then((door) => ({ default: door.PopulationRoute })),
);
export const TestRunRoute = lazy(() => import('@features/testRun').then((door) => ({ default: door.TestRunRoute })));
export const IssuesRoute = lazy(() => import('@features/issues').then((door) => ({ default: door.IssuesRoute })));
export const IssueDetailRoute = lazy(() =>
  import('@features/issues').then((door) => ({ default: door.IssueDetailRoute })),
);
export const RefineRoute = lazy(() => import('@features/revisions').then((door) => ({ default: door.RefineRoute })));
export const RetestRoute = lazy(() => import('@features/revisions').then((door) => ({ default: door.RetestRoute })));
export const ReportRoute = lazy(() => import('@features/report').then((door) => ({ default: door.ReportRoute })));
export const ExploreRoute = lazy(() => import('@features/policyWorld').then((door) => ({ default: door.ExploreRoute })));
