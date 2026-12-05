import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { routes } from '@navigation/routes';

// The router is built once, outside React, so a re-render never recreates it.
const router = createBrowserRouter(routes);

/** Root component: renders the page the URL names. */
export default function App() {
  return <RouterProvider router={router} />;
}
