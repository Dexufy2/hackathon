import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// config reads the environment when first imported, so each case stubs the variable and imports a fresh copy.
// A stubbed value, even a blank one, is never replaced by the repo's .env file.
let warned: ReturnType<typeof vi.spyOn>;

/** Imports a fresh config with CIVIC_SPEND_LIMIT_USD set to the given text. */
async function limitFor(value: string): Promise<number> {
  vi.stubEnv('CIVIC_SPEND_LIMIT_USD', value);
  vi.resetModules();
  return (await import('./env.js')).config.spendLimitUsd;
}

beforeEach(() => { warned = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { warned.mockRestore(); vi.unstubAllEnvs(); });

describe('config.spendLimitUsd', () => {
  it('is USD 10 when CIVIC_SPEND_LIMIT_USD is not set', async () => {
    expect(await limitFor('')).toBe(10);
    expect(warned).not.toHaveBeenCalled();
  });

  it('takes a positive number', async () => {
    expect(await limitFor('2.5')).toBe(2.5);
    expect(await limitFor(' 20 ')).toBe(20);
    expect(warned).not.toHaveBeenCalled();
  });

  it.each(['abc', '0', '-1', 'Infinity', '5 dollars'])('falls back to USD 10 for %j, warning once', async (value) => {
    expect(await limitFor(value)).toBe(10);
    expect(warned).toHaveBeenCalledTimes(1);
    expect(String(warned.mock.calls[0]?.[0])).toContain('CIVIC_SPEND_LIMIT_USD');
  });
});

describe('config.models and config.pricesPerMTok', () => {
  it('configures Amazon Nova 2 Lite as the sim tier at $0.30/1M in and $2.50/1M out', async () => {
    vi.resetModules();
    const { config } = await import('./env.js');
    expect(config.models.sim).toBe('global.amazon.nova-2-lite-v1:0');
    expect(config.pricesPerMTok.sim).toEqual({ in: 0.30, out: 2.50 });
  });

  it('reads the policy with Sonnet 4.6 for now, priced at its rates, with a forced tool call', async () => {
    vi.resetModules();
    const { config } = await import('./env.js');
    expect(config.models.reading).toBe('global.anthropic.claude-sonnet-4-6');
    expect(config.pricesPerMTok.reading).toEqual({ in: 3, out: 15 });
    expect(config.autoToolChoiceModels).not.toContain(config.models.reading);
  });
});

describe('config.aiTimeoutMs', () => {
  async function timeoutFor(value: string): Promise<number> {
    vi.stubEnv('CIVIC_AI_TIMEOUT_MS', value);
    vi.resetModules();
    return (await import('./env.js')).config.aiTimeoutMs;
  }

  it('defaults to 90000 ms when CIVIC_AI_TIMEOUT_MS is not set', async () => {
    expect(await timeoutFor('')).toBe(90_000);
    expect(warned).not.toHaveBeenCalled();
  });

  it('takes a positive number in milliseconds', async () => {
    expect(await timeoutFor('25000')).toBe(25_000);
    expect(warned).not.toHaveBeenCalled();
  });

  it('falls back to 90000 ms for invalid values, warning once', async () => {
    expect(await timeoutFor('0')).toBe(90_000);
    expect(warned).toHaveBeenCalledTimes(1);
    expect(String(warned.mock.calls[0]?.[0])).toContain('CIVIC_AI_TIMEOUT_MS');
  });
});

describe('config.guardrail', () => {
  /** Imports a fresh config with the guardrail variables set to the given texts (blank means not set). */
  async function guardrailFor(id: string, version = '', toggle = ''): Promise<{ id: string; version: string; enabled: boolean }> {
    vi.stubEnv('CIVIC_GUARDRAIL_ID', id);
    vi.stubEnv('CIVIC_GUARDRAIL_VERSION', version);
    vi.stubEnv('CIVIC_GUARDRAIL', toggle);
    vi.resetModules();
    return (await import('./env.js')).config.guardrail;
  }

  it('is off with no guardrail id', async () => {
    expect(await guardrailFor('')).toEqual({ id: '', version: '1', enabled: false });
  });

  it('is on with an id, at version 1 unless a version is set', async () => {
    expect(await guardrailFor('dyrceqp95huc')).toEqual({ id: 'dyrceqp95huc', version: '1', enabled: true });
    expect(await guardrailFor('dyrceqp95huc', '2')).toEqual({ id: 'dyrceqp95huc', version: '2', enabled: true });
  });

  it('is off when CIVIC_GUARDRAIL is off, even with an id', async () => {
    expect((await guardrailFor('dyrceqp95huc', '1', 'off')).enabled).toBe(false);
  });
});
