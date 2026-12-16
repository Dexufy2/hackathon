import { afterEach, expect, it, vi } from 'vitest';
import { credentialSource } from './env.js';

afterEach(() => vi.unstubAllEnvs());
it('selects local SSO or the SDK chain based on the environment', () => {
  expect(credentialSource({})).toBe('profile');
  expect(credentialSource({ NODE_ENV: 'production', AWS_PROFILE: 'selected' })).toBe('profile');
  expect(credentialSource({ NODE_ENV: 'production' })).toBe('default');
  for (const name of ['AWS_LAMBDA_FUNCTION_NAME', 'AWS_ACCESS_KEY_ID', 'AWS_CONTAINER_CREDENTIALS_RELATIVE_URI',
    'AWS_CONTAINER_CREDENTIALS_FULL_URI', 'AWS_WEB_IDENTITY_TOKEN_FILE']) {
    expect(credentialSource({ [name]: 'present', AWS_PROFILE: 'local' })).toBe('default');
  }
  expect(credentialSource({ AWS_CREDENTIAL_SOURCE: 'default' })).toBe('default');
  expect(credentialSource({ AWS_CREDENTIAL_SOURCE: 'profile', AWS_ACCESS_KEY_ID: 'present' })).toBe('profile');
  expect(() => credentialSource({ AWS_CREDENTIAL_SOURCE: 'unknown' })).toThrow();
});

async function readConfig(env: Record<string, string>) {
  vi.resetModules();
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return (await import('./env.js')).config;
}
it('defaults to loopback, local SSO and the Vite origin and honors port precedence', async () => {
  expect(await readConfig({ API_HOST: '', AWS_PROFILE: '', PORT: '', API_PORT: '', WEB_ORIGIN: '', ALLOWED_ORIGINS: '', WEB_PORT: '5174' }))
    .toMatchObject({ host: '127.0.0.1', apiPort: 8787, awsProfile: 'civic-zero-sandbox-193', origins: ['http://localhost:5174'] });
  expect((await readConfig({ PORT: '4242' })).apiPort).toBe(4242);
  expect((await readConfig({ API_PORT: '4000', ALLOWED_ORIGINS: 'https://a.example, https://b.example' })).origins)
    .toEqual(['https://a.example', 'https://b.example']);
  expect((await readConfig({})).apiPort).toBe(4000);
});
it.each(['*', 'https://*.invalid', 'https://app.example/path', 'file:///tmp', 'https://user@app.example', 'null'])('refuses origin %s', async (origin) => {
  await expect(readConfig({ ALLOWED_ORIGINS: origin })).rejects.toThrow();
});
it('refuses invalid ports, production bypass and exposed local mode', async () => {
  await expect(readConfig({ API_PORT: '65536' })).rejects.toThrow();
  await expect(readConfig({ API_HOST: '0.0.0.0', CIVIC_AUTH_MODE: 'local' })).rejects.toThrow(/loopback/);
  await expect(readConfig({ NODE_ENV: 'production', API_HOST: 'localhost' })).rejects.toThrow(/loopback/);
});
