import type { AccountEntity } from '@actual-app/core/types/models';

import {
  emptyPeaDraft,
  peaAccountWarning,
  peaDraftFromSecurity,
  peaPrefsFromDraft,
  validatePeaSettingsDraft,
} from './peaSettings';
import type { PeaSettingsDraft } from './peaSettings';

function draft(partial: Partial<PeaSettingsDraft>): PeaSettingsDraft {
  return { accountId: '', securities: [], quotesUrl: '', ...partial };
}

describe('validatePeaSettingsDraft', () => {
  test('accepts an empty draft (nothing configured)', () => {
    const { errors, rowErrors } = validatePeaSettingsDraft(draft({}));
    expect(errors).toEqual([]);
    expect(rowErrors).toEqual({});
  });

  test('accepts a complete valid draft', () => {
    const { errors } = validatePeaSettingsDraft(
      draft({
        accountId: 'account-1',
        securities: [
          { payeeId: 'payee-1', ticker: 'aaa.pa', isin: 'FR0000000001' },
          { payeeId: 'payee-2', ticker: 'BBB.PA', isin: '' },
        ],
        quotesUrl: 'https://example.com/quotes',
      }),
    );
    expect(errors).toEqual([]);
  });

  test('attaches missing payee and ticker errors to their row', () => {
    const { errors, rowErrors } = validatePeaSettingsDraft(
      draft({ securities: [emptyPeaDraft()] }),
    );
    expect(errors.map(error => error.code)).toEqual([
      'missing-payee-id',
      'missing-ticker',
    ]);
    expect(rowErrors[0]?.map(error => error.code)).toEqual([
      'missing-payee-id',
      'missing-ticker',
    ]);
  });

  test('flags invalid ticker and ISIN on their row', () => {
    const { rowErrors } = validatePeaSettingsDraft(
      draft({
        securities: [
          { payeeId: 'payee-1', ticker: 'not a ticker!', isin: 'XX' },
        ],
      }),
    );
    expect(rowErrors[0]?.map(error => error.code)).toEqual([
      'invalid-ticker',
      'invalid-isin',
    ]);
  });

  test('flags duplicates on the later row', () => {
    const { errors, rowErrors } = validatePeaSettingsDraft(
      draft({
        securities: [
          { payeeId: 'payee-1', ticker: 'AAA.PA', isin: '' },
          { payeeId: 'payee-1', ticker: 'aaa.pa', isin: '' },
        ],
      }),
    );
    expect(errors.map(error => error.code)).toEqual([
      'duplicate-payee',
      'duplicate-ticker',
    ]);
    expect(rowErrors[0]).toBeUndefined();
    expect(rowErrors[1]?.map(error => error.code)).toEqual([
      'duplicate-payee',
      'duplicate-ticker',
    ]);
  });

  test('rejects an invalid quotes URL, accepts empty', () => {
    expect(
      validatePeaSettingsDraft(draft({ quotesUrl: 'not a url' })).errors.map(
        error => error.code,
      ),
    ).toEqual(['invalid-quotes-url']);
    expect(
      validatePeaSettingsDraft(draft({ quotesUrl: 'ftp://example.com' }))
        .errors,
    ).toHaveLength(1);
    expect(validatePeaSettingsDraft(draft({ quotesUrl: '  ' })).errors).toEqual(
      [],
    );
  });
});

describe('peaPrefsFromDraft', () => {
  test('serialises the three preferences, normalising tickers', () => {
    const prefs = peaPrefsFromDraft(
      draft({
        accountId: ' account-1 ',
        securities: [
          { payeeId: 'payee-1', ticker: ' aaa.pa ', isin: 'fr0000000001' },
          { payeeId: 'payee-2', ticker: 'BBB.PA', isin: '' },
        ],
        quotesUrl: ' https://example.com/quotes ',
      }),
    );
    expect(prefs['pea-account-id']).toBe('account-1');
    expect(prefs['pea-quotes-url']).toBe('https://example.com/quotes');
    expect(JSON.parse(prefs['pea-securities'])).toEqual({
      version: 1,
      securities: [
        { payeeId: 'payee-1', ticker: 'AAA.PA', isin: 'FR0000000001' },
        { payeeId: 'payee-2', ticker: 'BBB.PA' },
      ],
    });
  });

  test('round-trips a stored security through the draft form', () => {
    const security = { payeeId: 'payee-1', ticker: 'AAA.PA', isin: null };
    expect(peaDraftFromSecurity(security)).toEqual({
      payeeId: 'payee-1',
      ticker: 'AAA.PA',
      isin: '',
    });
  });
});

describe('peaAccountWarning', () => {
  function account(partial: Partial<AccountEntity>): AccountEntity {
    return {
      id: 'account-1',
      name: 'PEA',
      offbudget: 1,
      closed: 0,
      sort_order: 0,
      last_reconciled: null,
      tombstone: 0,
      account_group_id: null,
      account_id: null,
      bank: null,
      bankName: null,
      bankId: null,
      mask: null,
      official_name: null,
      balance_current: null,
      balance_available: null,
      balance_limit: null,
      account_sync_source: null,
      ...partial,
    } as AccountEntity;
  }

  test('no warning for an off-budget open account', () => {
    expect(peaAccountWarning(account({}))).toBeNull();
    expect(peaAccountWarning(null)).toBeNull();
    expect(peaAccountWarning(undefined)).toBeNull();
  });

  test('warns for an on-budget account without blocking', () => {
    expect(peaAccountWarning(account({ offbudget: 0 }))).toBe('on-budget');
  });

  test('closed takes precedence over on-budget', () => {
    expect(peaAccountWarning(account({ closed: 1, offbudget: 0 }))).toBe(
      'closed',
    );
  });
});
