import { UserManager, WebStorageStateStore } from 'oidc-client-ts';
import { apiUrl } from '@config/env';

interface AuthConfig { enabled: boolean; domain: string; clientId: string; region: string; userPoolId: string }
export type Session = 'local' | 'signed-out' | 'signed-in';
let manager: UserManager | undefined;
let logoutUrl: URL | undefined;
let token: string | undefined;
let email: string | undefined;
let initialized: Promise<Session> | undefined;

export const idToken = () => token;
/** The signed-in officer's email from the ID token, for the rail's account card. */
export const accountEmail = () => email;
export const hostedWorkspace = () => Boolean(manager);

async function bootstrap(): Promise<Session> {
  const response = await fetch(`${apiUrl}/api/auth/config`);
  if (!response.ok) throw new Error('Cannot load sign-in settings.');
  const settings: AuthConfig = await response.json();
  if (settings.enabled === false) return 'local';
  const home = new URL('/', window.location.origin).href;
  const authority = `https://cognito-idp.${settings.region}.amazonaws.com/${settings.userPoolId}`;
  manager = new UserManager({
    authority, client_id: settings.clientId, redirect_uri: home,
    response_type: 'code', scope: 'openid email', automaticSilentRenew: true,
    userStore: new WebStorageStateStore({ store: window.sessionStorage }),
  });
  logoutUrl = new URL('/logout', settings.domain);
  logoutUrl.search = new URLSearchParams({ client_id: settings.clientId, logout_uri: home }).toString();
  manager.events.addUserLoaded((user) => { token = user.id_token; email = user.profile?.email; });
  manager.events.addAccessTokenExpired(() => { token = undefined; window.location.replace(home); });
  const params = new URLSearchParams(window.location.search);
  let user;
  if (params.has('state') && (params.has('code') || params.has('error'))) {
    try { user = await manager.signinRedirectCallback(); }
    finally { window.history.replaceState(null, '', home); }
  } else user = await manager.getUser();
  token = user && !user.expired ? user.id_token : undefined;
  email = token ? user?.profile?.email : undefined;
  return token ? 'signed-in' : 'signed-out';
}

export function session() { return initialized ??= bootstrap(); }
export async function signIn() { await manager?.signinRedirect(); }
export async function signOut() {
  await manager?.removeUser();
  token = undefined;
  email = undefined;
  if (logoutUrl) window.location.assign(logoutUrl.href);
}
