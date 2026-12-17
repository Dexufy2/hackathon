import { describe, expect, it } from 'vitest';
import { NAME_POOL_SIZE, nameForId, namesForIds } from './displayName';

describe('nameForId', () => {
  it('always gives the same name and gender for an id', () => {
    expect(nameForId('CZ-0001')).toEqual(nameForId('CZ-0001'));
    expect(['female', 'male']).toContain(nameForId('CZ-0001').gender);
  });

  it('spreads ids across the pool', () => {
    const names = new Set(Array.from({ length: 50 }, (_, index) => nameForId(`CZ-${index}`).name));
    expect(names.size).toBeGreaterThan(35);
  });

  it('matches a name to its gender word', () => {
    for (let index = 0; index < 200; index += 1) {
      const { name, gender } = nameForId(`id-${index}`);
      if (/ (binti|a\/p) /.test(name)) expect(gender).toBe('female');
      if (/ (bin|a\/l) /.test(name)) expect(gender).toBe('male');
    }
  });
});

describe('namesForIds', () => {
  it('names everyone differently while the pool lasts, the same way every time', () => {
    const ids = Array.from({ length: NAME_POOL_SIZE }, (_, index) => `CZ-${index}`);
    const names = namesForIds(ids);
    expect(new Set([...names.values()].map((entry) => entry.name)).size).toBe(NAME_POOL_SIZE);
    expect(namesForIds(ids)).toEqual(names);
  });

  it('gives the first id its own hashed name', () => {
    expect(namesForIds(['CZ-0042']).get('CZ-0042')).toEqual(nameForId('CZ-0042'));
  });

  it('holds more names than the world shows', () => {
    expect(NAME_POOL_SIZE).toBeGreaterThanOrEqual(300);
  });
});
