import { describe, it, expect, expectTypeOf } from 'vitest';
import { NationalDataSchema, PercentileBinSchema, StateDataSchema } from './dataPack.js';
import type { DataPack, NationalData, PercentileBin, StateData } from './dataPack.js';
import type { StateCode } from './citizen.js';

// The Task 2 contract, written out by hand, as amended in Task 7 (open-ended top bin, national figures).
// The inferred types must match it exactly (checked by tsc).
interface BriefPercentileBin { p: number; min: number; max: number | null }
interface BriefStateData {
  code: StateCode; name: string; region: 'west' | 'east';
  incomeYear: number; incomePercentiles: BriefPercentileBin[];
  households?: { year: number; count: number };
  internetAccessPct?: { year: number; value: number };
  sources: string[];
}
interface BriefNationalData {
  code: 'MY'; name: string;
  incomeYear: number; incomePercentiles: BriefPercentileBin[];
  households?: { year: number; count: number };
  internetAccessPct?: { year: number; value: number };
  sources: string[];
}
interface BriefDataPack { builtAt: string; national: BriefNationalData; states: BriefStateData[] }

describe('data pack schemas', () => {
  it('accepts a state with decimal incomes and rejects an unknown state code', () => {
    const sarawak = { code: 'SWK', name: 'Sarawak', region: 'east', incomeYear: 2022,
                      incomePercentiles: [{ p: 1, min: 0, max: 1520.5 }], sources: ['https://open.dosm.gov.my (2022)'] };
    expect(StateDataSchema.safeParse(sarawak).success).toBe(true);
    expect(StateDataSchema.safeParse({ ...sarawak, code: 'XYZ' }).success).toBe(false);
  });
  it('accepts an open-ended top bin as a null max, but not a missing one', () => {
    expect(PercentileBinSchema.safeParse({ p: 100, min: 30500, max: null }).success).toBe(true);
    expect(PercentileBinSchema.safeParse({ p: 100, min: 30500 }).success).toBe(false);
  });
  it('codes the national figures MY and refuses a state code there', () => {
    const malaysia = { code: 'MY', name: 'Malaysia', incomeYear: 2024,
                       incomePercentiles: [{ p: 1, min: 0, max: 1500 }], sources: ['https://open.dosm.gov.my (2024)'] };
    expect(NationalDataSchema.safeParse(malaysia).success).toBe(true);
    expect(NationalDataSchema.safeParse({ ...malaysia, code: 'SWK' }).success).toBe(false);
  });
  it('infers types that match the Task 2 contract', () => {
    expectTypeOf<PercentileBin>().branded.toEqualTypeOf<BriefPercentileBin>();
    expectTypeOf<StateData>().branded.toEqualTypeOf<BriefStateData>();
    expectTypeOf<NationalData>().branded.toEqualTypeOf<BriefNationalData>();
    expectTypeOf<DataPack>().branded.toEqualTypeOf<BriefDataPack>();
  });
});
