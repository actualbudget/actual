import { describe, expect, it } from 'vitest';

import {
  calculateInstallments,
  isInstallmentExpense,
  MAX_INSTALLMENTS,
} from './installments';
import type { InstallmentOptions } from './installments';
import { MAX_SAFE_NUMBER } from './util';

const options: InstallmentOptions = {
  count: 3,
  firstMonth: 'current',
  day: 31,
};

describe('calculateInstallments', () => {
  it('distributes the remainder and restores the chosen day after February', () => {
    expect(calculateInstallments(-10001, '2025-01-31', options)).toEqual([
      { date: '2025-01-31', amount: -3334 },
      { date: '2025-02-28', amount: -3334 },
      { date: '2025-03-31', amount: -3333 },
    ]);
  });

  it('starts in the next year and handles leap days', () => {
    expect(
      calculateInstallments(-3, '2023-12-12', {
        ...options,
        firstMonth: 'next',
      }),
    ).toEqual([
      { date: '2024-01-31', amount: -1 },
      { date: '2024-02-29', amount: -1 },
      { date: '2024-03-31', amount: -1 },
    ]);
  });

  it('never charges before the purchase and keeps the requested day thereafter', () => {
    expect(
      calculateInstallments(-1800, '2026-06-15', { ...options, day: 5 }),
    ).toEqual([
      { date: '2026-06-15', amount: -600 },
      { date: '2026-07-05', amount: -600 },
      { date: '2026-08-05', amount: -600 },
    ]);
  });

  it('preserves the full value for every supported count', () => {
    for (let count = 2; count <= MAX_INSTALLMENTS; count++) {
      const plan = calculateInstallments(-98765, '2025-09-07', {
        ...options,
        count,
      });
      expect(plan).toHaveLength(count);
      expect(plan.reduce((total, p) => total + p.amount, 0)).toBe(-98765);
    }
  });

  it.each([
    { count: 1 },
    { count: 1.5 },
    { count: MAX_INSTALLMENTS + 1 },
    { day: 0 },
    { day: 12.5 },
    { day: 32 },
  ])('rejects invalid options %o', overrides => {
    expect(() =>
      calculateInstallments(-500, '2024-11-12', { ...options, ...overrides }),
    ).toThrow(RangeError);
  });

  it.each([-2, -49.5, -MAX_SAFE_NUMBER - 1, -Infinity, NaN, 0, 500])(
    'rejects invalid or too small amounts (%s)',
    amount => {
      expect(() =>
        calculateInstallments(amount, '2024-11-12', options),
      ).toThrow(RangeError);
    },
  );

  it('rejects an invalid purchase date', () => {
    expect(() => calculateInstallments(-1000, '2025-02-29', options)).toThrow(
      RangeError,
    );
  });
});

describe('isInstallmentExpense', () => {
  const purchase = {
    id: 'temp',
    account: 'card',
    amount: -2,
    date: '2026-01-01',
  };

  it('requires a manual expense with at least two minor units', () => {
    expect(isInstallmentExpense(purchase)).toBe(true);
    expect(isInstallmentExpense({ ...purchase, amount: -1 })).toBe(false);
    expect(isInstallmentExpense({ ...purchase, imported_id: 'bank' })).toBe(
      false,
    );
    expect(
      isInstallmentExpense({ ...purchase, starting_balance_flag: true }),
    ).toBe(false);
    expect(
      isInstallmentExpense({ ...purchase, subtransactions: [purchase] }),
    ).toBe(false);
  });
});
