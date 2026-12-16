import { describe, expect, it } from 'vitest';
import { factList } from './testRunCopy';

describe('factList', () => {
  it('lower-cases ordinary words mid-sentence but keeps names and acronyms as written', () => {
    expect(factList(['Vehicle ownership', 'Registration with an agency or registry', 'Occupation']))
      .toBe('vehicle ownership, registration with an agency or registry, occupation');
    expect(factList(['BUDI Individu status', 'MyKad address'])).toBe('BUDI Individu status, MyKad address');
  });

  it('names the first three and counts the rest', () => {
    expect(factList(['Age', 'Income', 'Occupation', 'Vehicle ownership', 'Land title'])).toBe('age, income, occupation and 2 more');
  });
});
