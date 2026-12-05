import { Navigate, type RouteObject } from 'react-router';
import { FirstStepRedirect, HomePlaceholder, ProjectLayout, StepPlaceholder } from '@features/shell';

// Every URL of the app. Home is "/"; an open project is /projects/:id with one child route per step, and the step key
// in each route's handle tells the shell which step is current. A bare /projects/:id opens the first step left to do.
// Screens from Tasks 17 to 22 replace the placeholders here.

export const routes: RouteObject[] = [
  { path: '/', element: <HomePlaceholder /> },
  {
    path: '/projects/:id',
    element: <ProjectLayout />,
    children: [
      { index: true, element: <FirstStepRedirect /> },
      { path: 'prepare', handle: { step: 'prepare' }, element: <StepPlaceholder step="prepare" /> },
      { path: 'population', handle: { step: 'population' }, element: <StepPlaceholder step="population" /> },
      { path: 'test', handle: { step: 'test' }, element: <StepPlaceholder step="test" /> },
      // One route for the list and a chosen issue, so choosing another issue keeps the screen mounted.
      { path: 'issues/:issueId?', handle: { step: 'issues' }, element: <StepPlaceholder step="issues" /> },
      { path: 'refine', handle: { step: 'refine' }, element: <StepPlaceholder step="refine" /> },
      { path: 'retest', handle: { step: 'retest' }, element: <StepPlaceholder step="retest" /> },
      { path: 'report', handle: { step: 'report' }, element: <StepPlaceholder step="report" /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];
