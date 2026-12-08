import { describe, expect, it } from 'vitest';
import { tidyClauseText } from './clauseText';

describe('tidyClauseText', () => {
  it('keeps text without a table as it shows today, line breaks read as spaces', () => {
    expect(tidyClauseText('Recipients must acknowledge.\nThey may appeal.')).toBe('Recipients must acknowledge. They may appeal.');
    expect(tidyClauseText('Pay RM100 | RM200 a month')).toBe('Pay RM100 | RM200 a month');
  });
  it('turns a table run onto one line into one plain row per line', () => {
    expect(tidyClauseText('Funds go to: | SEKOLAH | PENYALURAN | | --- | --- | | SK Tanjung | RM100 | | SK Batu | RM200 | Paid yearly.'))
      .toBe('Funds go to:\nSEKOLAH · PENYALURAN\nSK Tanjung · RM100\nSK Batu · RM200\nPaid yearly.');
  });
  it('turns a table written one row per line into the same rows', () => {
    expect(tidyClauseText('| School | Amount |\n| :--- | ---: |\n| SK A | RM1 |\nThe end.')).toBe('School · Amount\nSK A · RM1\nThe end.');
  });
});
