import { describe, expect, it } from 'vitest';

import { BankFactory } from '#app-enablebanking/bank-factory';
import IntegrationBank from '#app-enablebanking/banks/integration-bank';
import SasMastercardNorway from '#app-enablebanking/banks/sas_mastercard_no';
import { getPreferredBalance } from '#app-enablebanking/services/enablebanking-service';

describe('getPreferredBalance for SAS EuroBonus Mastercard', () => {
  const name = 'SAS EuroBonus Mastercard';
  const balances = [
    {
      balanceType: 'ITAV',
      balanceAmount: { amount: '70000', currency: 'NOK' },
    },
    {
      balanceType: 'XPCD',
      balanceAmount: { amount: '30000', currency: 'NOK' },
    },
    { balanceType: 'VALU', balanceAmount: { amount: '500', currency: 'NOK' } },
  ];

  it('routes the Norwegian card through the mapper and preserves transaction handling', () => {
    const bank = BankFactory({
      name: '  sas eurobonus mastercard ',
      country: 'no',
    });
    expect(bank).toBe(SasMastercardNorway);
    expect(bank.normalizeTransaction).toBe(
      IntegrationBank.normalizeTransaction,
    );
    expect(BankFactory({ name, country: 'SE' })).toBe(IntegrationBank);
  });

  it('keeps the default fallback for banks with only a transaction mapper', () => {
    const ing = { name: 'ING', country: 'IT' };
    expect(getPreferredBalance(balances, ing)).toBe(balances[0]);
    expect(getPreferredBalance([], ing)).toBeUndefined();
  });

  it('falls back to the first balance when XPCD is missing', () => {
    const partial = balances.filter(b => b.balanceType !== 'XPCD');
    expect(getPreferredBalance(partial, { name })).toBe(partial[0]);
    expect(getPreferredBalance([], { name })).toBeUndefined();
  });

  it.each(['NO', undefined])(
    'returns the debt without changing the source balances (country %s)',
    country => {
      const result = getPreferredBalance(balances, { name, country });
      expect(result?.balanceAmount.amount).toBe('-30000');
      expect(balances[1].balanceAmount.amount).toBe('30000');
    },
  );

  it.each(['0', '-30000'])('keeps a nonpositive balance of %s', amount => {
    const card = balances.map(b =>
      b.balanceType === 'XPCD'
        ? { ...b, balanceAmount: { ...b.balanceAmount, amount } }
        : b,
    );
    expect(getPreferredBalance(card, { name })?.balanceAmount.amount).toBe(
      amount,
    );
  });

  it.each(['CLAV', 'CLBD', 'ITBD'])('still prefers %s', balanceType => {
    const preferred = { ...balances[0], balanceType };
    expect(getPreferredBalance([...balances, preferred], { name })).toBe(
      preferred,
    );
  });

  it('requires the reported balance types and currency', () => {
    const other = balances.map(b => ({
      ...b,
      balanceAmount: { ...b.balanceAmount, currency: 'SEK' },
    }));
    expect(getPreferredBalance(other, { name })).toBe(other[0]);
    expect(getPreferredBalance(balances.slice(0, 2), { name })).toBe(
      balances[0],
    );
  });

  it('preserves the fallback for other banks and countries', () => {
    expect(getPreferredBalance(balances, { name: 'JBF', country: 'NO' })).toBe(
      balances[0],
    );
    expect(getPreferredBalance(balances, { name, country: 'SE' })).toBe(
      balances[0],
    );
    expect(getPreferredBalance(balances)).toBe(balances[0]);
  });
});
