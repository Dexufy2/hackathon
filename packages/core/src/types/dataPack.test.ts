import { describe, it, expect, expectTypeOf } from 'vitest';
import { StateDataSchema } from './dataPack.js';
import type { DataPack, PercentileBin, StateData } from './dataPack.js';
import type { StateCode } from './citizen.js';

// The Task 2 contract, written out by hand. The inferred types must match it exactly (checked by tsc).
interface BriefPercentileBin { p: number; min: number; max: number }
interface BriefStateData {
  code: StateCode; name: string; region: 'west' | 'east';
  incomeYear: number; incomePercentiles: BriefPercentileBin[];
  households?: { year: number; count: number };
  internetAccessPct?: { year: number; value: number };
  sources: string[];
}
interface BriefDataPack { builtAt: string; national: BriefStateData; states: BriefStateData[] }

describe('data pack schemas', () => {
  it('accepts a state with decimal incomes and rejects an unknown state code', () => {
    const sarawak = { code: 'SWK', name: 'Sarawak', region: 'east', incomeYear: 2022,
                      incomePercentiles: [{ p: 1, min: 0, max: 1520.5 }], sources: ['https://open.dosm.gov.my (2022)'] };
    expect(StateDataSchema.safeParse(sarawak).success).toBe(true);
    expect(StateDataSchema.safeParse({ ...sarawak, code: 'XYZ' }).success).toBe(false);
  });
  it('infers types that match the Task 2 contract', () => {
    expectTypeOf<PercentileBin>().branded.toEqualTypeOf<BriefPercentileBin>();
    expectTypeOf<StateData>().branded.toEqualTypeOf<BriefStateData>();
    expectTypeOf<DataPack>().branded.toEqualTypeOf<BriefDataPack>();
  });
});
