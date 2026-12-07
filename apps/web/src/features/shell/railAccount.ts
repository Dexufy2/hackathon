import type { RailAccount } from '@components/AppShell/AppShell';
import { accountEmail, hostedWorkspace, signOut } from '@services/auth';

// Who is signed in, for the rail's account card. The local app has no account, so the rail shows its privacy note.

/** The signed-in account and its sign-out action on the hosted site; null in the local app. */
export function railAccount(): RailAccount | null {
  if (!hostedWorkspace()) return null;
  return { email: accountEmail() ?? null, onSignOut: () => void signOut() };
}
