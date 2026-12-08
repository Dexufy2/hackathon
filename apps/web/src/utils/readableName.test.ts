import { describe, expect, it } from 'vitest';
import { readableName } from './readableName';

describe('readableName', () => {
  it('reads a file-style name as a plain title', () => {
    expect(readableName('Peninsular_Malaysia_Targeted_Diesel_Subsidy_Policy__BUDI_MADANI_')).toBe(
      'Peninsular Malaysia Targeted Diesel Subsidy Policy BUDI MADANI',
    );
    expect(readableName('SKAS_2026.pdf')).toBe('SKAS 2026');
  });

  it('leaves a plain name as it is', () => {
    expect(readableName('SKAS 2026 example')).toBe('SKAS 2026 example');
  });
});
