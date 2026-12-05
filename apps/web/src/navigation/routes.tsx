import { Suspense, type ComponentType } from 'react';
import { Navigate, type RouteObject } from 'react-router';
import {
  FirstStepRedirect, HomeLayout, HomeRoute, IssueDetailRoute, IssuesRoute, PopulationRoute, PrepareRoute,
  ProjectLayout, RefineRoute, ReportRoute, RetestRoute, TestRunRoute,
} from './lazyDoors';
import { RouteLoading } from './RouteLoading';

// Every URL of the app. Home is "/"; an open project is /projects/:id with one child route per step, and the step key
// in each route's handle tells the shell which step is current. A bare /projects/:id opens the first step left to do.
// Both are layout routes, so the shell stays. Each element is loaded lazily (lazyDoors.ts), so a screen's own work
// stays inside its feature folder and never edits this file.

/** Renders the lazily loaded shell, with still grey rows filling the window until its code has arrived. */
function shell(Layout: ComponentType) {
  return (
    <Suspense fallback={<RouteLoading page />}>
      <Layout />
    </Suspense>
  );
}

/** Renders a lazily loaded screen, with still grey rows in its place until its code has arrived. */
function screen(Screen: ComponentType) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Screen />
    </Suspense>
  );
}

export const routes: RouteObject[] = [
  { path: '/', element: shell(HomeLayout), children: [{ index: true, element: screen(HomeRoute) }] },
  {
    path: '/projects/:id',
    element: shell(ProjectLayout),
    children: [
      { index: true, element: screen(FirstStepRedirect) },
      { path: 'prepare', handle: { step: 'prepare' }, element: screen(PrepareRoute) },
      { path: 'population', handle: { step: 'population' }, element: screen(PopulationRoute) },
      { path: 'test', handle: { step: 'test' }, element: screen(TestRunRoute) },
      // The list, and a chosen issue that can be shared as a link. Moving between two issues keeps the detail mounted.
      { path: 'issues', handle: { step: 'issues' }, element: screen(IssuesRoute) },
      { path: 'issues/:issueId', handle: { step: 'issues' }, element: screen(IssueDetailRoute) },
      { path: 'refine', handle: { step: 'refine' }, element: screen(RefineRoute) },
      { path: 'retest', handle: { step: 'retest' }, element: screen(RetestRoute) },
      { path: 'report', handle: { step: 'report' }, element: screen(ReportRoute) },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];
