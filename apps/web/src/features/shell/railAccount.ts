import type { RailAccount } from '@components/AppShell/AppShell';
import { accountEmail, hostedWorkspace, signOut } from '@services/auth';

// Who is signed in, for the rail's account card. The local app has no sign-in, so its rail has no card.

// Local preview of the card: under `npm run dev`, opening the app with `?previewAccount` shows it with a sample
// account (its Sign out does nothing). Read once at load, so it lasts while you click between steps. Vite drops this
// from the production build (import.meta.env.DEV is false there), so the deployed site can never show a fake account.
const PREVIEW_ACCOUNT: RailAccount | null =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('previewAccount')
    ? { email: 'officer@example.gov.my', onSignOut: () => undefined }
    : null;

/** The signed-in account and its sign-out action on the hosted site; null in the local app. */
export function railAccount(): RailAccount | null {
  if (PREVIEW_ACCOUNT) return PREVIEW_ACCOUNT;
  if (!hostedWorkspace()) return null;
  return { email: accountEmail() ?? null, onSignOut: () => void signOut() };
}
