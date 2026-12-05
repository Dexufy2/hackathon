// The shell: the frame around Home and around every step of an open project, the redirect into an opened project, and
// what a route shows when its screen fails. Each screen lives in its own feature folder; navigation/routes.tsx points
// each route at that feature's door.
export { HomeLayout } from './HomeLayout';
export { ProjectLayout } from './ProjectLayout';
export { FirstStepRedirect } from './FirstStepRedirect';
export { RouteError } from './RouteError';
