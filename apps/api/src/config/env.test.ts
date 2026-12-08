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

  it('reads the policy with Sonnet 5.5, priced high so the spend cap errs safe, and lets it choose the tool', async () => {
    vi.resetModules();
    const { config } = await import('./env.js');
    expect(config.models.reading).toBe('global.anthropic.claude-sonnet-5-5');
    expect(config.pricesPerMTok.reading).toEqual({ in: 3, out: 15 });
    expect(config.autoToolChoiceModels).toContain(config.models.reading);
  });
});
