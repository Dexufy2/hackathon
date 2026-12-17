import { Suspense, type ComponentType } from 'react';
import { Navigate, type RouteObject } from 'react-router';
import {
  FirstStepRedirect, HomeLayout, HomeRoute, ShowcaseRoute, IssueDetailRoute, IssuesRoute, NewPolicyCheckRoute, PopulationRoute,
  ExploreRoute, PrepareRoute, ProjectLayout, RefineRoute, ReportRoute, RetestRoute, RouteError, TestRunRoute,
} from './lazyDoors';
import { RouteLoading } from './RouteLoading';

// Every URL of the app. The global workspace is "/" (the Dashboard) and "/new" (Policy Selection); an open project is /projects/:id with one child route per step, and the step key
// in each route's handle tells the shell which step is current. A bare /projects/:id opens the first step left to do.
// Both are layout routes, so the shell stays. Each element is loaded lazily (lazyDoors.ts), so a screen's own work
// stays inside its feature folder and never edits this file. A screen that fails to load or draw shows RouteError in
// its place, inside the shell; only a shell that fails itself replaces the whole window.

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

/** What a screen route shows when its screen fails: the plain line and Reload, inside the shell. */
const screenFailed = screen(RouteError);

/** What a layout route shows when the shell itself fails: the same line and Reload, filling the window. */
const shellFailed = <div className="h-dvh bg-paper p-gutter">{screenFailed}</div>;

export const routes: RouteObject[] = [
  {
    path: '/',
    element: shell(HomeLayout),
    errorElement: shellFailed,
    children: [
      { index: true, element: screen(HomeRoute), errorElement: screenFailed },
      { path: 'how-it-works', element: screen(ShowcaseRoute), errorElement: screenFailed },
      { path: 'policies', element: screen(HomeRoute), errorElement: screenFailed },
      { path: 'new', element: screen(NewPolicyCheckRoute), errorElement: screenFailed },
    ],
  },
  {
    path: '/projects/:id',
    element: shell(ProjectLayout),
    errorElement: shellFailed,
    children: [
      { index: true, element: screen(FirstStepRedirect), errorElement: screenFailed },
      { path: 'prepare', handle: { step: 'prepare' }, element: screen(PrepareRoute), errorElement: screenFailed },
      { path: 'population', handle: { step: 'population' }, element: screen(PopulationRoute), errorElement: screenFailed },
      { path: 'test', handle: { step: 'test' }, element: screen(TestRunRoute), errorElement: screenFailed },
      {
        // The list, with a chosen issue (a link that can be shared) drawn in the list's own Outlet: opening an issue
        // keeps the list mounted, and moving between issues keeps the detail mounted.
        path: 'issues',
        handle: { step: 'issues' },
        element: screen(IssuesRoute),
        errorElement: screenFailed,
        children: [{ path: ':issueId', element: screen(IssueDetailRoute), errorElement: screenFailed }],
      },
      { path: 'refine', handle: { step: 'refine' }, element: screen(RefineRoute), errorElement: screenFailed },
      { path: 'retest', handle: { step: 'retest' }, element: screen(RetestRoute), errorElement: screenFailed },
      { path: 'report', handle: { step: 'report' }, element: screen(ReportRoute), errorElement: screenFailed },
      // Step 8: the Policy World town. Phaser loads only inside this screen, never with the route table.
      { path: 'explore', handle: { step: 'explore' }, element: screen(ExploreRoute), errorElement: screenFailed },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];
