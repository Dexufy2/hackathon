import { useEffect, useState } from 'react';
import { session, signIn, signOut, type Session } from '@services/auth';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { routes } from '@navigation/routes';

// The router is built once, outside React, so a re-render never recreates it.
const router = createBrowserRouter(routes);

/** Root component: renders the page the URL names. */
export default function App() {
  const [state, setState] = useState<Session | 'loading' | 'error'>('loading');
  useEffect(() => {
    let active = true;
    void session().then((value) => { if (active) setState(value); }, () => { if (active) setState('error'); });
    return () => { active = false; };
  }, []);
  if (state === 'local') return <RouterProvider router={router} />;
  if (state === 'signed-in') return <>
    <button className="fixed bottom-2 left-2 z-50 rounded bg-paper px-3 py-1 text-ink underline" onClick={() => void signOut()}>Sign out</button>
    <RouterProvider router={router} />
  </>;
  return <main className="mx-auto max-w-2xl px-8 py-24">
    <h1 className="text-4xl font-semibold">Civic Zero</h1>
    <p className="my-4 text-lg">Test how a policy works for people before it takes effect.</p>
    {state === 'signed-out' && <button className="rounded bg-ink px-5 py-2 text-paper" onClick={() => void signIn().catch(() => setState('error'))}>Sign in to your workspace</button>}
    {state === 'loading' && <p role="status">Loading workspace…</p>}
    {state === 'error' && <p role="alert">Sign-in is unavailable. <button className="underline" onClick={() => location.reload()}>Retry</button></p>}
  </main>;
}
