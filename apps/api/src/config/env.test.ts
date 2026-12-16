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
  it('prices Amazon Nova 2 Lite at $0.41/1M in and $3.39/1M out, as the sim tier and as the fast backup alike', async () => {
    vi.resetModules();
    const { config } = await import('./env.js');
    expect(config.models.sim).toBe('global.amazon.nova-2-lite-v1:0');
    expect(config.pricesPerMTok.sim).toEqual({ in: 0.41, out: 3.39 });
    expect(config.backups.fast).toEqual({ modelId: 'global.amazon.nova-2-lite-v1:0', price: { in: 0.41, out: 3.39 } });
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
  async function guardrailFor(id: string, version = ''): Promise<{ id: string; version: string; enabled: boolean }> {
    vi.stubEnv('CIVIC_GUARDRAIL_ID', id);
    vi.stubEnv('CIVIC_GUARDRAIL_VERSION', version);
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

  it.each([
    ['AWS_EXECUTION_ENV', 'AWS_Lambda_nodejs22.x'], ['AWS_LAMBDA_RUNTIME_API', '127.0.0.1:9001'], ['CIVIC_REQUIRE_GUARDRAIL', 'true'],
  ])('stops the start with no guardrail id when %s is %s', async (name, value) => {
    vi.stubEnv(name, value);
    await expect(guardrailFor('')).rejects.toThrow('Missing CIVIC_GUARDRAIL_ID');
  });

  it('starts on AWS Lambda when the guardrail id is set', async () => {
    vi.stubEnv('AWS_EXECUTION_ENV', 'AWS_Lambda_nodejs22.x');
    expect(await guardrailFor('dyrceqp95huc')).toEqual({ id: 'dyrceqp95huc', version: '1', enabled: true });
  });

  it('needs no id for a local run or the Lambda smoke test, which sets only AWS_LAMBDA_FUNCTION_NAME', async () => {
    const { requireGuardrail } = await import('./env.js');
    expect(requireGuardrail({})).toBe(false);
    expect(requireGuardrail({ AWS_LAMBDA_FUNCTION_NAME: 'smoke', AWS_EXECUTION_ENV: ' ', CIVIC_REQUIRE_GUARDRAIL: 'false' })).toBe(false);
  });

  it('needs no id for the Lambda smoke test on the CodeBuild deploy runner, which sets AWS_EXECUTION_ENV to AWS_ECS_EC2', async () => {
    const { requireGuardrail } = await import('./env.js');
    expect(requireGuardrail({ AWS_LAMBDA_FUNCTION_NAME: 'smoke', AWS_EXECUTION_ENV: 'AWS_ECS_EC2' })).toBe(false);
    expect(requireGuardrail({ AWS_EXECUTION_ENV: ' AWS_Lambda_nodejs22.x ' })).toBe(true);
  });
});
