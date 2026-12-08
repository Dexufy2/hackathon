import { describe, expect, it } from 'vitest';
import type { PolicyRule } from '../types/policy.js';
import { guardStepChannels, isDeadlineOnly, namesChannel, quotedItem } from './channelEvidence.js';
import type { RuleOfKind } from './rulesEngine.js';
import { skasRun } from './skasRunFixture.js';

type Step = RuleOfKind<'step'>;

/** Finds one stored rule by id. */
function ruleOf(rules: PolicyRule[], id: string): PolicyRule {
  const rule = rules.find((candidate) => candidate.id === id);
  if (!rule) throw new Error(`no rule ${id}`);
  return rule;
}

/** Makes a step rule with the given quote and channels. */
function step(quote: string, channels: Step['channels'], proxyAllowed: Step['proxyAllowed'] = 'unknown'): Step {
  return { id: 'R9', clauseId: '9', quote, source: 'document', kind: 'step', stepName: 'apply', order: 1, channels, proxyAllowed };
}

describe('namesChannel', () => {
  it('matches whole words in English and Malay', () => {
    expect(namesChannel('app', 'through the SPay Global mobile application')).toBe(true);
    expect(namesChannel('app', 'for approved basic food')).toBe(false);
    expect(namesChannel('app', 'melalui aplikasi atau dalam talian')).toBe(true);
    expect(namesChannel('app', 'in an e-wallet')).toBe(true);
    expect(namesChannel('counter', 'with the assistance of a trained officer')).toBe(false);
    expect(namesChannel('counter', 'at any authorised government service centre')).toBe(true);
    expect(namesChannel('counter', 'hadir sendiri di kaunter')).toBe(true);
    expect(namesChannel('agent', 'a family member may act on their behalf')).toBe(true);
    expect(namesChannel('agent', 'boleh diwakili oleh waris')).toBe(true);
    expect(namesChannel('agent', 'with the assistance of a trained officer')).toBe(false);
    expect(namesChannel('phone', 'anything')).toBe(true);
  });

  it('reads "application" as the claim form, never as an app', () => {
    expect(namesChannel('app', 'Applications can be made at any counter.')).toBe(false);
    expect(namesChannel('app', 'Submit your application form.')).toBe(false);
    expect(namesChannel('counter', 'Applications can be made at any counter.')).toBe(true);
  });
});

describe('isDeadlineOnly', () => {
  it('reads clause 5.1 of the SKAS run as a deadline, not a step', () => {
    const r5a = ruleOf(skasRun.answersClause5.rules, 'R5a');
    expect(isDeadlineOnly(r5a.quote)).toBe(true);
  });
  it('keeps a quote that names a way to act', () => {
    expect(isDeadlineOnly('Acknowledge in the app before 31 March.')).toBe(false);
    expect(isDeadlineOnly('Recipients must live within the State of Sarawak.')).toBe(false);
  });
});

describe('guardStepChannels', () => {
  it('drops the agent-only step the Prepare answers read from clause 5\'s deadline (R5a), keeping its deadline rule', () => {
    const guarded = guardStepChannels(skasRun.answersClause5.rules);
    expect(guarded.rules.map((rule) => rule.id)).toEqual(['R5c']);
    expect(guarded.unrouted).toEqual([]);
  });

  it('drops the counter-only redeem step the rereading read from clause 4.3 (R4b) and lists it as unrouted', () => {
    const guarded = guardStepChannels(skasRun.rereadV2.rules);
    expect(guarded.rules.map((rule) => rule.id)).toEqual(['R4a', 'R4c', 'R5a', 'R5b']);
    expect(guarded.unrouted.map((rule) => [rule.id, rule.stepName])).toEqual([['R4b', 'redeem']]);
  });

  it('keeps the app and counter of the reread acknowledge step, but not the agent the officer clause never names', () => {
    const r4a = guardStepChannels(skasRun.rereadV2.rules).rules.find((rule) => rule.id === 'R4a');
    expect(r4a).toMatchObject({ kind: 'step', channels: ['app', 'counter'], proxyAllowed: 'unknown' });
  });

  it('drops the same counter-only redeem step from the answers that confirmed version 2', () => {
    const guarded = guardStepChannels(skasRun.answersClause4V2.rules);
    expect(guarded.unrouted.map((rule) => rule.id)).toEqual(['R4b']);
    expect(guarded.rules.map((rule) => rule.id)).toEqual(['R4a', 'R4c']);
  });

  it('asks about a dated step with no channel words when its clause sets no deadline, instead of dropping it', () => {
    const dated = step('Recipients must update their details before 31 March.', ['app']);
    expect(guardStepChannels([dated])).toEqual({ rules: [], unrouted: [dated] });
    const deadline: PolicyRule = { id: 'R9b', clauseId: '9', quote: 'before 31 March', source: 'document', kind: 'deadline', stepName: 'update', lateOutcome: 'excluded' };
    expect(guardStepChannels([dated, deadline])).toEqual({ rules: [deadline], unrouted: [] });
  });

  it('counts extra evidence, such as an officer\'s answer, as naming a channel', () => {
    const redeem = step('Vouchers may only be redeemed at registered merchants.', ['app']);
    expect(guardStepChannels([redeem]).unrouted).toHaveLength(1);
    expect(guardStepChannels([redeem], () => 'They redeem in the SPay Global app.').rules).toEqual([redeem]);
  });

  it('never keeps a step with an empty channel list', () => {
    const guarded = guardStepChannels([step('Applicants must sign the form.', [])]);
    expect(guarded.rules).toEqual([]);
    expect(guarded.unrouted).toHaveLength(1);
  });

  it('keeps a phone channel as read, and leaves other rules alone', () => {
    const phone = step('Applicants must sign the form.', ['phone']);
    const rules = [phone, ruleOf(skasRun.rulesV1, 'R3a')];
    expect(guardStepChannels(rules).rules).toEqual(rules);
  });
});

describe('evidence from the clause item that holds the quote', () => {
  // An amended clause: item 1's later sentences add a counter and a proxy, item 2 names neither.
  const text = '7. HOW TO CLAIM\n1. Confirmation: Recipients must confirm their details in the\nmobile app to receive payment. '
    + 'Recipients who cannot use the app may confirm in person at a service counter.\n'
    + '   a. A family member may confirm on the recipient\'s behalf as a proxy.\n'
    + '2. Spending: Credits may only be spent at registered shops.';
  const clause = { id: '7', page: 1, text };
  const confirmStep: Step = { ...step('Recipients must confirm their details in the mobile app to receive payment', ['app', 'counter', 'agent'], true), clauseId: '7', stepName: 'confirm' };
  const spendStep: Step = { ...step('Credits may only be spent at registered shops', ['counter']), clauseId: '7', stepName: 'spend' };

  it('finds the numbered item that holds a quote, with its wrapped and lettered lines', () => {
    expect(quotedItem(confirmStep.quote, text)).toContain('as a proxy');
    expect(quotedItem(confirmStep.quote, text)).not.toContain('Spending');
    expect(quotedItem(spendStep.quote, text)).toBe('2. Spending: Credits may only be spent at registered shops.');
  });

  it('uses the whole clause when the quote sits in no single item', () => {
    expect(quotedItem('Recipients must live here', 'Recipients must live\nhere and apply online.')).toBe('Recipients must live\nhere and apply online.');
  });

  it('keeps a counter and a proxy that a later sentence of the same item adds, though the quote names only the app', () => {
    const kept = guardStepChannels([confirmStep], undefined, [clause]).rules[0];
    expect(kept).toMatchObject({ channels: ['app', 'counter', 'agent'], proxyAllowed: true });
  });

  it('still strips a channel named only in another item of the clause', () => {
    const guarded = guardStepChannels([spendStep], undefined, [clause]);
    expect(guarded.unrouted).toEqual([spendStep]);
  });

  it('still strips a channel and a proxy the clause names nowhere', () => {
    const plain = { id: '8', page: 1, text: '8. Recipients must confirm their details in the mobile app.' };
    const invented: Step = { ...step('Recipients must confirm their details in the mobile app', ['app', 'counter'], true), clauseId: '8' };
    expect(guardStepChannels([invented], undefined, [plain]).rules[0]).toMatchObject({ channels: ['app'], proxyAllowed: 'unknown' });
  });

  it('still drops a deadline-only step when its item names a channel elsewhere', () => {
    const timedText = '9. Recipients must claim in the mobile app. Recipients must claim before 31 March.';
    const dated: Step = { ...step('Recipients must claim before 31 March', ['app']), clauseId: '9' };
    const deadline: PolicyRule = { id: 'R9b', clauseId: '9', quote: 'before 31 March', source: 'document', kind: 'deadline', stepName: 'claim', lateOutcome: 'excluded' };
    expect(guardStepChannels([dated, deadline], undefined, [{ id: '9', page: 1, text: timedText }]).rules).toEqual([deadline]);
  });
});

describe('phone and counter evidence', () => {
  const deadline: PolicyRule = { id: 'R9b', clauseId: '9', quote: 'Register before 30 June.', source: 'document', kind: 'deadline', stepName: 'register', lateOutcome: 'excluded' };

  it('keeps a phone step whose words also set a deadline', () => {
    const phone = step('Call the hotline 15999 before 30 June to register.', ['phone']);
    expect(isDeadlineOnly(phone.quote)).toBe(false);
    expect(guardStepChannels([{ ...phone, clauseId: '9' }, deadline]).rules).toHaveLength(2);
  });

  it('does not take the Federal Government ("Kerajaan Pusat") or a bare "office" as a counter', () => {
    expect(namesChannel('counter', 'Bantuan dibayar oleh Kerajaan Pusat kepada penerima.')).toBe(false);
    expect(namesChannel('counter', 'The office of the Prime Minister approves the list.')).toBe(false);
    expect(namesChannel('counter', 'Apply at the nearest district office.')).toBe(true);
    expect(namesChannel('counter', 'Mohon di pejabat daerah.')).toBe(true);
    expect(namesChannel('counter', 'Datang ke pusat khidmat setempat.')).toBe(true);
  });
});
