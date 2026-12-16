import { describe, expect, it } from 'vitest';
import {
  apiErrorWords, apiOutcomeWords, homeWords, jobWords, newCheckWords, outcomeWords,
  plainDatasetNames, prepareWords, retestWords, shellWords, transitionWords, words,
} from './copy';

describe('shared words', () => {
  it('says Unclear for the unknown outcome on screen, while still reading the API\'s "Unknown"', () => {
    expect(outcomeWords.unknown).toBe('Unclear');
    expect(apiOutcomeWords.unknown).toBe('Unknown');
  });
  it('keeps "Fixed" for issues and names a citizen who can now claim differently', () => {
    expect(words.fixed).toBe('Fixed');
    expect(transitionWords.fixed).toBe('Can claim now');
  });
  it('counts test citizens, not households, when a change removes a claim', () => {
    expect(retestWords.removes(1)).toBe('This change affects 1 test citizen who could claim before.');
    expect(retestWords.statusLineOf(2, ['3', '4', '5'])).toBe('Retest of version 2 · clauses 3, 4 and 5 changed');
  });
  it('never tells the officer about AI use or spend in shared notices', () => {
    expect(apiErrorWords.budget).not.toMatch(/\bAI\b|spend|cost|token|credit/i);
  });
  it('never tells the officer to check whether a local server or app is running', () => {
    const messages = [
      apiErrorWords.network,
      jobWords.connectionLost,
      homeWords.listFailed,
      homeWords.uploadFailed,
      newCheckWords.sampleFailed('SKAS'),
      prepareWords.confirmUnknown,
    ];
    for (const message of messages) {
      expect(message).not.toMatch(/check that it's running|check the app is running/i);
    }
  });
  it('names the step and the policy check in the browser tab', () => {
    expect(shellWords.tabTitle('Issues', 'SKAS 2026')).toBe('Issues · SKAS 2026 · Civic Zero');
    expect(shellWords.tabTitle('Issues', null)).toBe('Issues · Civic Zero');
  });
  it('swaps DOSM table ids for plain names and leaves unknown ones as they are', () => {
    expect(plainDatasetNames('Data source: DOSM table hh_access_internet (2025)')).toBe('Data source: DOSM household internet access (2025)');
    expect(plainDatasetNames('DOSM table made_up_table (2024)')).toBe('DOSM table made_up_table (2024)');
  });
});
