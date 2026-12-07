import { useEffect, useState } from 'react';
import { session, signIn, signOut, type Session } from '@services/auth';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { routes } from '@navigation/routes';
import { LoginScreen, type LoginState } from '@components/LoginScreen/LoginScreen';

// The router is built once, outside React, so a re-render never recreates it.
const router = createBrowserRouter(routes);

// Local preview of the sign-in page. Under `npm run dev` the session is 'local' and the page is skipped, so
// `?previewAuth=signed-out|loading|error` shows it in that state instead. Vite drops this branch from the production
// build (import.meta.env.DEV is false there), so the deployed site can never be steered by the URL.
const PREVIEW_STATES: readonly LoginState[] = ['signed-out', 'loading', 'error'];
function previewState(): LoginState | null {
  if (!import.meta.env.DEV) return null;
  const asked = new URLSearchParams(window.location.search).get('previewAuth');
  return PREVIEW_STATES.find((state) => state === asked) ?? null;
}

/** Root component: the way in until there is a session, then the page the URL names. */
export default function App() {
  const [state, setState] = useState<Session | 'loading' | 'error'>('loading');
  const [preview] = useState(previewState);
  useEffect(() => {
    let active = true;
    void session().then((value) => { if (active) setState(value); }, () => { if (active) setState('error'); });
    return () => { active = false; };
  }, []);
  // A signed-out visitor goes straight to the Cognito page, where sign-in and sign-up both live. No loop: a failed
  // return from Cognito makes session() reject, which shows the error state, and Try again reloads a clean URL.
  useEffect(() => {
    if (preview || state !== 'signed-out') return;
    void signIn().catch(() => setState('error'));
  }, [preview, state]);
  if (preview) return <LoginScreen state={preview} onSignIn={() => undefined} onRetry={() => location.reload()} />;
  if (state === 'local') return <RouterProvider router={router} />;
  if (state === 'signed-in') return <>
    <button className="fixed bottom-2 left-2 z-50 rounded bg-paper px-3 py-1 text-ink underline" onClick={() => void signOut()}>Sign out</button>
    <RouterProvider router={router} />
  </>;
  return <LoginScreen state={state} onSignIn={() => void signIn().catch(() => setState('error'))} onRetry={() => location.reload()} />;
}
