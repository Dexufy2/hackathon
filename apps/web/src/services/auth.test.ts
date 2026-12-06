import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const oidc = vi.hoisted(() => ({
  settings: vi.fn(), getUser: vi.fn(), signinRedirect: vi.fn(), signinRedirectCallback: vi.fn(),
}));
vi.mock('oidc-client-ts', () => ({
  UserManager: class {
    constructor(settings: unknown) { oidc.settings(settings); }
    events = { addUserLoaded: vi.fn(), addAccessTokenExpired: vi.fn() };
    getUser = oidc.getUser;
    signinRedirect = oidc.signinRedirect;
    signinRedirectCallback = oidc.signinRedirectCallback;
  },
  WebStorageStateStore: class {},
}));
const settings = { enabled: true, clientId: 'test', region: 'ap-southeast-5', userPoolId: 'ap-southeast-5_unit', domain: 'https://login.example.invalid' };
beforeEach(() => { vi.resetModules(); vi.resetAllMocks(); });
afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });

it('opens local development without contacting an identity provider', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ enabled: false })));
  const auth = await import('./auth');
  expect(await auth.session()).toBe('local');
  expect(auth.hostedWorkspace()).toBe(false);
  expect(oidc.settings).not.toHaveBeenCalled();
});

it('opens the public landing state and starts the code flow without a secret', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(settings)));
  oidc.getUser.mockResolvedValue(null);
  const auth = await import('./auth');
  expect(await auth.session()).toBe('signed-out');
  await auth.signIn();
  expect(oidc.signinRedirect).toHaveBeenCalledOnce();
  const config = oidc.settings.mock.calls[0]?.[0];
  expect(config).toMatchObject({ response_type: 'code', client_id: settings.clientId });
  expect(config.disablePKCE).toBeFalsy();
  expect(config.client_secret).toBeUndefined();
});

it('completes the callback once and attaches its ID token to private API calls', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(Response.json(settings)).mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal('fetch', fetchMock);
  window.history.replaceState(null, '', '/?code=example&state=state');
  oidc.signinRedirectCallback.mockResolvedValue({ id_token: 'unit-id-token' });
  const auth = await import('./auth');
  expect(await Promise.all([auth.session(), auth.session()])).toEqual(['signed-in', 'signed-in']);
  expect(oidc.signinRedirectCallback).toHaveBeenCalledOnce();
  expect(window.location.search).toBe('');
  const { apiGet } = await import('./apiClient');
  await apiGet('/api/projects');
  expect(fetchMock.mock.calls[1]?.[1].headers.get('Authorization')).toBe('unit-id-token');
});
