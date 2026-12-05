import { describe, it, expect, expectTypeOf } from 'vitest';
import { CitizenProposalSchema } from './citizen.js';
import type { Citizen, Fact, FactKey } from './citizen.js';

// The Task 2 contract, written out by hand. The inferred types must match it exactly (checked by tsc).
interface BriefFact { key: FactKey; value: string | number | boolean | 'unknown'; source: 'data' | 'assumed' | 'unknown'; note?: string; evidenceRef?: string }
interface BriefCitizen {
  id: string;
  name: string; story: string;
  facts: BriefFact[]; origin: 'pairwise' | 'architect' | 'private_row';
  round: number; createdInVersion: number;
}

describe('citizen schemas', () => {
  it('accepts an AI proposal whose facts carry no source', () => {
    const proposal = { name: 'Aminah', story: 'A widow in a longhouse far from a counter.',
                       facts: [{ key: 'state', value: 'SWK' }, { key: 'counterReachable', value: false }] };
    expect(CitizenProposalSchema.safeParse(proposal).success).toBe(true);
    expect(CitizenProposalSchema.safeParse({ ...proposal, facts: [{ key: 'shoeSize', value: 9 }] }).success).toBe(false);
  });
  it('infers types that match the Task 2 contract', () => {
    expectTypeOf<Fact>().branded.toEqualTypeOf<BriefFact>();
    expectTypeOf<Citizen>().branded.toEqualTypeOf<BriefCitizen>();
  });
});
