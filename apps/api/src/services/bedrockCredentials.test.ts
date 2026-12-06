import { expect, it, vi } from 'vitest';
import { fromIni } from '@aws-sdk/credential-providers';
import { bedrockCredentials } from './bedrockService.js';

vi.mock('@aws-sdk/credential-providers', () => ({ fromIni: vi.fn(() => async () => ({})) }));
it('leaves workload credentials to the SDK and passes only the selected profile to fromIni locally', () => {
  expect(bedrockCredentials('default', 'civic-zero')).toEqual({});
  expect(fromIni).not.toHaveBeenCalled();
  expect(bedrockCredentials('profile', 'civic-zero').credentials).toBeTypeOf('function');
  expect(fromIni).toHaveBeenCalledWith({ profile: 'civic-zero' });
  bedrockCredentials('profile', 'team');
  expect(fromIni).toHaveBeenCalledWith({ profile: 'team' });
});
